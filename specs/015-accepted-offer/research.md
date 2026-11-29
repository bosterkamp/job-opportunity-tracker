# Research: Accepted Offer, the Win

## §1 The celebration flag

**Decision**: An optional `celebrationPending: true` on the opportunity item. The stage-change
transaction sets it when `toStage` is `ACCEPTED`, from the web app or through Claude, and
removes it when an opportunity moves from Accepted to anything else. `POST
/opportunities/:id/celebrations` removes it. The web app shows the celebration straight after its
own move and calls that route as the celebration opens. When the overview, the Archive or an
accepted opportunity's page (its checklist) loads the closed list, the layout shows it for an accepted opportunity whose flag is still set: the one
accepted most recently, if there are several. The others don't play in that visit; each keeps its
flag, so it plays on a later visit (two acceptances through Claude before opening the app is rare,
and each deserves its moment). The layout watches the list those pages load rather than loading it
again.

**Rationale**: FR-002 needs "seen" kept with the owner's data, not on a device. Opportunities
accepted before this feature have no flag, so they don't celebrate on their own (edge case).

**Alternatives considered**: a "seen" timestamp compared with the acceptance date (needs the
history on every load); device storage (repeats per device).

## §1a Counting plays, and a different line each time

**Decision**: An optional `celebrationCount` (integer, missing = 0) on the opportunity item.
Every play, whether after a move, from a pending flag or from "Celebrate again", calls `POST
/opportunities/:id/celebrations`, which in one update adds 1 (`ADD celebrationCount :one`, so
two plays at once both count), removes `celebrationPending`, and returns the opportunity. The
dialog opens straight away with the number it expects (saved count + 1) and its line, and
corrects the number from the response; if the save fails, it still plays (edge case).

`celebrationLine(opportunityId, n)` in shared picks from a fixed list of 20 short lines in the
app's voice (such as "Level complete. You did it.", "Still employed. Still awesome.", "High
score: one new job.", "Press start on day one."). Plays come in runs of 20 (run `k = ⌊(n − 1) /
20⌋`); each run is a shuffle of the 20 lines (Fisher–Yates with a small seeded generator, seeded
from the opportunity's id and `k`), and play n shows place `(n − 1) mod 20` of its run. When a
run would start with the line the previous run ended on, its first two places swap. The list
and the shuffle are in shared, so Claude's tool can quote the same line.
`celebratedText(n)`: "once", "{n} times".

**Rationale**: The owner wants replays to be fun and counted, and the lines in a random order
with no repeats within 20 plays (2026-11-28). A shuffle per run of 20 gives exactly that. Seeding
it from the id and the run, rather than storing an order, keeps it the same on every device and
for Claude with nothing new to store, and makes it testable. An atomic add keeps the count right
without a version.

**Alternatives considered**: lines in a fixed order (not random); a fresh random pick each play
(repeats within 20); a stored shuffled order (more to store and keep in step for the same
result); counting on the device (differs per device); counting only dismissals (a play is a
play).

## §2 The wrap-up checklist

**Decision**: An optional `wrapUp: { items: [{ id, name, done, doneVia? }], version }` on the
opportunity item. Missing means the three standard items (`offer-letter`, `background-check`,
`notice`), none done, version 0. `PATCH /opportunities/:id/wrap-up` replaces the items when the
version matches and the opportunity is Accepted, and increments the version. It isn't removed
when the opportunity leaves Accepted (FR-017). Limits: 20 items, names 1–100 characters after
trimming, unique ids matching the field-id pattern; a new item gets its id from the web app.

**Rationale**: The items are few and belong to one opportunity; a full replace with a version
mirrors the custom offer fields (feature 013) and keeps rename, reorder and remove simple.

**Alternatives considered**: one item per checklist entry (more keys for at most 20 short
strings); merge patches per item (more validation paths for no gain).

## §3 "Thanked" on a lead

**Decision**: `PATCH /leads/:id` accepts `thanked: boolean`. True stores `thanked: { at, via? }`;
false removes it. The lead's page and the checklist show it; `list_leads` returns `thanked`.

**Rationale**: Thanking is a fact about the lead, wherever it's shown, and the existing lead
patch already carries `via` from Claude.

## §4 The recap

**Decision**: `GET /accepted` reads the table in pages (Scan, projecting the attributes the recap
needs), and returns the accepted opportunities with their acceptance dates (the `changedAt` of
the latest stage change to Accepted), newest first, and the recap:
`{ firstCreatedAt, opportunities, applications, interviewsHeld, offers, leads: [{ id, name }] }`.
Days are worked out on the device, from `firstCreatedAt` to the acceptance date, in calendar
days. The same shared `searchRecap` function serves the MCP tool.

- **Applications**: opportunities with any stage change to Applied, Contacted, Interviewing,
  Offer, Accepted, Declined or Rejected (FR-004).
- **Interviews held**: `interviewTimes` before now; on older items with only `interviewCount`,
  that count (interviews before feature 012 were all logged after they happened).
- **Offers**: opportunities with `offer`.
- **Leads**: the leads named by any opportunity's `leadId`, once each, by name; a deleted lead is
  left out.

**Rationale**: One request for one person's data, a few hundred items. Both functions already
have `grantReadWriteData`, which includes Scan.

**Alternatives considered**: see the plan's Complexity Tracking.

## §5 Shared rules

**Decision**: `packages/shared/src/accepted.ts` holds `startText`, `wrapUpOutcome`,
`wrapUpOthers` (other opportunities that are open, or closed after the acceptance date, but
not accepted), `wrapUpProgress` (`done` = ticked items + thanked leads + others no longer open;
`total` = items + leads + others), `DEFAULT_WRAP_UP_ITEMS` and `searchRecap`.

FR-016's "open when the checklist was first shown or since" is read as "open at the acceptance
or since", which needs no stored snapshot: an opportunity closed after the acceptance date was
open at it. The spec's FR-016 is worded to match.

## §6 The celebration in the web app

**Decision**: A `CelebrationProvider` in the layout holds which opportunity to celebrate.
`MoveStage` (the stage menu's API wrapper) calls `celebrate(opportunity)` after a successful move
to Accepted; the trophy card and the opportunity page call it for "Celebrate again"; the provider
checks the closed list for a pending flag (§1). The dialog reuses the existing focus trap, is
labelled by its heading, and a polite live region announces "You got the job! {title} at
{company}."
Opening it records the play (§1a); dismissing it (button or Escape) returns focus and leaves
the owner on the accepted opportunity's page. "Celebrate again" has no limit.

**Scene**: the banner's sun and grid at full-screen size, the sun rising over 1.5 s; 40 confetti
pieces in the theme's neon colors falling for up to 4 s, CSS keyframes only, `aria-hidden`.
`@media (prefers-reduced-motion: reduce)` removes every animation and shows the risen sun with
no confetti. Text sits on a solid panel so contrast never depends on the scene.

## §7 Overview and Archive

**Decision**: With an accepted opportunity in the closed list, the overview shows `TrophyCard`
(using `GET /accepted` for the most recent one and the progress) above the board, and heads the
board "Wrapping up your search" with a muted style and a link to the checklist. The Archive
splits its closed list into "Accepted" (first) and the rest, each with its own heading; search
and sort apply within each.

## §8 Closing others

**Decision**: The web app sends one ordinary stage change per selected opportunity, all at once
(`Promise.allSettled`), each with its own `expectedChangeCount` and the outcome from
`wrapUpOutcome`, after the owner confirms. It reports the ones that failed by company and reason,
and refreshes the lists. No bulk route.

**Rationale**: Each move stays an ordinary, recorded stage change (Principle II), and the
existing route, rules and conflict check apply unchanged. Ten requests finish well inside
SC-004's 30 seconds.

## §9 Claude

**Decision**:
- `get_accepted_offer({ opportunityId? })`: the most recently accepted opportunity (or the one
  named), its acceptance and start dates, how many times it has been celebrated, the recap, the start-date items, the leads with
  `thanked`, and the other open opportunities with the outcome each would get. When nothing is
  accepted, says so.
- `update_wrap_up({ opportunityId?, item?, done?, lead?, thanked? })`: ticks or unticks an item
  by name, or marks a lead thanked by name; unknown names are refused with the names that exist.
  Counts toward the 20-changes-a-minute limit and records `via: CLAUDE`.
- Drafting a thank-you uses `get_accepted_offer` and the existing lead and note tools; nothing
  is saved.
- Closing others through Claude uses the existing `move_opportunity`, one at a time.

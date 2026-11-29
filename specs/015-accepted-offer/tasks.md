---

description: "Task list for accepted offer, the win (feature 015)"
---

# Tasks: Accepted Offer, the Win

**Input**: Design documents from `specs/015-accepted-offer/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/changes.md](./contracts/changes.md),
[quickstart.md](./quickstart.md)

**Tests**: Required (Constitution Principle VI). Within each phase, write the tests first and see
them fail.

**Organization**: setup, a foundational phase (the shared rules, the celebration flag and count,
and `GET /accepted`), then one phase per user story (spec.md US1–US4), then polish.

**Pushing**: commit after each phase and push the branch (free: no Actions run). Open the pull
request and merge only when the owner says so.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1–US4 from spec.md

## Conventions that apply to every task

- **Tags**: a new test tag `accepted` (Vitest `// @module-tag accepted`; Playwright
  `{ tag: '@accepted' }`). Claude's tests are also `mcp`; the lead page's "Thanked" also `leads`.
- **Edits**: write multi-line edits with Python script files in the scratchpad (`newline=''`).
  Never pipe a check through `tail` when its exit code matters; run lint before any commit.
- **Names**:
  - in data: `celebrationPending` (true or missing), `celebrationCount` (missing = 0),
    `wrapUp: { items: [{ id, name, done, doneVia? }], version }` on the opportunity;
    `thanked: { at, via? }` on the lead;
  - shared (`packages/shared/src/accepted.ts`): `CELEBRATION_LINES` (20), `celebrationLine(id, n)`,
    `celebratedText(n)`, `startText(startDate, today)`, `DEFAULT_WRAP_UP_ITEMS`,
    `wrapUpItems(opportunity)`, `wrapUpOutcome(o)`, `wrapUpOthers(all, accepted, acceptedAt)`,
    `wrapUpProgress(...)`, `searchRecap(...)`, `acceptedAt(history)`; schemas
    `WrapUpSchema`, `WrapUpPatchSchema`, and `thanked` on `LeadPatchSchema`;
  - routes: `GET /accepted`, `POST /opportunities/:id/celebrations`,
    `PATCH /opportunities/:id/wrap-up`, `PATCH /leads/:id` with `thanked`;
  - for Claude: `get_accepted_offer`, `update_wrap_up`; `thanked` in `list_leads`;
  - on screen: "You got the job!", "Celebration #{n}", the line for n, "You start {date}, in {n}
    days" / "tomorrow" / "today" / "You started {date}", "Celebrate again", "Starting {date}, in
    {n} days" / "Started {date}" on the trophy card, "Celebrated once" / "Celebrated {n} times",
    "{done} of {total} done", "Wrapping up your search", "Accepted" (Archive heading), "Wrap up
    your search", "Close selected", "Close {n} opportunities?", "Thanked", "Before you start",
    "Sign the offer letter", "Background check", "Give notice", "Nothing left open", "No
    networking leads to thank".
- **The rules** (data-model.md, research §1–§5):
  - a move to Accepted sets `celebrationPending`, a move from Accepted removes it, in the
    stage-change transaction;
  - `POST …/celebrations` adds 1 atomically and removes the flag; only for an Accepted
    opportunity (409 `NOT_ACCEPTED`); any number of times;
  - `celebrationLine(id, n)`: each run of 20 plays is a shuffle of the 20 lines seeded from the
    id and the run; no line twice in a run, nor across a run's boundary (research §1a);
  - the wrap-up: at most 20 items, names 1–100 characters trimmed, unique ids; versioned (409
    "The checklist changed since you loaded it. Reload and try again."); only while Accepted; kept
    after;
  - others close as Declined with an offer or in the Offer stage, otherwise Withdrawn, each by
    an ordinary stage change;
  - the recap per research §4; days in calendar days on the device ("the same day" for 0).
- **Nothing changes without an acceptance**: the overview and Archive are identical when no
  opportunity is Accepted (FR-011, SC-005).

---

## Phase 1: Setup

- [X] T001 In `scripts/test-tags.mjs`, add the `accepted` tag (description: "Accepting an offer:
  the celebration, the trophy card, the Archive's Accepted section, the wrap-up checklist, and
  Claude's tools for them (feature 015)"), add it to `E2E_FEATURES`, and add `SOURCE_TAGS`
  entries before the catch-alls: `packages/shared/src/accepted.ts` → `['accepted', 'mcp']`,
  `packages/api/src/routes/accepted.ts` and `packages/api/src/repo/recapRepo.ts` →
  `['accepted', 'mcp']`, `packages/web/src/features/accepted/` → `['accepted']`. Add an entry
  in the task that creates its file if the tag check needs the file to exist. Run
  `npm run lint`.

---

## Phase 2: Foundational (the rules, the flag and count, and the recap)

**Purpose**: what every story reads: the shared rules, the celebration flag and count, and the
accepted list with the recap.

- [X] T002 [P] Tests first, in `packages/shared/tests/unit/accepted.test.ts` (new, `accepted`):
  - `celebrationLine`: for several ids, plays 1–20 and 21–40 each show all 20 lines once; the
    same id and n always give the same line; runs differ from each other and between ids (not
    in the list's order); play 21 never repeats play 20; no line empty or over 60 characters.
  - `celebratedText`: 1 "once", 2 "2 times", 7 "7 times".
  - `startText(startDate, today)`: future "in 29 days", 1 day "tomorrow", same day "today", past
    "started", undefined start → undefined; month and year boundaries.
  - `wrapUpOutcome`: with an offer → DECLINED; in OFFER without one → DECLINED; otherwise →
    WITHDRAWN.
  - `wrapUpOthers`: open ones; closed after the acceptance date (open at it); not closed before
    it; not the accepted one; not other accepted ones.
  - `wrapUpProgress`: ticked items + thanked leads + closed others over the totals; nothing open
    and no leads counts only items.
  - `searchRecap`: opportunities; applications from stage histories (each listed stage, and not
    an opportunity only ever Considering, Withdrawn or No Response); interviews held from
    `interviewTimes` before now, `interviewCount` for older items; offers; leads once each, by
    name, deleted leads left out; `firstCreatedAt` the earliest.
  - `acceptedAt(history)`: the `changedAt` of the latest change to ACCEPTED.
  - `wrapUpItems(opportunity)`: the three defaults when `wrapUp` is missing, else the stored.

  And in the schema tests (`packages/shared/tests/unit/schemas.test.ts` or a new
  `accepted-schemas.test.ts`): `OpportunitySchema` accepts the new optional attributes;
  `WrapUpPatchSchema` (strict: `items`, `expectedVersion`; 0–20 items; names trimmed, 1–100, with
  the contract's messages; unique ids matching the field-id pattern; `done` boolean);
  `LeadPatchSchema` accepts `thanked: true | false`; `LeadSchema` returns `thanked`.

  Then make them pass in **`packages/shared/src/accepted.ts`** (new, exported from the package
  index) and **`packages/shared/src/schemas.ts`**. Write the 20 lines in the app's voice: short,
  warm, game-flavoured, no brand or game names.
- [X] T003 Tests first, in `packages/api/tests/integration/stage-changes.test.ts` (or the
  existing stage-change file) and a new `packages/api/tests/integration/accepted.test.ts`
  (`accepted`):
  - a move to ACCEPTED sets `celebrationPending`, through the web route and with `via: CLAUDE`;
    a move from ACCEPTED to an open stage or another outcome removes it; other moves don't
    touch it.
  - `POST /opportunities/:id/celebrations`: count 0 → 1 → 2 → 3 on repeated calls, the flag
    removed; two calls at once give 2; 404 for a missing opportunity; 409 `NOT_ACCEPTED` for one
    that isn't Accepted; nothing else on the item changes; the count is kept after leaving
    Accepted and coming back.
  - `GET /accepted`: empty table → `{ accepted: [], recap }` with zeros; two accepted → newest
    acceptance first, with `startDate` from each offer; the recap's numbers against seeded data
    (stage histories, interviews, offers, leads); more items than one page of the read.

  Then make them pass:
  - **`packages/api/src/repo/opportunityRepo.ts`**: `changeStage` sets `celebrationPending` for
    `toStage` ACCEPTED and removes it when `fromStage` is ACCEPTED; `recordCelebration(id)`
    (`ADD celebrationCount :one REMOVE celebrationPending`, conditional on `stage = ACCEPTED`).
  - **`packages/api/src/repo/recapRepo.ts`** (new): a paginated Scan projecting the attributes
    the recap needs (opportunity items, stage-change items, lead names).
  - **`packages/api/src/routes/accepted.ts`** (new): the two routes, registered with the
    others; `searchRecap` from shared.

**Checkpoint**: the rules and the API are done; nothing on screen has changed. Commit and push.

---

## Phase 3: User Story 1 - The win moment (Priority: P1) 🎯 MVP

**Goal**: moving an opportunity to Accepted plays a full-screen celebration, as often as the
owner likes, counted, with a new line each time.

**Independent Test**: move an opportunity with an offer (start in 29 days) to Accepted: "You got
the job!", the company and title, "Celebration #1" with its line, "You start {date}, in 29
days" and the recap. Dismiss, "Celebrate again": "Celebration #2" and a different line.

- [X] T004 [US1] Tests first, in `packages/web/tests/celebration.test.tsx` (new, `accepted`):
  - a move to Accepted from the stage menu (`MoveStageMenu`) opens the celebration for that
    opportunity and sends `POST …/celebrations`; a move to any other stage doesn't;
  - its content: the heading, company and title, "Celebration #{saved + 1}" corrected from the
    response, the line for that number, the start text (each case), and the recap (`GET
    /accepted`) with the days ("the same day" for 0) and the leads by name;
  - a pending flag on an accepted opportunity in the closed list opens it once on load (the most
    recent if several); after it plays, a reload doesn't open it again;
  - "Celebrate again" (exported for the trophy card and the opportunity page) opens it any
    number of times, each a new play with the next number and line;
  - accessibility: a dialog labelled by its heading, a polite live announcement "You got the
    job! {title} at {company}.", focus moved in and trapped, Escape and the close button
    dismiss it, focus returns, and the owner is on the opportunity's page;
  - a failed `POST …/celebrations` still plays, numbered saved + 1;
  - the scene is `aria-hidden`.
- [X] T005 [US1] Make them pass in **`packages/web/src/features/accepted/`**:
  `CelebrationProvider` and `useCelebrate()` (rendered by `components/Layout.tsx`),
  `Celebration.tsx` and `Celebration.module.css` (full-screen sun and grid, 40 confetti
  pieces, keyframes for no more than 5 s in total; `prefers-reduced-motion: reduce` shows the
  risen sun, no confetti, no animation; text on a solid panel; light and dark tokens), the hooks
  `useAccepted()` (`GET /accepted`) and `useRecordCelebration()` in `api/hooks.ts`, and the call
  from **`components/MoveStageMenu.tsx`** on a successful move to Accepted. Add "Celebrate
  again" to **`pages/OpportunityDetail.tsx`** for an accepted opportunity.
- [X] T006 [US1] End to end, in `e2e/accepted.spec.ts` (new, `@accepted`): accept an
  opportunity with an offer; see the celebration and its recap; Escape; "Celebrate again" twice:
  the number and line change each time; a reload doesn't replay it on its own; axe on the open
  celebration in light and dark; with `reducedMotion: 'reduce'`, no running animations
  (`document.getAnimations()` empty); `@responsive`: on the iPhone, no sideways scrolling.

**Checkpoint**: the win moment works on its own. Commit and push.

---

## Phase 4: User Story 2 - The accepted job comes first (Priority: P1)

**Goal**: a trophy card on the overview, the board as the search wrap-up, and the Archive's
Accepted section.

**Independent Test**: with one accepted opportunity (start in 29 days) and three open: the
trophy card above the board, the board headed "Wrapping up your search", and "Accepted" first in
the Archive; with none accepted, both pages unchanged.

- [X] T007 [US2] Tests first, in `packages/web/tests/trophy.test.tsx` (new, `accepted`) and the
  existing `overview`/`archive` tests:
  - the trophy card: company, title, "Starting {date}, in {n} days" / "Started {date}" / no date;
    "Celebrated once" / "{n} times" (hidden at 0); a link to the opportunity; "Celebrate again";
    the progress "{done} of {total} done" linking to `#wrap-up`; the most recent of two;
  - the board heading "Wrapping up your search" and its quieter style class, every card's
    actions still there;
  - the Archive: an "Accepted" section heading and list above "Other closed opportunities", search
    and sort within each; with none accepted, today's single list;
  - with no accepted opportunity, the overview renders exactly as before (no card, no heading).
- [X] T008 [US2] Make them pass: **`features/accepted/TrophyCard.tsx`** (+ css),
  **`pages/Overview.tsx`** (card and heading when the closed list has an Accepted opportunity),
  **`pages/Archive.tsx`** (the two sections), **`components/StageBoard.tsx`** if the heading or
  quieter style lives there. Contrast at least 4.5:1 in light and dark.
- [X] T009 [US2] End to end, in `e2e/accepted.spec.ts`: the trophy card and heading after an
  acceptance, the Archive's Accepted section, moving it back to Offer removes both (the edge
  case), axe on the overview and Archive in light and dark, `@responsive` on the iPhone.

**Checkpoint**: Commit and push.

---

## Phase 5: User Story 3 - Wrap up the search (Priority: P2)

**Goal**: the checklist on the accepted opportunity: close others, thank leads, start-date items,
progress.

**Independent Test**: one accepted, two open without offers, one open with an offer, two linked
leads: close all three (two Withdrawn, one Declined), thank both, tick the three items: "7 of 7
done".

- [X] T010 [US3] Tests first, in `packages/api/tests/integration/accepted.test.ts` and
  `packages/api/tests/integration/leads.test.ts`:
  - `PATCH /opportunities/:id/wrap-up`: replaces the items, version + 1, returns the opportunity;
    the limits with the contract's messages; a stale version and two racing saves → 409; an
    opportunity that isn't Accepted → 409 `NOT_ACCEPTED`; items kept after it leaves Accepted;
    `doneVia` cleared by a web save;
  - `PATCH /leads/:id` `thanked: true` stores `{ at }` (with `via` through Claude), `false`
    removes it; other fields unchanged.

  Then make them pass in **`repo/opportunityRepo.ts`** (`saveWrapUp`, conditional on version and
  stage), **`routes/accepted.ts`**, **`repo/leadRepo.ts`** and **`routes/leads.ts`**.
- [X] T011 [US3] Tests first, in `packages/web/tests/wrap-up.test.tsx` (new, `accepted`) and
  `packages/web/tests/leads.test.tsx` (`leads`):
  - "Wrap up your search" (`id="wrap-up"`) on an accepted opportunity only;
  - others: each listed, ticked by default, with "Declined" or "Withdrawn"; untick one; "Close
    selected" asks "Close {n} opportunities?"; confirming sends one stage change each with its
    `expectedChangeCount` and outcome; one failure leaves the rest closed and names the failed
    one with its reason; "Nothing left open" when none;
  - leads: each linked lead once, with a "Thanked" checkbox saving on its own; "No networking
    leads to thank" when none;
  - "Before you start": the three defaults; tick and untick (saved with the version); add (up
    to 20, the 100-character limit), rename, remove after confirming; a conflict reloads and
    says why; "via Claude" beside an item ticked through Claude;
  - the progress, here and in the trophy card's query;
  - the lead's page shows "Thanked" and lets it be changed.
- [X] T012 [US3] Make them pass: **`features/accepted/WrapUp.tsx`** (+ css), the hooks
  `useSaveWrapUp()` and the `thanked` patch in `api/hooks.ts`, **`pages/OpportunityDetail.tsx`**
  (the checklist), **`pages/Leads.tsx`** ("Thanked"). Touch targets at least 44 px; no sideways
  scrolling on a phone.
- [X] T013 [US3] End to end, in `e2e/accepted.spec.ts`: the independent test above, each closed
  opportunity's history showing its stage change, the lead's page showing "Thanked", axe on the
  checklist in light and dark, `@responsive` on the iPhone.

**Checkpoint**: Commit and push.

---

## Phase 6: User Story 4 - Claude knows I got the job (Priority: P3)

**Goal**: `get_accepted_offer` and `update_wrap_up`; `thanked` in `list_leads`.

**Independent Test**: through the MCP test client, read the accepted offer, tick "Background
check", mark a lead thanked; the web app's data shows both, via Claude.

- [X] T014 [US4] Tests first, in `packages/api/tests/integration/mcp-accepted.test.ts` (new,
  `accepted`, `mcp`) and the tool-list tests (`mcp-read-tools`, `mcp-write-tools`,
  `mcpHandler`):
  - `get_accepted_offer`: nothing accepted → "No accepted offer yet."; one; two (most recent, or
    the one named); the dates, `celebrations`, recap, checklist (`viaClaude`), leads
    (`thanked`), others with `closesAs`;
  - `update_wrap_up`: tick and untick an item by name (any case), mark a lead thanked and not;
    unknown names refused with the names that exist; both or neither of item and lead refused;
    the change limit; `via: CLAUDE` recorded; no input that adds, renames or removes items;
  - `list_leads` returns `thanked`;
  - the tool list, descriptions and hints pinned, and still no tool that deletes.
- [X] T015 [US4] Make them pass in **`packages/api/src/mcp/tools.ts`**: the two tools, registered
  after the lead tools, with descriptions that say a thank-you note is drafted from the lead and
  its notes and isn't saved, and that closing others is done with `move_opportunity`.

**Checkpoint**: Commit and push.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T016 [P] Contracts: add the routes and attributes to
  `specs/001-job-opportunity-tracker/contracts/api.openapi.yaml` and the tools to
  `specs/003-mcp-server/contracts/mcp-tools.md` (check the YAML with `prettier --parser yaml`).
- [X] T017 [P] Docs and diagrams (constitution, Development Workflow):
  - `README.md`: a paragraph on accepting an offer (the celebration, its count and lines, the
    trophy card, the Archive section, the checklist) after the Settings paragraph; the Claude
    tools sentence; the data note.
  - The "What's stored" diagram: `celebrationPending`, `celebrationCount` and `wrapUp` on
    OPPORTUNITY, `thanked` on LEAD. The system diagram is unchanged (say so in the validation
    record).
  - `specs/001-job-opportunity-tracker/data-model.md`: a pointer to feature 015.
  - Check every changed diagram draws with Mermaid 11 (`scratchpad/mmd/check.mjs`).
- [X] T018 Full gates: `npm run lint`, `npm run typecheck`, `npm run build`, `npm test` with
  coverage, `npm run test:e2e`, then `npm run test:mutation` (every file, since shared schemas
  changed); work through survivors in the new code. Write
  `specs/015-accepted-offer/checklists/validation.md` (automated results, diagrams, and the
  owner's "By hand" and deployed boxes left open).
- [X] T019 **Only when the owner says so**: open the pull request, merge when every check is
  green, and confirm the deploy and its smoke test.
- [ ] T020 **After the deploy**: the owner's checks (quickstart.md "By hand"). Claude's
  connector may need reconnecting to see the new tools.

---

## Dependencies & Execution Order

- **Setup (T001)**, then **Foundational (T002–T003)**: every story needs the rules, the flag
  and count, and `GET /accepted`.
- **US1 (T004–T006)** first: the celebration.
- **US2 (T007–T009)** uses "Celebrate again" from US1, and the progress from US3's rules (in
  shared already); its card shows the progress from the defaults until US3 lands.
- **US3 (T010–T013)** needs only the foundational phase for its API; its web part sits on the
  opportunity page beside US1's button.
- **US4 (T014–T015)** needs the foundational phase and US3's API (T010).
- **Polish (T016–T018)** comes last. T019 and T020 wait for the owner.

## Parallel Opportunities

- **Foundational**: T002 (shared) beside T003's tests.
- **Stories**: US3's API (T010) beside US1's web work; Claude's tools (T014–T015) beside any web
  phase once T010 is done.
- **Polish**: T016 and T017.

## Implementation Strategy

- **MVP**: Foundational plus US1: the celebration, counted, with its lines and recap.
- **Then**: US2 makes the overview and Archive put the job first, US3 adds the checklist, US4
  adds Claude.
- **One PR** when the owner says to merge.

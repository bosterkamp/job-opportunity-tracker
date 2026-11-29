# Implementation Plan: Accepted Offer, the Win

**Branch**: `015-accepted-offer` | **Date**: 2026-11-28 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/015-accepted-offer/spec.md`

## Summary

Accepting an offer becomes the app's big moment: a full-screen celebration, a trophy card on the
overview, an "Accepted" section at the top of the Archive, and a wrap-up checklist on the
accepted opportunity.

- **Storage** (research §1–§3), all optional attributes on existing items, so no migration:
  - `celebrationPending` on an opportunity, set by the move to Accepted (from any source) and
    removed when the celebration plays or the opportunity leaves Accepted;
  - `celebrationCount` on an opportunity: how many times its celebration has played;
  - `wrapUp` on an opportunity: its start-date items and a version; missing means the three
    standard items, none done;
  - `thanked` on a lead: when, and whether through Claude.
- **The API** (research §4, contracts/changes.md):
  - `GET /accepted`: every accepted opportunity with its acceptance date, newest first, and the
    search recap, worked out from one paginated read of the table;
  - `POST /opportunities/:id/celebrations` records a play: adds one to `celebrationCount` and
    clears `celebrationPending`;
  - `PATCH /opportunities/:id/wrap-up` replaces the items, conditional on the version;
  - `PATCH /leads/:id` accepts `thanked: true | false`;
  - the stage-change route sets or clears `celebrationPending` in the same transaction.
  - No infrastructure change: the routes go through the API's catch-all route, and both
    functions already have read and write access to the table, Scan included.
- **The rules** (shared, research §5): the recap, the countdown wording, the celebration's
  fun line for each play, which outcome closes
  another opportunity (Declined with an offer or in the Offer stage, else Withdrawn), which
  opportunities the wrap-up covers, and the progress count.
- **The web app** (research §6–§8):
  - a `Celebration` dialog opened from one place in the layout, by a move to Accepted, by a
    pending celebration on load, or by "Celebrate again"; its sun, grid and confetti are CSS,
    with a still version for reduced motion;
  - a `TrophyCard` above the board and the "Wrapping up your search" board heading;
  - the Archive's "Accepted" section;
  - a `WrapUp` checklist on the accepted opportunity's page;
  - "Thanked" on the lead's page.
- **Claude** (research §9): `get_accepted_offer` and `update_wrap_up`; `list_leads` returns
  `thanked`. Thank-you notes are drafted from the existing lead and note tools.

## Technical Context

**Language/Version**: TypeScript 6.0, as in features 001–014

**Primary Dependencies**: No new dependencies (the confetti is CSS)

**Storage**: DynamoDB, the existing table: new optional attributes on opportunity and lead items

**Testing**:
- **Vitest**:
  - **Shared**:
    - the wrap-up schema (up to 20 items, names 1–100 characters, unique ids, the version);
    - `searchRecap`: every count against hand-built data, including applications from stage
      histories, interviews held from `interviewTimes` (and `interviewCount` on older items),
      offers, leads listed once, and the days ("the same day" for 0);
    - `startText`: in n days, tomorrow, today, started, none;
    - `celebrationLine`: each run of 20 plays shows all 20 lines once, in a shuffled order that
      is the same for the same id and differs between runs and ids; no repeat across a run's
      boundary; `celebratedText` ("once", "7 times");
    - `wrapUpOutcome`: Declined with an offer or in the Offer stage, Withdrawn otherwise;
    - `wrapUpOthers` and `wrapUpProgress`: open now or open at the acceptance, excluding other
      accepted opportunities, and the counts.
  - **API integration**:
    - a move to Accepted sets `celebrationPending`, through the web app and through Claude; a
      move out clears it; `POST /celebrations` adds one to the count each time, clears it, and
      refuses an opportunity that isn't Accepted; two plays at once both count;
    - `PATCH /wrap-up`: replacing, the limits, a stale version, two racing saves, an opportunity
      that isn't Accepted refused, items kept when it leaves Accepted;
    - `PATCH /leads/:id` with `thanked`;
    - `GET /accepted`: newest first, the recap, more than one page of items, an empty table.
  - **MCP integration**: `get_accepted_offer` (none, one, two accepted), `update_wrap_up` by item
    and lead name, unknown names, the change limit, "via Claude" recorded, and no way to add,
    rename or remove items; `list_leads`' `thanked`.
  - **Web**:
    - the celebration: opened by a move to Accepted, by a pending flag (once), and by
      "Celebrate again", any number of times; each play recorded, "Celebration #n" and the line
      for n; its words, recap and countdown; focus and Escape; the still version with reduced
      motion; a failed save still plays, numbered one more than the last saved count;
    - the trophy card and the board heading, and nothing changed without an acceptance;
    - the Archive's Accepted section;
    - the checklist: closing others (confirmation, outcomes, one failure), thanking leads,
      items added, renamed, ticked and removed, progress;
    - "Thanked" on the lead's page.
- **Playwright** (`@accepted`, with `@responsive` where the layout matters):
  - move an opportunity to Accepted, see the celebration, dismiss it, open it again: the count
    and the line change, and the trophy card says "Celebrated 2 times";
  - the trophy card on the overview and the Archive's Accepted section;
  - wrap up: close others, thank a lead, tick items, progress to done;
  - axe on the celebration, the overview and the checklist in light and dark, with reduced
    motion;
  - on the iPhone, the celebration and checklist without sideways scrolling.
- **Quality gates**: coverage of at least 80% and a mutation score of at least 95%.

**Target Platform**: Current desktop browsers and iOS 16.4+ (Safari and the installed app); the
AWS Lambda API and MCP server

**Project Type**: Web application (React SPA, Lambda API, MCP server)

**Performance Goals**:
- The celebration opens as soon as the move is saved (SC-001); its recap loads alongside.
- `GET /accepted` reads the table once, in pages: for one person's data, a few hundred items.
  The overview calls it only when the closed list has an accepted opportunity, and caches it.

**Constraints**:
- WCAG 2.1 AA in light and dark; the celebration announced and focus-trapped; no movement with
  reduced motion, and movement for no more than 5 seconds otherwise.
- With no accepted opportunity, the overview and Archive are unchanged (SC-005).
- Items stored before this feature work with no migration.

**Scale/Scope**: three new attributes, three new routes and one changed, two new tools and one
changed, four new components, changes to the overview, the Archive, the opportunity page, the
lead page and the stage menu; about 20 source files

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How the plan complies | Status |
|---|---|---|
| I. Pipeline-centric workflow | Accepted stays one of the existing outcomes; closing others is a set of ordinary stage changes, one per opportunity. | PASS |
| II. History is never lost | Every close from the wrap-up is a stage change in that opportunity's history. Nothing is deleted; removing a checklist item asks first. Leaving Accepted keeps the checklist. | PASS |
| III. Fast capture, progressive detail | Nothing new is required anywhere. | PASS |
| IV. Data privacy & ownership | New data is stored with the owner's behind the same sign-in. Claude can read, tick and mark thanked, but can't add, rename or remove items, or delete anything. Thank-you drafts stay in the conversation. | PASS |
| V. Simplicity (YAGNI) | Optional attributes on existing items; the recap is worked out, not stored; the confetti is CSS with no library. One table read for the recap is justified below. | PASS |
| VI. Test the rules | The recap, the outcomes for closing others, the progress, the celebration flag and the checklist's validation are unit- and integration-tested; the flows end to end. | PASS |
| VII. Automated quality gates | Same pipeline; a new `accepted` test tag. Pushed after each commit; the PR and merge happen when the owner says so. | PASS |
| Workflow: diagrams | The system diagram is unchanged (same API, Lambdas and table; no new route group beyond the catch-all). The README's "What's stored" diagram gains the new attributes on OPPORTUNITY and LEAD, checked to draw. | PASS |

**Scope & Data Constraints**: an opportunity still needs only a company and a title.

**Post-design re-check (after Phase 1)**: PASS.

## Project Structure

### Documentation (this feature)

```text
specs/015-accepted-offer/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── changes.md
└── checklists/
    └── requirements.md
```

### Source Code (repository root)

```text
packages/shared/src/
├── accepted.ts            # new: recap, start text, outcomes for others, progress, defaults
└── schemas.ts             # wrapUp, celebrationPending, celebrationCount, thanked, patches

packages/api/src/
├── repo/opportunityRepo.ts  # changeStage sets/clears celebrationPending; wrap-up; celebrations
├── repo/leadRepo.ts         # thanked
├── repo/recapRepo.ts        # new: one paginated read for the recap
├── routes/accepted.ts       # new: GET /accepted, POST celebrations, PATCH wrap-up
├── routes/leads.ts          # thanked on PATCH
└── mcp/tools.ts             # get_accepted_offer, update_wrap_up, list_leads' thanked

packages/web/src/
├── features/accepted/       # new: celebration context, Celebration, TrophyCard, WrapUp
├── components/Layout.tsx    # hosts the celebration
├── components/MoveStageMenu.tsx  # a move to Accepted opens it
├── pages/Overview.tsx       # trophy card, board heading
├── pages/Archive.tsx        # Accepted section
├── pages/OpportunityDetail.tsx   # WrapUp, Celebrate again
└── pages/Leads.tsx          # Thanked

e2e/accepted.spec.ts         # new
```

**Structure Decision**: The existing monorepo; the feature's web code in `features/accepted/`,
as offers are in `features/offers/`.

## Complexity Tracking

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| One paginated read of the whole table for `GET /accepted` | "Applications sent" needs every opportunity's stage history, which the lists don't carry. | Guessing applications from the current stage miscounts Withdrawn and No Response; reading each opportunity's partition is one request per opportunity. |
| A celebration flag on the opportunity | The celebration must play once for a move made through Claude, on any device, and not for opportunities accepted before this feature. | Remembering on the device repeats it on every device; inferring from the history can't tell a seen celebration from an unseen one. |

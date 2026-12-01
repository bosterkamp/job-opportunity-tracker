# Data Model: Accepted Offer, the Win

All changes are optional attributes on existing items in the existing table. Items stored before
this feature read as: no celebration pending, the three standard wrap-up items with none done,
and no lead thanked. No migration.

## Opportunity (`OPP#<id>` / `OPP`)

| Attribute | Type | Rule |
|---|---|---|
| `celebrationPending` | `true`, or missing | Set by a stage change to Accepted; removed by a stage change from Accepted, or by `POST /opportunities/:id/celebrations`. |
| `celebrationCount` | integer ≥ 0, or missing (0) | Incremented by 1, atomically, by every `POST /opportunities/:id/celebrations`. Kept when the opportunity leaves Accepted. |
| `wrapUp.items` | list of `{ id, name, done, doneVia? }` | At most 20; `id` matches `^[A-Za-z0-9_-]{1,100}$` and is unique; `name` 1–100 characters after trimming; `doneVia` is `CLAUDE` when ticked through Claude, removed when ticked or unticked in the web app. |
| `wrapUp.version` | integer ≥ 0 | Incremented by every save; a save must name the current one. Missing `wrapUp` is version 0. |

Defaults when `wrapUp` is missing: `offer-letter` "Sign the offer letter", `background-check`
"Background check", `notice` "Give notice", none done.

`wrapUp` can be saved only while the opportunity is Accepted, and is kept when it leaves.

## Lead (`LEAD#<id>` / `LEAD`)

| Attribute | Type | Rule |
|---|---|---|
| `thanked` | `{ at: timestamp, via?: 'CLAUDE' }`, or missing | Set by `PATCH /leads/:id` with `thanked: true`; removed with `thanked: false`. Setting it removes `noThanksNeeded`. |
| `noThanksNeeded` | `{ at: timestamp, via?: 'CLAUDE' }`, or missing | A decision not to thank the lead (2026-11-30). Set with `noThanksNeeded: true`; removed with `false`. Setting it removes `thanked`; both `true` at once is refused. |

## Worked out, not stored

- **Celebration line**: `celebrationLine(opportunityId, n)`: each run of 20 plays is a shuffle of
  the 20 lines, seeded from the id and the run, so no line repeats within a run (research §1a).
- **Acceptance date**: the `changedAt` of the opportunity's latest stage change to Accepted.
- **Search recap** (`searchRecap`): `firstCreatedAt`, `opportunities`, `applications`,
  `interviewsHeld`, `offers`, `leads` (see research §4).
- **Others to wrap up** (`wrapUpOthers`): every other opportunity that is open, or closed after
  the acceptance date, except accepted ones. Each closes as Declined if it has an offer or is in
  the Offer stage, otherwise Withdrawn.
- **Progress** (`wrapUpProgress`): done = ticked items + leads thanked or needing no thanks +
  others no longer open;
  total = items + leads + others.

```mermaid
erDiagram
    OPPORTUNITY ||--o{ STAGE_CHANGE : "its history, including the move to Accepted"
    OPPORTUNITY }o--o| LEAD : "came through"
    OPPORTUNITY {
        string partitionKey PK "OPP#id"
        string sortKey "OPP"
        string stage "ACCEPTED for a win"
        boolean celebrationPending "until the celebration first plays"
        number celebrationCount "how many times it has played"
        map wrapUp "start-date items and a version"
    }
    STAGE_CHANGE {
        string partitionKey PK "OPP#id"
        string sortKey "CHANGE#seq"
        string toStage
        string changedAt "the acceptance date, for Accepted"
    }
    LEAD {
        string partitionKey PK "LEAD#id"
        string sortKey "LEAD"
        map thanked "when, and whether via Claude"
        map noThanksNeeded "when, and whether via Claude"
    }
```

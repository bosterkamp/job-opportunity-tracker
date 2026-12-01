# Contract Changes: Accepted Offer, the Win

Changes to the API ([api.openapi.yaml](../../001-job-opportunity-tracker/contracts/api.openapi.yaml))
and the MCP tools ([mcp-tools.md](../../003-mcp-server/contracts/mcp-tools.md)). Both files are
updated with these when the feature is built.

## API

### `GET /accepted` (new)

```json
{
  "accepted": [
    { "id": "01J…", "company": "Northwind Labs", "title": "Staff Platform Engineer",
      "acceptedAt": "2026-11-28T15:00:00.000Z", "startDate": "2026-12-27" }
  ],
  "recap": {
    "firstCreatedAt": "2026-09-02T14:10:00.000Z",
    "opportunities": 42,
    "applications": 31,
    "interviewsHeld": 17,
    "offers": 3,
    "leads": [{ "id": "01K…", "name": "Dana Reyes" }]
  }
}
```

`accepted` is newest acceptance first, and empty when nothing is accepted. `startDate` is the
offer's, when there is one.

### `POST /opportunities/{id}/celebrations` (new)

No body. Records one play of the celebration: adds 1 to `celebrationCount` and removes
`celebrationPending`. 200 with the opportunity. Any number of calls; each counts. 404 when it
doesn't exist; 409 `NOT_ACCEPTED` "Only an accepted opportunity has a celebration." when it
isn't Accepted.

### `PATCH /opportunities/{id}/wrap-up` (new)

```json
{ "items": [{ "id": "offer-letter", "name": "Sign the offer letter", "done": true }],
  "expectedVersion": 0 }
```

200 with the opportunity (its `wrapUp` at the new version). 400 for the limits ("You can have at
most 20 items", "Name the item", "Must be 100 characters or fewer", "Each item needs its own
id"). 409 `NOT_ACCEPTED` "Only an accepted opportunity has a wrap-up checklist." 409
`CONFLICT` "The checklist changed since you loaded it. Reload and try again." for a stale
version.

### `PATCH /leads/{id}` (changed)

Accepts `thanked: true | false` alongside the existing fields. The lead returns `thanked: { at,
via? }` when set. Since 2026-11-30 it also accepts `noThanksNeeded: true | false`, returned as
`noThanksNeeded: { at, via? }`; setting either removes the other, and both `true` at once is a
400 ("A lead can't be both thanked and need no thanks").

### `POST /opportunities/{id}/stage-changes` (changed behavior)

A move to Accepted sets `celebrationPending: true`; a move from Accepted removes it. Request and
response shapes are unchanged.

### Opportunity (changed)

Gains optional `celebrationPending`, `celebrationCount` and `wrapUp: { items, version }`.

## MCP tools

### `get_accepted_offer` (new, read-only)

Input: `{ opportunityId?: string }`. Output: the accepted opportunity (most recent when none is
named), `acceptedAt`, `startDate`, `celebrations` (the play count), the recap,
`checklist: [{ name, done, viaClaude }]`, `leads: [{ name, thanked, noThanksNeeded }]`,
`others: [{ id, company, title, stage, closesAs }]`. When nothing is accepted: "No accepted offer
yet."

### `update_wrap_up` (new)

Input: `{ opportunityId?: string, item?: string, done?: boolean, lead?: string, thanked?:
boolean, noThanksNeeded?: boolean }`; exactly one of `item` + `done`, `lead` + `thanked`, or
`lead` + `noThanksNeeded` (2026-11-30). Names match case-insensitively.
Unknown names: "Unknown checklist item: X. Items are …" / "Unknown lead: X. Leads that helped are
…". Counts toward the change limit; recorded as through Claude. It can't add, rename or remove
items.

### `list_leads` (changed)

Each lead gains `thanked: boolean` and `noThanksNeeded: boolean`.

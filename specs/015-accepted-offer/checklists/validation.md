# Validation: Accepted Offer, the Win

**Purpose**: Record that feature 015 works, locally and once deployed, before calling it done.
**Started**: 2026-11-28

## Automated (local, 2026-11-28)

- [x] Lint (including the test-tag check), typecheck, and build (all packages, CDK synth) pass
- [x] All unit and integration tests pass: 1,983. Coverage: 99.49% of lines, 99.46% of
  statements, 99.43% of functions, 98.00% of branches (the gate is 80%). They cover:
  - **The rules** (shared):
    - the 20 lines: every run of 20 plays shows each once; the same id and play always give the
      same line (two runs pinned); runs differ from each other, between ids and from the
      list's order; no line twice in a row across a run's boundary, and the first run never
      swapped;
    - "once" / "{n} times"; the start-date countdown (in n days, tomorrow, today, started,
      none) across month, year and daylight-saving boundaries; "the same day";
    - the acceptance date (the latest change to Accepted, by date);
    - the standard start-date items; marking items ticked through Claude;
    - Declined with an offer or in the Offer stage, Withdrawn otherwise; the others open now
      or closed since the acceptance, never an accepted one; the progress;
    - the recap: applications from stage histories, interviews held (and older counts),
      offers, the first opportunity, and the leads who helped, once each, with "thanked";
    - the schemas: the new opportunity and lead attributes, the checklist save (20 items,
      names 1–100 characters, unique ids, the version) and the accepted list.
  - **The API**:
    - a move to Accepted sets the pending flag (web and through Claude), a move away removes
      it, other moves leave it alone;
    - `POST …/celebrations`: counts 1, 2, 3, two at once count as two, the flag cleared, nothing
      else touched, the count kept after leaving Accepted; 404, and 409 `NOT_ACCEPTED`
      (including an opportunity that leaves Accepted between the read and the play);
    - `PATCH …/wrap-up`: replaces the items at the next version; a stale version and two
      racing saves (409); only while Accepted; kept after leaving; the Claude mark kept,
      added and cleared as it should be;
    - `PATCH /leads/:id` with `thanked` (and through Claude);
    - `GET /accepted`: empty, newest acceptance first with start dates, one moved back left
      out, and the recap against seeded data, read in pages.
  - **The web app**:
    - the celebration after a move to Accepted (and not after other moves), its number from
      the saved count then the server's, its line, start date, recap and 40 confetti pieces;
      "Celebrate again" any number of times, each counted with its own line; once on load for
      an acceptance made elsewhere (the most recent), never twice when a list reloads
      mid-play; announced politely, focus moved in and kept, Escape or Close returning focus
      or opening the job's page; a play that can't be saved still plays and is saved when
      back online;
    - the trophy card (start, "Celebrated once / n times", the wrap-up's progress from this
      job's own acceptance, "Celebrate again"); the board headed "Wrapping up your search";
      the overview unchanged, with no extra request, when nothing is accepted;
    - the Archive's Accepted section first, searched within each section;
    - the checklist: closing others after asking (singular and plural, "Closing…", Escape
      held while closing, failures named), thanking leads (shown at once, put back on a
      failure), the start-date items (ticked at once, added, renamed trimmed, removed after
      asking, at most 20, blank names refused, a failed save put back without a reload, a
      conflict reloading the opportunity and saving the next from the reloaded version);
    - "Thanked" on the Leads page, with its date and "via Claude".
  - **Claude's tools**: `get_accepted_offer` (nothing accepted, one, the one named of two, one
    not accepted refused) and `update_wrap_up` (items and leads by name in any case, unknown
    names refused with the names there are, exactly one pair, the change limit, marked through
    Claude); `list_leads`' `thanked`; every tool list, description and hint pinned, still none
    that deletes.
- [x] End-to-end: the full suite passes on desktop and iPhone (133 runs, 9 skipped by design).
  - **One flake**: the Settings accessibility test timed out once on the iPhone, in code this
    feature doesn't touch. It passed 3 of 3 when rerun.
  - **New in `e2e/accepted.spec.ts`**:
    - the win after a move, then "Celebrate again" twice (a new number and line each time), not
      replayed by a reload, and #4 after it;
    - an acceptance made through the API played once when the overview loads;
    - the trophy card, the heading and the Archive's section, gone again when the job is moved
      back to Offer;
    - the wrap-up end to end: others closed (Declined and Withdrawn, each with its stage change
      and note), leads thanked, items ticked, "8 of 8 done" on the page and the trophy card;
    - with reduced motion, nothing animating.
  - **Accessibility**: axe finds nothing on the open celebration, the overview, the Archive and
    the checklist, in light and dark; no sideways scrolling on the iPhone.
- [x] Mutation testing: the full run scored 96.48% (the gate is 95%), but the new web code
  only 77%.
  - **Survivors in the new code**, worked through after the run:
    - a real bug: a tick shown at once could hide a value that came back from elsewhere; a
      tick now shows until its save is done or put back;
    - checks that couldn't change a result were removed: the wrap-up route's own version
      check (the save's condition refuses a stale one), the accepted id in `wrapUpOthers`,
      the stage beside the pending flag, the leads' sort option, and a same-date tie-break;
    - about 25 tests were added (listed above);
    - marked, with reasons: hook dependency lists, the confetti's look, guards behind
      disabled buttons, one filter whose dropped items add nothing, and a version check whose
      mutant behaves the same.
  - **Forced runs** of the new files then gave 100% for the shared rules, the API route, the
    recap repository, the celebration, the trophy card, "Thanked" and the checklist's saves,
    and 99.39% for the checklist. Its last survivor, the instant tick, can't be seen in the
    test DOM and is marked; the end-to-end test covers it. The project's score is now 98.16%.
- [x] The API Lambda bundle guard went from 500 KB to 600 KB (the owner agreed, 2026-11-28):
  it was 497 KB on master, about 450 KB of it zod, and is 505 KB with this feature.

- [x] **Architecture diagrams** (constitution):
  - **System diagram**: unchanged. The new routes use the same API Lambda, catch-all route
    and table, and Claude's tools the same MCP Lambda.
  - **"What's stored" diagram** (README): `celebrationPending`, `celebrationCount` and `wrapUp`
    on OPPORTUNITY, `thanked` on LEAD.
  - **[data-model.md](../data-model.md)**: has the feature's own diagram.
  - **Checked**: every diagram in the README and the feature's data model drawn with Mermaid 11
    without errors.

## By hand (needs the owner, after deploy; quickstart.md "By hand")

- [ ] **The win** (step 1)
- [ ] **Reduced motion** (step 2)
- [ ] **The overview and Archive** (step 3)
- [ ] **Wrap up** (step 4)
- [ ] **Through Claude** (step 5). (The connector may need reconnecting to see the new tools.)
- [ ] **Accepted by mistake** (step 6)
- [ ] **iPhone** (step 7)

## Deployed

- [x] Merged when the owner says so, once every check passes (ci, e2e, mutation, changes,
  secrets)
  - PR #44 merged on 2026-11-28, but master's e2e run failed twice on the wrap-up test, so the
    deploy was skipped. The closes had saved, but the open list, read from an index that can
    lag just behind a stage change, still had them while the closed list already did. The
    checklist now keeps the newer copy (the higher change count) of one in both lists. The
    accepted spec then passed 32 of 32 (each test four times on both devices).
  - The fix, PR #45, merged on 2026-11-29 after every check passed; master's CI passed in full.
- [x] The deploy's smoke test passes (2026-11-29)

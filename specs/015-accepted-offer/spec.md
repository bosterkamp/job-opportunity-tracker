# Feature Specification: Accepted Offer, the Win

**Feature Branch**: `015-accepted-offer`

**Created**: 2026-11-28

**Status**: Draft

**Input**: User description: "I don't like the accepted offer as just another closed state. That's
the whole point of the web application! What should we do to make it stand out more? It's almost
like once the offer is accepted, the app is done and there is no need for it. Almost like you beat
a video game!" Agreed with the owner (2026-11-28): items 1 to 3 of the proposal, a celebration
when an offer is accepted, an overview and Archive that put the accepted job first, and a
wrap-up checklist. Item 4, closing out a search as a "season" so a later search starts fresh, is
a separate, later feature.

## Clarifications

### Session 2026-11-30 (after release)

- Q: Which networking leads does the checklist list to thank, and the recap count? → A: Every
  networking lead, not only those linked to an opportunity. Claude's tools use the same list.
- Q: Should the other open opportunities start ticked to close? → A: No. Every checklist box
  starts unticked; the owner ticks the ones to close.
- Q: How does the checklist look once something is done? → A: A ticked start-date item is
  greyed and can't be renamed or removed until it's unticked. A lead reads just its name until
  thanked, then greyed with "Thanked" and the date after it. Each part is its own panel, with a
  progress bar.
- Q: Can the owner record that a lead won't be thanked? → A: Yes. "No thanks needed" records
  that decision with its date (greyed, with an Undo). It counts as done, and it and "Thanked"
  replace each other. Claude can set it too.

### Session 2026-12-01

- Q: Is getting the job a level, or the game? → A: The whole game. Each stage the search moves
  through is a level; accepting an offer beats the game. The trophy card says "Game complete"
  (not "Level complete"), and no celebration line speaks of finishing a single level.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The win moment (Priority: P1)

I've just accepted an offer. When I move the opportunity to Accepted, the app celebrates with me
instead of quietly filing it away: a full-screen "You got the job!" with the company and the
title, how long until I start, and a recap of the search that got me here. In the site's
synthwave look it feels like beating the whole game, not just a level: the striped sun rises over the neon grid and
confetti falls.

**Why this priority**: This is the moment the whole app works toward, and today it's the least
remarkable thing in it.

**Independent Test**: Move an opportunity with an offer (start date in 29 days) to Accepted:
the celebration fills the screen with "You got the job!", the company, the title, "You start
Dec 27, in 29 days" and the recap. Dismiss it, then open it again from the opportunity.

**Acceptance Scenarios**:

1. **Given** an open opportunity, **When** I move it to Accepted in the web app, **Then** a
   full-screen celebration appears, headed "You got the job!", with the company and the title.
2. **Given** the accepted opportunity's offer has a start date in the future, **Then** the
   celebration says "You start {date}, in {n} days" ("tomorrow" for 1 day, "today" for 0); with a
   past start date it says "You started {date}"; with no start date it says nothing about it.
3. **Given** the celebration, **Then** it shows a recap of the search (FR-004): days from the
   first opportunity I tracked to this acceptance, opportunities tracked, applications sent,
   interviews held, offers received, and the names of the networking leads that helped.
4. **Given** the celebration, **Then** it shows the sun rising over the grid and falling
   confetti for a few seconds, then settles; **Given** the device asks for reduced motion,
   **Then** it shows the same scene and words, still, with no movement.
5. **Given** the celebration, **When** it opens, **Then** a screen reader announces "You got
   the job!" with the company and title, and keyboard focus moves into it; **When** I dismiss it
   (a button, or Escape), **Then** focus returns to where I was and I'm on the accepted
   opportunity's page.
6. **Given** an accepted opportunity, **When** I choose "Celebrate again" on its page or on the
   trophy card (User Story 2), **Then** the celebration opens again, with the recap as it is
   now.
7. **Given** an opportunity was moved to Accepted through Claude, **When** I next open the web
   app, **Then** the celebration appears once; after I dismiss it, it doesn't appear on its own
   again.
8. **Given** an accepted opportunity, **When** I choose "Celebrate again" as many times as I
   like, **Then** it plays every time, with no limit, because sometimes it's fun just to
   celebrate the new job.
9. **Given** the celebration plays, **Then** it counts the play and says which one it is
   ("Celebration #7"), and under "You got the job!" it shows a different fun line each time
   (for example "Still employed. Still awesome."), so replaying it is never quite the same;
   the count is kept on every device, and the trophy card shows it ("Celebrated 7 times").

---

### User Story 2 - The accepted job comes first (Priority: P1)

Once I've accepted, the overview shouldn't look like I'm still hunting. A trophy card at the top
says where I'm starting and when. The rest of the board steps back: it's now about wrapping the
search up, not running it. In the Archive, my accepted job sits in its own section above the
rejections and the roles that never answered.

**Why this priority**: The celebration lasts a minute; the overview is what I see every time I
open the app afterwards.

**Independent Test**: With one accepted opportunity (start date in 29 days) and three still
open, the overview shows the trophy card "Starting at Northwind Labs · Staff Platform Engineer ·
Dec 27, in 29 days" above the board, the board is marked as the search wrap-up, and the Archive
shows "Accepted" first.

**Acceptance Scenarios**:

1. **Given** an accepted opportunity, **Then** the overview shows a trophy card above the board
   with the company, the title and the start date: "Starting {date}, in {n} days" before it,
   "Started {date}" on or after it, or no date when there's none.
2. **Given** the trophy card, **Then** it links to the accepted opportunity, offers "Celebrate
   again", and shows the wrap-up checklist's progress ("3 of 7 done") linking to it.
3. **Given** an accepted opportunity and open opportunities, **Then** the board is headed as the
   search wrap-up ("Wrapping up your search"), shown in a quieter style than before, with a way to
   wrap up the open opportunities (User Story 3); every card still works as before.
4. **Given** more than one accepted opportunity, **Then** the trophy card shows the one accepted
   most recently.
5. **Given** the Archive, **Then** accepted opportunities are in their own section, headed
   "Accepted", above the other closed opportunities, each with the trophy styling; the rest of
   the Archive is as before.
6. **Given** no accepted opportunity, **Then** the overview and the Archive look exactly as they
   do today.

---

### User Story 3 - Wrap up the search (Priority: P2)

Getting the job leaves loose ends: other companies still waiting to hear from me, other offers
to turn down, people who helped me to thank, and things to do before day one. The accepted
opportunity has a checklist that walks me through them.

**Why this priority**: It makes the app useful after the win and keeps the history honest, but
the win is worth having without it.

**Independent Test**: With one accepted opportunity, two open opportunities without offers, one
open opportunity with an offer and two linked leads, the checklist offers to close all three
(two as Withdrawn, one as Declined), lists both leads to thank, and lists the three standard
start-date items; closing, thanking and ticking each one moves the progress to "7 of 7 done".

**Acceptance Scenarios**:

1. **Given** an accepted opportunity, **Then** its page has a "Wrap up your search" checklist
   with four parts: other opportunities, leads to thank, before you start, and its progress.
2. **Given** other open opportunities, **Then** the checklist lists them, none ticked (until
   2026-11-30, each was ticked by default), and says what each will become: Declined for one
   with an offer or in the Offer stage, Withdrawn for the others; **When** I tick some and
   choose "Close selected", **Then**
   each ticked one is moved to its outcome, with the change kept in its stage history like any
   other, and the list empties as they close.
3. **Given** "Close selected", **Then** I confirm first ("Close 3 opportunities?"); **Given**
   one move fails, **Then** the others still close and I'm told which failed and why.
4. **Given** networking leads, linked to an opportunity or not, **Then** the checklist lists each,
   with a "Thanked" tick; ticking or unticking it is saved on its own and shown on the lead's
   page too.
5. **Given** the "Before you start" part, **Then** it has three items to begin with: "Sign the
   offer letter", "Background check", "Give notice"; I can tick and untick each, add my own
   items, rename them and remove them.
6. **Given** the checklist, **Then** its progress counts ticked items, thanked leads, and the
   other opportunities still open ("3 of 7 done"), on the opportunity and on the trophy card.
7. **Given** a phone, **Then** the checklist fits the screen without sideways scrolling, and
   every control is at least 44 px.

---

### User Story 4 - Claude knows I got the job (Priority: P3)

When I tell Claude about the new job, or ask what's left to do, it knows which opportunity I
accepted, sees the recap and the checklist, can tick items off, and can draft thank-you notes to
the leads who helped.

**Why this priority**: Useful, but everything it does is also in the web app.

**Independent Test**: Ask Claude "What's left before I start?": it names the unticked items.
Ask it to tick "Background check": the web app shows it ticked, marked "via Claude". Ask it to
draft a thank-you to a lead: it writes one using that lead's notes and the accepted job.

**Acceptance Scenarios**:

1. **Given** an accepted opportunity, **Then** Claude can read which opportunity it is, its
   start date, the recap (FR-004) and the checklist with what's done.
2. **Given** the checklist, **Then** Claude can tick and untick a start-date item and mark a lead
   thanked or not, each marked "via Claude" in the web app.
3. **Given** a lead, **When** I ask Claude for a thank-you note, **Then** it drafts one from the
   lead's details and notes and the accepted job; the draft is in the conversation only, not
   saved or sent.
4. **Given** the tools, **Then** Claude still can't delete anything, including checklist items.

---

### Edge Cases

- **Celebrating offline**: the celebration still plays; the play is counted when it can be
  saved, and the shown number is one more than the last saved count.
- **Accepted by mistake**: moving an accepted opportunity back to an open stage, or to another
  outcome, removes its trophy card and Archive section entry; its checklist is kept and comes
  back if it's accepted again. Opportunities already closed by the wrap-up stay closed.
- **Accepted without an offer recorded**: the celebration and trophy card work without a start
  date; the recap's offer count doesn't include it unless it has one.
- **Nothing else open, no leads**: those parts of the checklist say "Nothing left open" and "No
  networking leads to thank", and the progress counts only the start-date items.
- **The very first opportunity is the accepted one**: the recap says "1 opportunity" and the
  days from its creation to the acceptance ("0 days" reads "under a day").
- **Accepted in the past (before this feature)**: it gets the trophy card, Archive section and
  checklist; the celebration doesn't play on its own for it, but "Celebrate again" works.
- **Two accepted**: each has its own checklist; the trophy card follows the most recent
  acceptance (by the date of its move to Accepted).
- **Start date changes**: the countdown on the trophy card and in the celebration follows the
  offer's current start date, counted in the device's calendar days.
- **A lead linked to several opportunities**: it's listed once.
- **Removing a start-date item**: asks to confirm; the standard three can be removed like my own.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Moving an opportunity to Accepted in the web app MUST show a full-screen
  celebration headed "You got the job!" with the company and the title.
- **FR-002**: An opportunity moved to Accepted elsewhere (through Claude) MUST show the
  celebration once, the next time the owner opens the web app; a dismissed celebration MUST NOT
  reappear on its own. The record of having seen it MUST be kept with the owner's data, so it
  holds on every device.
- **FR-003**: The celebration and the trophy card MUST show the start date from the accepted
  opportunity's offer, when there is one: "in {n} days", "tomorrow", "today" before or on it,
  "Started {date}" after it, counted in calendar days on the owner's device.
- **FR-004**: The recap MUST show, computed from the owner's data at the time it's shown:
  - days from the earliest opportunity created to the date of the move to Accepted;
  - opportunities tracked (every opportunity, open or closed);
  - applications sent (opportunities that ever reached Applied or a later open stage, or that
    were Rejected, Declined or Accepted);
  - interviews held (interviews whose time has passed);
  - offers received (opportunities with an offer recorded);
  - every networking lead, linked to an opportunity or not, by name (2026-11-30).
- **FR-005**: The celebration MUST use the site's synthwave look, with the sun rising over the
  grid and confetti, for no more than 5 seconds of movement; with the device's reduced-motion
  setting it MUST show a still version with no movement.
- **FR-006**: The celebration MUST be announced to screen readers, take keyboard focus, close
  with a button or Escape, return focus where it was, and meet WCAG 2.1 AA in light and dark.
- **FR-007**: "Celebrate again" MUST open the celebration from an accepted opportunity's page
  and from the trophy card, as many times as the owner likes.
- **FR-007a**: Each time the celebration plays, for any reason, its play count for that
  opportunity MUST go up by one and be kept with the owner's data. The celebration MUST show
  "Celebration #{n}", and the trophy card "Celebrated {n} times" ("once" for 1).
- **FR-007b**: Under "You got the job!", the celebration MUST show a fun line from a list of
  20, in a random order: each run of 20 plays (1–20, 21–40, …) shows every line once, so no line
  repeats within 20 plays, and the next run is shuffled again (never starting with the line the
  last run ended on). The same play shows the same line on every device and to Claude.
- **FR-008**: With at least one accepted opportunity, the overview MUST show a trophy card above
  the board for the most recently accepted one, with the company, title, start date (FR-003), a
  link to it, "Celebrate again" and the checklist's progress.
- **FR-009**: With an accepted opportunity, the board MUST be headed "Wrapping up your search",
  in a quieter style, with a link to the wrap-up checklist; cards MUST keep every action they
  have today.
- **FR-010**: The Archive MUST show accepted opportunities in their own "Accepted" section above
  the other closed opportunities.
- **FR-011**: With no accepted opportunity, the overview and the Archive MUST be unchanged.
- **FR-012**: An accepted opportunity's page MUST have a "Wrap up your search" checklist with:
  the other open opportunities; every networking lead, linked to an opportunity or not, each with a
  "Thanked" tick; the start-date items; and the progress (FR-016).
- **FR-013**: The owner MUST be able to close any or all other open opportunities in one step,
  after confirming: one with an offer or in the Offer stage becomes Declined, any other
  Withdrawn. Each move MUST be an ordinary stage change, kept in that opportunity's history, and
  a failure on one MUST NOT stop the others. None MUST start picked, and "Close selected" MUST
  be unavailable until one is (2026-11-30).
- **FR-014a**: Instead of "Thanked", the owner MUST be able to record "No thanks needed" for a lead
  (and undo it), saved on its own with its date and shown greyed on the checklist and on the
  lead's page. Setting either one MUST clear the other; each counts as done (2026-11-30).
- **FR-014**: A lead's "Thanked" mark MUST be saved on its own and shown on the lead's page and in
  the checklist.
- **FR-015**: Start-date items MUST begin as "Sign the offer letter", "Background check" and
  "Give notice", and the owner MUST be able to tick, untick, add (up to 20 items, each up to 100
  characters), rename and remove them (removal after confirming). Each accepted opportunity MUST
  have its own items.
- **FR-016**: The progress MUST be "{done} of {total} done", where done counts ticked start-date
  items, thanked leads, and other opportunities no longer open, closed through the wrap-up or
  otherwise; and total counts every start-date item, every lead listed, and every other
  opportunity that was open when the offer was accepted or has been opened since, leaving out
  other accepted ones.
- **FR-017**: Moving an accepted opportunity out of Accepted MUST remove it from the trophy card
  and the Archive's Accepted section, and keep its checklist for if it's accepted again.
- **FR-018**: Claude MUST be able to read the accepted opportunity, its start date, the recap and
  the checklist, tick and untick start-date items, and mark leads thanked; changes through Claude
  MUST be marked "via Claude". Claude MUST NOT be able to add, rename or remove checklist items,
  or delete anything.
- **FR-019**: Every new page and control MUST work on desktop and iPhone, in light and dark,
  without sideways scrolling on a phone, with touch targets of at least 44 px.

### Key Entities

- **Accepted opportunity**: an existing opportunity whose stage is Accepted; the date of that
  move comes from its stage history. Gains whether its celebration has been seen, and how many
  times it has played.
- **Wrap-up checklist**: belongs to one accepted opportunity; holds its start-date items, each
  with a name and whether it's done, in order.
- **Lead**: an existing networking lead; gains whether it has been thanked, or needs no thanks
  (2026-11-30).
- **Search recap**: not stored; worked out from opportunities, their stage histories,
  interviews, offers and leads whenever it's shown.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Moving an opportunity to Accepted shows the celebration every time, within a second
  of the move being saved.
- **SC-002**: The recap's numbers match a count of the same data by hand, for any data.
- **SC-003**: From the overview, the owner reaches the accepted opportunity and its checklist in
  one tap.
- **SC-004**: The owner can close 10 other open opportunities, each to the right outcome, in
  under 30 seconds.
- **SC-005**: With no accepted opportunity, the overview and the Archive are identical to before
  this feature.
- **SC-006**: Every new page and control passes the site's automated WCAG 2.1 AA checks in light
  and dark, and with reduced motion nothing on the celebration moves.

## Assumptions

- The celebration uses the site's existing synthwave look (feature 008) in light and dark; there
  is no separate theme to choose.
- "Leads that helped" means every networking lead, linked to an opportunity or not. The owner
  first chose the leads linked to any opportunity (2026-11-28), then every lead (2026-11-30).
- The recap counts the whole of the owner's data, since there are no separate searches yet;
  closing a search as a "season" is the later feature that will scope it.
- Closing others uses the existing outcomes: Declined ("they made an offer and you turned it
  down") for an opportunity with an offer or in the Offer stage, and Withdrawn ("you pulled out
  before any offer") for the rest.
- Thank-you notes are drafted by Claude in the conversation only; the app doesn't store or send
  them.
- The start-date items aren't kept as a history of their own; ticking one isn't a stage change.
- No sound plays.
- The play count belongs to the opportunity and stays if it leaves Accepted and comes back.
- The owner asked for unlimited replays, a play counter and a different line for each play
  (2026-11-28), then for the lines in a random order, with no line repeated within 20 plays
  (2026-11-28).

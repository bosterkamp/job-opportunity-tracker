# Release notes

Changes copied over from the private repo, newest first. Each update is a single commit and a
release.

## v1.3.6 (2026-12-01)

### Changed

- **Claude's tool descriptions:** `get_accepted_offer` says it lists every networking lead
  (linked to an opportunity or not) and whether each was thanked or needs no thanks;
  `update_wrap_up` marks any networking lead. Spec 003's tool contract gains `noThanksNeeded`.
- **README:** new screenshots of the wrap-up checklist and of the overview's "Game complete"
  trophy card.

## v1.3.5 (2026-12-01)

### Changed

- **Getting the job beats the game, not just a level:** each stage the search moves through is
  a level, and accepting an offer beats the whole game. The trophy card says "Game complete"
  (was "Level complete"), and three celebration lines change: "Game complete. You did it.",
  "Every level cleared. You beat the game." and "Final boss defeated. Offer accepted."

## v1.3.4 (2026-12-01)

### Changed

- **The Offers page lists open offers only:** a closed opportunity (declined, accepted,
  rejected and so on) keeps its offer and is in the Archive. With nothing open, the page says
  so and links to the Archive.
- **Thank every networking lead:** the wrap-up checklist lists all your leads, linked to an
  opportunity or not, and the recap counts them all.
- **Nothing ticked to start:** every checklist item starts unticked, including the other open
  opportunities to close; tick the ones to close, then **Close selected**.
- **A tidier wrap-up checklist:** each part is its own panel with a progress bar under the
  heading. A ticked item is greyed and loses Rename and Remove until it's unticked. A lead
  reads just its name until thanked, then "Thanked Nov 30, 2026" (and "via Claude") after it.

### Added

- **"No thanks needed":** records a decision not to thank a lead, with its date and an Undo.
  It counts as done in the wrap-up's progress, and replaces "Thanked" (and the other way
  round). The Leads page shows it too. Leads gain `noThanksNeeded`, `PATCH /leads/{id}` takes
  `noThanksNeeded: true | false`, and Claude can read it and set it through `update_wrap_up`.

## v1.3.3 (2026-11-30)

### Changed

- **Docs:** the README and the board and offer specs describe the collapsed Closed column and
  the offer's amount and overall score on board cards.
- **README:** new screenshots of the overview, before and after accepting an offer.

## v1.3.2 (2026-11-30)

### Changed

- **The offer's overall score on the board:** a card in the Offer stage shows its overall
  score, such as "Score 3.5 · Good", beside the offer's amount. It's the same weighted score,
  color and wording as the comparison. Nothing shows until the offer is scored, or once the
  opportunity moves out of Offer.
- **The Closed column starts collapsed:** on a wide screen it's a narrow strip ("Closed 2") so
  the open stages get the width, and its heading expands and collapses it. Filtered to Closed
  alone, it's open. On phones the Closed tab already keeps closed opportunities aside.

## v1.3.1 (2026-11-30)

### Changed

- **The offer's amount on the board:** a card in the Offer stage shows the offer's base salary,
  as "Offer $165k" in an outlined pill, in place of the posted salary range. The range stays
  until a base salary is entered on the offer, and comes back if the opportunity moves out of
  Offer. The salary sort and filter still use the posted range.
- **The celebration's recap** says "under a day" instead of "the same day" when the offer was
  accepted less than a day after the first opportunity was added.

## v1.3.0 (2026-11-29)

### Added

- **Accepting an offer, the win** (feature 015):
  - Moving an opportunity to Accepted plays a full-screen "You got the job!" celebration: the
    synthwave sun and grid with confetti (still, with reduced motion), the company and title,
    a countdown to the start date, and a recap of the search (how long it took, opportunities
    tracked, applications, interviews held, offers, and the networking leads who helped).
  - "Celebrate again" plays it as often as you like. Each play is counted and shows one of 20
    lines, in a random order with none repeated within 20 plays. An acceptance made through
    Claude plays once when you next open the app. Screen readers announce it.
  - The overview leads with a trophy card ("Starting Dec 28, in 29 days", how often it's been
    celebrated, and the wrap-up's progress) above a board headed "Wrapping up your search". The
    Archive lists accepted opportunities first.
  - A wrap-up checklist on the accepted opportunity: close the rest of your search in one step
    (Declined for those with an offer, Withdrawn for the others), tick off thanking the leads
    who helped (also shown on the Leads page), and the start-date items ("Sign the offer
    letter", "Background check", "Give notice" and your own).
  - Claude can read the accepted offer with the recap and the checklist, tick its items and
    mark leads thanked, and draft thank-you notes. It still can't delete anything.
- **README:** screenshots of the celebration, the trophy card and the wrap-up checklist.

### Changed

- The API Lambda's bundle-size guard is now 600 KB, up from 500 KB.

## v1.2.0 (2026-11-27)

### Added

- **How much each offer detail counts** (feature 014):
  - Each detail, and each custom field, has an importance: 0 Ignore, 1 Normal (the default),
    2 Important or 3 Critical. A Critical detail counts three times a Normal one, and an Ignored
    one doesn't count.
  - Each offer's overall score is now the weighted average of its scores. With everything at
    Normal it's exactly the plain average, so nothing changes until you set a weight.
  - One set of weights applies to every offer, so the comparison stays fair.
  - The comparison shows a detail's importance beside its name, for example
    "Base salary · Critical".
  - Claude can set the weights, and its overall scores match the web app's.
- **Settings page**, after Archive in the navigation (including the phone's bottom bar). It
  holds the weights, each saved as soon as you change it, and the custom offer fields.
- **README:** a screenshot of Settings, and the comparison's screenshot with weights set.

### Changed

- Custom offer fields are added, renamed, reordered and removed on Settings, no longer on the
  Offers page or the comparison. Both link to Settings.

## v1.1.0 (2026-11-25)

### Added

- **Offers, compared side by side** (feature 013):
  - Each opportunity has an **Offer** section for the offer it received, apart from the
    posting's salary range. It holds the base salary, bonus %, sign-on bonus, equity, 401k,
    insurance, location, work arrangement, title, role, PTO, leadership, culture, start date and
    respond-by date.
  - Every saved change is kept in the offer's history, for example "Base salary: 160,000 →
    170,000".
  - **Custom fields** are added once and every offer gets them, such as the commute or tuition
    support. They can be renamed, reordered and removed. A removed field keeps its name in the
    history.
  - The new **Offers** page lists every offer. Tick up to three, there or on the board's Offer
    column, and choose **Compare**.
  - The comparison shows each detail of each offer side by side. Score each detail from 1
    (worst) to 5 (best), or 0 when it isn't offered. Each score tints its cell from red to green,
    meeting WCAG AA contrast in light and dark mode, and each offer gets an overall score.
  - Cards and the Offers page show "Respond by", in the warning colour within 3 days.
  - Claude can list, record, change and score offers, and add or rename custom fields. Deleting
    stays in the web app.
- **Interview details** (feature 012):
  - Each interview has its own page with its kind, format, whether it was a panel, how it went,
    next steps, a note, and the interviewers (name, title, email, phone, LinkedIn).
  - Interviews can be added ahead of time. Cards show "Next interview: …" when one is coming up.
  - Claude can add and change them.
- **README:** a diagram of what's stored, and screenshots of the offer pages.

### Changed

- The card's badge says "2 completed interviews", so upcoming ones aren't counted.

### Fixed

- **Bottom navigation on phones:** the comparison's first column, and on the board each card's
  "Move to…" button, were drawn over the navigation bar, so a tap on "Overview" could land on
  the page. The bar now stays on top. A new end-to-end test checks each of its links on the
  iPhone.
- **Renaming a custom field** to the name of a field listed after it is now refused on the form,
  instead of failing when saved.

## v1.0.1 (2026-11-06)

### Fixed

- **"Move to…" dialog on the board:** while the dialog was open, the "Move to…" buttons on
  other cards showed on top of it. The dialog and its dimmed backdrop now cover the whole
  board, on desktop and on phones. A new end-to-end test checks that nothing on another card
  shows through.

### Added

- These release notes, also published on the Releases page.
- README badges: CI and secret-scan status, code coverage, mutation score, latest release,
  license, and the main technologies.

## v1.0.0 (2026-11-04)

- First public release.

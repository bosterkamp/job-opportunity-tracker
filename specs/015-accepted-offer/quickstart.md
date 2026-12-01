# Quickstart: Accepted Offer, the Win

How to check that feature 015 works. The rules and contracts are in
[data-model.md](./data-model.md) and [contracts/changes.md](./contracts/changes.md).

## Automated

```sh
npm run lint && npm run typecheck && npm run build
npm test                      # unit and integration, with coverage
npm run test:e2e              # Playwright, desktop and iPhone (local stack)
npm run test:mutation         # Stryker, incremental
```

The new end-to-end tests are tagged `@accepted`.

## By hand (local `npm run dev`, then deployed)

1. **The win.**
   - Give an open opportunity an offer with a start date about a month away, then move it to
     Accepted.
   - The celebration fills the screen: "You got the job!", the company and title, "You start
     {date}, in {n} days", and the recap.
   - The sun rises and confetti falls for a few seconds, then it settles.
   - It says "Celebration #1" and one of the fun lines.
   - Close it with Escape: you're on the opportunity's page. Choose "Celebrate again" a few
     times: each play has the next number and a different line, in no set order, and the trophy
     card counts them ("Celebrated 4 times"). On your phone, the next play has the next number
     and its own line too.
2. **Reduced motion.** Turn on the device's reduce-motion setting and choose "Celebrate again":
   the same scene and words, with nothing moving.
3. **The overview and Archive.**
   - The overview has the trophy card ("Starting at …, {date}, in {n} days") above a board
     headed "Wrapping up your search".
   - The Archive lists the accepted opportunity under "Accepted", above the rest.
4. **Wrap up.**
   - On the accepted opportunity, "Wrap up your search" lists the other open opportunities:
     those with an offer say Declined, the others Withdrawn.
   - None start ticked. Tick all but one, choose "Close selected" and confirm: those close, each
     with a stage change in its history.
   - Tick "Thanked" for a lead: the lead's page shows it.
   - Tick "Sign the offer letter", add "Return the laptop", rename it, remove it.
   - The progress counts up, on the opportunity and on the trophy card.
5. **Through Claude.**
   - Move another opportunity to Accepted through Claude, then open the web app: the
     celebration plays once, and not again after a reload.
   - Ask "What's left before I start?", then to tick "Background check": the web app shows it
     ticked, via Claude.
   - Ask for a thank-you note to a lead: Claude drafts one; nothing is saved.
6. **Accepted by mistake.** Move the accepted opportunity back to Offer: the trophy card and the
   Archive's Accepted section are gone. Accept it again: the checklist is as you left it.
7. **iPhone.** The celebration, the trophy card and the checklist fit without sideways
   scrolling, in light and dark, and each control is easy to tap.

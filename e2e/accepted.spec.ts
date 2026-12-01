import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { addOffer, API_URL, createLead, expect, moveTo, seedInStage, test } from './fixtures';

// Accepting an offer, the win (feature 015): the celebration, counted, with a new line each
// play; the trophy card and the Archive; and the wrap-up checklist.

// A YYYY-MM-DD date `days` from today in the browser's time zone, the app's "today".
function browserDate(page: Page, days: number): Promise<string> {
  return page.evaluate((offset) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }, days);
}

async function expectNoViolations(page: Page) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      results.violations.map((v) => ({
        colorScheme,
        rule: v.id,
        nodes: v.nodes.map((n) => n.target.join(' ')),
      })),
    ).toEqual([]);
  }
}

async function expectNoPageScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

const celebration = (page: Page) => page.getByRole('dialog', { name: 'You got the job!' });
// The fun line: the paragraph straight after the heading.
const lineOf = (page: Page) =>
  celebration(page).getByRole('heading').locator('xpath=following-sibling::p[1]').innerText();

test.describe('accepting an offer', { tag: '@accepted' }, () => {
  test(
    'the win plays after the move, then again as often as you like, counted with a new line',
    { tag: '@responsive' },
    async ({ page, request }) => {
      const { id } = await seedInStage(
        request,
        { company: 'Northwind Labs', title: 'Staff Platform Engineer' },
        'OFFER',
      );
      await addOffer(request, id, { startDate: await browserDate(page, 29) });
      await page.goto(`/opportunities/${id}`);

      await moveTo(page, 'Accepted');

      const dialog = celebration(page);
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText('Celebration #1');
      await expect(dialog).toContainText('Staff Platform Engineer at Northwind Labs');
      await expect(dialog).toContainText(', in 29 days');
      await expect(dialog.getByText('Opportunities tracked')).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
      await expectNoPageScroll(page);
      await expectNoViolations(page);
      const lines = [await lineOf(page)];

      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(
        page.getByRole('heading', { level: 2, name: 'Staff Platform Engineer' }),
      ).toBeVisible();

      for (const n of [2, 3]) {
        await page.getByRole('button', { name: 'Celebrate again' }).click();
        await expect(dialog).toContainText(`Celebration #${n}`);
        lines.push(await lineOf(page));
        await dialog.getByRole('button', { name: 'Close' }).click();
        await expect(dialog).toBeHidden();
      }
      expect(new Set(lines).size).toBe(3);

      // Counted on the server: a reload doesn't play it on its own, and the next play is #4.
      await page.reload();
      await expect(
        page.getByRole('heading', { level: 2, name: 'Staff Platform Engineer' }),
      ).toBeVisible();
      await expect(dialog).toBeHidden();
      await page.getByRole('button', { name: 'Celebrate again' }).click();
      await expect(dialog).toContainText('Celebration #4');
    },
  );

  test('an acceptance made elsewhere plays once, when the overview loads', async ({
    page,
    request,
  }) => {
    // Accepted straight through the API, as Claude would.
    await seedInStage(request, { company: 'Northwind Labs', title: 'Staff Engineer' }, 'ACCEPTED');
    await page.goto('/');

    await expect(celebration(page)).toBeVisible();
    await celebration(page).getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Staff Engineer' })).toBeVisible();

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
    await expect(celebration(page)).toBeHidden();
  });

  test(
    'the job leads the overview and the Archive, until it leaves Accepted',
    { tag: '@responsive' },
    async ({ page, request }) => {
      const { id } = await seedInStage(
        request,
        { company: 'Northwind Labs', title: 'Staff Engineer' },
        'OFFER',
      );
      await addOffer(request, id, { startDate: await browserDate(page, 29) });
      await seedInStage(request, { company: 'Still Open', title: 'Engineer' }, 'APPLIED');
      await seedInStage(request, { company: 'Turned Down', title: 'Engineer' }, 'REJECTED');
      await page.goto(`/opportunities/${id}`);
      await moveTo(page, 'Accepted');
      await celebration(page).getByRole('button', { name: 'Close' }).click();

      await page.goto('/');
      const trophy = page.getByRole('region', { name: 'You got the job!' });
      await expect(trophy).toContainText('Staff Engineer at Northwind Labs');
      await expect(trophy).toContainText(', in 29 days');
      await expect(trophy).toContainText('Celebrated once');
      await expect(trophy.getByRole('link', { name: /^Wrap-up: 0 of \d+ done$/ })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Wrapping up your search' })).toBeVisible();
      await expectNoPageScroll(page);
      await expectNoViolations(page);

      await page.getByRole('link', { name: 'Archive' }).click();
      const acceptedSection = page.getByRole('region', { name: 'Accepted' });
      await expect(acceptedSection.getByRole('article')).toHaveCount(1);
      await expect(acceptedSection).toContainText('Northwind Labs');
      await expect(
        page.getByRole('region', { name: 'Other closed opportunities' }).getByRole('article'),
      ).toHaveCount(1);
      await expectNoPageScroll(page);
      await expectNoViolations(page);

      // Accepted by mistake: moving it back takes the job out of first place.
      await page.goto(`/opportunities/${id}`);
      await moveTo(page, 'Offer');
      await expect(page.getByRole('dialog')).toBeHidden();
      await page.goto('/');
      // The board has loaded (its search box shows), and no longer leads with the job.
      await expect(page.getByRole('searchbox')).toBeVisible();
      await expect(trophy).toBeHidden();
      await expect(page.getByRole('heading', { name: 'Wrapping up your search' })).toBeHidden();
      await page.goto('/archive');
      await expect(page.getByRole('list', { name: 'Closed opportunities' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Accepted' })).toBeHidden();
    },
  );

  test(
    'the search is wrapped up: others closed, leads thanked, items ticked',
    { tag: '@responsive' },
    async ({ page, request }) => {
      const dana = await createLead(request, { name: 'Dana Reyes' });
      const avery = await createLead(request, { name: 'Avery Kim' });
      const { id } = await seedInStage(
        request,
        { company: 'Northwind Labs', title: 'Staff Engineer' },
        'OFFER',
      );
      await request.patch(`${API_URL}/opportunities/${id}`, { data: { leadId: dana.id } });
      await seedInStage(request, { company: 'Applied Co', title: 'Engineer' }, 'APPLIED');
      const offerCo = await seedInStage(
        request,
        { company: 'Offer Co', title: 'Engineer' },
        'INTERVIEWING',
      );
      await addOffer(request, offerCo.id, { baseSalary: 180000 });
      const other = await seedInStage(
        request,
        { company: 'Considering Co', title: 'Engineer' },
        'CONSIDERING',
      );
      await request.patch(`${API_URL}/opportunities/${other.id}`, { data: { leadId: avery.id } });

      await page.goto(`/opportunities/${id}`);
      await moveTo(page, 'Accepted');
      await celebration(page).getByRole('button', { name: 'Close' }).click();

      const wrapUp = page.getByRole('region', { name: 'Wrap up your search' });
      await expect(wrapUp.getByText('0 of 8 done')).toBeVisible();
      const others = wrapUp.getByRole('group', { name: 'Close the rest of your search' });
      await expect(others.getByRole('checkbox')).toHaveCount(3);
      await expect(others).toContainText('Offer Co, Engineer · becomes Declined');
      await expectNoPageScroll(page);
      await expectNoViolations(page);

      // None start ticked; tick all three.
      await expect(others.getByRole('button', { name: 'Close selected' })).toBeDisabled();
      for (const box of await others.getByRole('checkbox').all()) {
        await box.check();
      }
      await others.getByRole('button', { name: 'Close selected' }).click();
      await page
        .getByRole('alertdialog', { name: 'Close 3 opportunities?' })
        .getByRole('button', { name: 'Close 3 opportunities' })
        .click();
      await expect(others.getByRole('checkbox')).toHaveCount(0);
      await expect(others.getByRole('link')).toHaveCount(3);

      const leads = wrapUp.getByRole('group', { name: 'Thank the people who helped' });
      await leads.getByRole('checkbox', { name: 'Thanked Dana Reyes' }).check();
      // A decision not to thank one counts as done too.
      await leads.getByRole('button', { name: 'No thanks needed for Avery Kim' }).click();
      await expect(leads.getByText(/^No thanks needed \w{3} \d+, \d{4}$/)).toBeVisible();
      const items = wrapUp.getByRole('group', { name: 'Before you start' });
      for (const item of ['Sign the offer letter', 'Background check', 'Give notice']) {
        await items.getByRole('checkbox', { name: item }).check();
      }
      await expect(wrapUp.getByText('8 of 8 done')).toBeVisible();

      // Each closed one has its stage change in its history; the lead's page shows the thanks.
      await others.getByRole('link', { name: 'Offer Co' }).click();
      await expect(page.getByRole('region', { name: 'History' })).toContainText('Declined · ');
      await expect(page.getByRole('region', { name: 'History' })).toContainText(
        'Closed after accepting the offer from Northwind Labs',
      );
      await page.goto('/leads');
      await expect(page.getByRole('checkbox', { name: 'Thanked Dana Reyes' })).toBeChecked();
      await expect(page.getByRole('article', { name: 'Avery Kim' })).toContainText(
        'No thanks needed',
      );
      await page.goto('/');
      await expect(
        page.getByRole('region', { name: 'You got the job!' }).getByText('Wrap-up: 8 of 8 done'),
      ).toBeVisible();
    },
  );

  test('with reduced motion, the same scene and words, and nothing moves', async ({
    page,
    request,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { id } = await seedInStage(
      request,
      { company: 'Northwind Labs', title: 'Staff Engineer' },
      'ACCEPTED',
    );
    // Accepted through the API, so it hasn't been celebrated: its page plays it on its own.
    await page.goto(`/opportunities/${id}`);

    await expect(celebration(page)).toContainText('Staff Engineer at Northwind Labs');
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});

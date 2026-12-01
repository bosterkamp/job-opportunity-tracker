// @module-tag accepted
import { calendarDaysBetween, celebrationLine, localDate, type Opportunity } from '@jot/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startSentence } from '../src/features/accepted/Celebration';
import { formatCalendarDate } from '../src/format';
import { anOpportunity, jsonResponse, mockApi, renderApp } from './harness';
import { setWideScreen } from './media';

// Feature 015, US1: the win moment.

afterEach(() => {
  vi.restoreAllMocks();
});

// A calendar date `days` from the device's today.
function inDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDate(date);
}

const START = inDays(29);
const OFFER = {
  startDate: START,
  createdAt: '2026-11-20T12:00:00.000Z',
  updatedAt: '2026-11-20T12:00:00.000Z',
};
const offered = anOpportunity({ id: 'm1', stage: 'OFFER', changeCount: 4, offer: OFFER });
const won = (overrides: Partial<Opportunity> = {}) =>
  anOpportunity({
    id: 'm1',
    stage: 'ACCEPTED',
    status: 'CLOSED',
    changeCount: 5,
    offer: OFFER,
    celebrationPending: true,
    lastStageChangeAt: '2026-11-28T15:00:00.000Z',
    ...overrides,
  });

const RECAP = {
  accepted: [
    {
      id: 'other',
      company: 'Other Co',
      title: 'Engineer',
      acceptedAt: '2027-03-01T15:00:00.000Z',
    },
    {
      id: 'm1',
      company: 'Acme',
      title: 'Senior Engineer',
      // A day before the opportunity's last change, so the recap is seen to use this one.
      acceptedAt: '2026-11-27T15:00:00.000Z',
      startDate: START,
    },
  ],
  recap: {
    firstCreatedAt: '2026-09-02T14:10:00.000Z',
    opportunities: 42,
    applications: 31,
    interviewsHeld: 17,
    offers: 3,
    leads: [
      { id: 'l1', name: 'Avery Kim', thanked: false, noThanksNeeded: false },
      { id: 'l2', name: 'Dana Reyes', thanked: true, noThanksNeeded: false },
    ],
  },
};

// The celebrations route answers with the count it saved, starting from `from`.
function celebrations(from = 0) {
  let count = from;
  const posted: string[] = [];
  return {
    posted,
    reply: (id = 'm1') => {
      posted.push(id);
      count += 1;
      return jsonResponse(200, {
        ...won({ id }),
        celebrationPending: undefined,
        celebrationCount: count,
      });
    },
  };
}

async function moveTo(stage: string) {
  await userEvent.click(screen.getByRole('button', { name: 'Move to…' }));
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('radio', { name: stage }));
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Move' }));
}

const celebration = () => screen.findByRole('dialog', { name: 'You got the job!' });

describe('the celebration', () => {
  it('plays after a move to Accepted, with the job, the start date and the recap', async () => {
    const plays = celebrations();
    mockApi({
      'GET /opportunities/m1': () => jsonResponse(200, offered),
      'POST /opportunities/m1/stage-changes': () => jsonResponse(201, won()),
      'POST /opportunities/m1/celebrations': () => plays.reply(),
      'GET /accepted': () => jsonResponse(200, RECAP),
    });
    renderApp('/opportunities/m1');
    await screen.findByRole('heading', { level: 2, name: 'Senior Engineer' });

    await moveTo('Accepted');

    const dialog = await celebration();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText('Celebration #1')).toBeInTheDocument();
    expect(within(dialog).getByText(celebrationLine('m1', 1))).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Senior Engineer at Acme');
    expect(
      within(dialog).getByText(`You start ${formatCalendarDate(START)}, in 29 days`).tagName,
    ).toBe('P');
    expect(screen.getByTestId('celebration-scene').querySelectorAll('span')).toHaveLength(40);
    const days = calendarDaysBetween(
      localDate(new Date('2026-09-02T14:10:00.000Z')),
      localDate(new Date('2026-11-27T15:00:00.000Z')),
    );
    const rows = await within(dialog).findAllByRole('definition');
    expect(rows.map((row) => [row.previousElementSibling?.textContent, row.textContent])).toEqual([
      ['Your search took', `${days} days`],
      ['Opportunities tracked', '42'],
      ['Applications', '31'],
      ['Interviews held', '17'],
      ['Offers', '3'],
      ['Networking leads who helped', 'Avery Kim, Dana Reyes'],
    ]);
    expect(plays.posted).toEqual(['m1']);
  });

  it('doesn’t play for a move to any other stage', async () => {
    const plays = celebrations();
    mockApi({
      'GET /opportunities/m1': () => jsonResponse(200, offered),
      'POST /opportunities/m1/stage-changes': () =>
        jsonResponse(201, { ...offered, stage: 'DECLINED', status: 'CLOSED', changeCount: 5 }),
      'POST /opportunities/m1/celebrations': () => plays.reply(),
    });
    renderApp('/opportunities/m1');
    await screen.findByRole('heading', { level: 2, name: 'Senior Engineer' });

    await moveTo('Declined');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(plays.posted).toEqual([]);
  });

  it('numbers the play from the saved count, then from what the server counted', async () => {
    const plays = celebrations(6);
    mockApi({
      'GET /opportunities/m1': () => jsonResponse(200, offered),
      'POST /opportunities/m1/stage-changes': () => jsonResponse(201, won({ celebrationCount: 4 })),
      'POST /opportunities/m1/celebrations': () => plays.reply(),
      'GET /accepted': () => jsonResponse(200, RECAP),
    });
    renderApp('/opportunities/m1');
    await screen.findByRole('heading', { level: 2, name: 'Senior Engineer' });

    await moveTo('Accepted');

    const dialog = await celebration();
    expect(await within(dialog).findByText('Celebration #7')).toBeInTheDocument();
    expect(within(dialog).getByText(celebrationLine('m1', 7))).toBeInTheDocument();
  });

  it('plays as often as the owner likes, each play counted with its own line', async () => {
    const plays = celebrations();
    let saved = 0;
    mockApi({
      'GET /opportunities/m1': () =>
        jsonResponse(200, won({ celebrationPending: undefined, celebrationCount: saved })),
      'POST /opportunities/m1/celebrations': () => {
        saved += 1;
        return plays.reply();
      },
      'GET /accepted': () => jsonResponse(200, RECAP),
    });
    renderApp('/opportunities/m1');
    await screen.findByRole('heading', { level: 2, name: 'Senior Engineer' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const lines = [];
    for (const n of [1, 2, 3]) {
      await userEvent.click(screen.getByRole('button', { name: 'Celebrate again' }));
      const dialog = await celebration();
      expect(await within(dialog).findByText(`Celebration #${n}`)).toBeInTheDocument();
      lines.push(celebrationLine('m1', n));
      expect(within(dialog).getByText(celebrationLine('m1', n))).toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      // The page has reloaded the saved count before the next play.
      await waitFor(() => expect(saved).toBe(n));
    }
    expect(new Set(lines).size).toBe(3);
    expect(plays.posted).toEqual(['m1', 'm1', 'm1']);
  });

  it('offers no "Celebrate again" before an opportunity is accepted', async () => {
    const fetch = mockApi({ 'GET /opportunities/m1': () => jsonResponse(200, offered) });
    renderApp('/opportunities/m1');
    await screen.findByRole('heading', { level: 2, name: 'Senior Engineer' });
    expect(screen.queryByRole('button', { name: 'Celebrate again' })).not.toBeInTheDocument();
    expect(screen.getByTestId('celebration-news')).toHaveTextContent('');
    // The layout only watches the closed list; this page doesn't load it.
    expect(
      fetch.mock.calls.some(([input]) => String(input as string).includes('status=CLOSED')),
    ).toBe(false);
  });

  it('plays once on load for an acceptance made elsewhere, the most recent, then opens it', async () => {
    const plays = celebrations();
    const older = won({
      id: 'old',
      company: 'Older Co',
      lastStageChangeAt: '2026-11-01T00:00:00.000Z',
    });
    const newer = won({ id: 'm1' });
    const done = won({ id: 'done', celebrationPending: undefined, celebrationCount: 2 });
    mockApi({
      'GET /opportunities?status=OPEN': () => jsonResponse(200, { items: [] }),
      'GET /opportunities?status=CLOSED': () => jsonResponse(200, { items: [older, done, newer] }),
      'POST /opportunities/m1/celebrations': () => plays.reply('m1'),
      'GET /accepted': () => jsonResponse(200, RECAP),
      'GET /opportunities/m1': () => jsonResponse(200, { ...newer, celebrationPending: undefined }),
    });
    const { queryClient } = renderApp('/');

    const dialog = await celebration();
    expect(dialog).toHaveTextContent('Senior Engineer at Acme');
    expect(plays.posted).toEqual(['m1']);
    // A list reloaded before the play was saved doesn't play it again.
    await act(() => queryClient.invalidateQueries({ queryKey: ['opportunities'] }));
    await userEvent.keyboard('{Escape}');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Senior Engineer' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'You got the job!' })).not.toBeInTheDocument();
    expect(plays.posted).toEqual(['m1']);
  });

  it('is announced, takes focus, and gives it back when closed', async () => {
    const plays = celebrations();
    mockApi({
      'GET /opportunities/m1': () =>
        jsonResponse(200, won({ celebrationPending: undefined, celebrationCount: 1 })),
      'POST /opportunities/m1/celebrations': () => plays.reply(),
      'GET /accepted': () => jsonResponse(200, RECAP),
    });
    renderApp('/opportunities/m1');
    const again = await screen.findByRole('button', { name: 'Celebrate again' });

    await userEvent.click(again);

    const dialog = await celebration();
    expect(screen.getByTestId('celebration-news')).toHaveTextContent(
      'You got the job! Senior Engineer at Acme.',
    );
    const close = within(dialog).getByRole('button', { name: 'Close' });
    expect(close).toHaveFocus();
    await userEvent.tab();
    expect(close).toHaveFocus();
    expect(screen.getByTestId('celebration-scene')).toHaveAttribute('aria-hidden', 'true');

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('celebration-news')).toHaveTextContent('');
    expect(screen.getByTestId('celebration-news')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('button', { name: 'Celebrate again' })).toHaveFocus();
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(plays.posted).toEqual(['m1']);
  });

  it('still plays when the play can’t be saved, and saves it when back online', async () => {
    let online = false;
    const plays = celebrations(2);
    mockApi({
      'GET /opportunities/m1': () =>
        jsonResponse(200, won({ celebrationPending: undefined, celebrationCount: 2 })),
      'POST /opportunities/m1/celebrations': () =>
        online ? plays.reply() : Promise.reject(new TypeError('Failed to fetch')),
      'GET /accepted': () => jsonResponse(200, RECAP),
    });
    renderApp('/opportunities/m1');

    await userEvent.click(await screen.findByRole('button', { name: 'Celebrate again' }));

    const dialog = await celebration();
    expect(within(dialog).getByText('Celebration #3')).toBeInTheDocument();
    expect(plays.posted).toEqual([]);
    online = true;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(plays.posted).toEqual(['m1']));
  });

  it('leaves out the recap when it can’t be loaded', async () => {
    mockApi({
      'GET /opportunities/m1': () => jsonResponse(200, offered),
      'POST /opportunities/m1/stage-changes': () => jsonResponse(201, won()),
      'POST /opportunities/m1/celebrations': () => celebrations().reply(),
      'GET /accepted': () => jsonResponse(400, { code: 'VALIDATION_ERROR', message: 'Nope' }),
    });
    renderApp('/opportunities/m1');
    await screen.findByRole('heading', { level: 2, name: 'Senior Engineer' });

    await moveTo('Accepted');

    const dialog = await celebration();
    await waitFor(() => expect(within(dialog).queryByText(/Adding up/)).not.toBeInTheDocument());
    expect(within(dialog).queryByRole('definition')).not.toBeInTheDocument();
  });

  it('says "under a day" for a search that ended the day it began, and no leads when none', async () => {
    mockApi({
      'GET /opportunities/m1': () => jsonResponse(200, offered),
      'POST /opportunities/m1/stage-changes': () => jsonResponse(201, won({ offer: undefined })),
      'POST /opportunities/m1/celebrations': () => celebrations().reply(),
      'GET /accepted': () =>
        jsonResponse(200, {
          accepted: [],
          recap: {
            ...RECAP.recap,
            firstCreatedAt: '2026-11-28T15:00:00.000Z',
            leads: [],
          },
        }),
    });
    renderApp('/opportunities/m1');
    await screen.findByRole('heading', { level: 2, name: 'Senior Engineer' });

    await moveTo('Accepted');

    const dialog = await celebration();
    expect(await within(dialog).findByText('under a day')).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent('Networking leads who helped');
    expect(dialog).not.toHaveTextContent('You start');
  });
});

describe('the start date sentence', () => {
  it('counts down to the start, then says it started', () => {
    const today = '2026-11-28';
    const date = (ymd: string) => formatCalendarDate(ymd);
    expect(startSentence('2026-12-27', today)).toBe(`You start ${date('2026-12-27')}, in 29 days`);
    expect(startSentence('2026-11-29', today)).toBe(`You start ${date('2026-11-29')}, tomorrow`);
    expect(startSentence('2026-11-28', today)).toBe(`You start ${date('2026-11-28')}, today`);
    expect(startSentence('2026-11-01', today)).toBe(`You started ${date('2026-11-01')}`);
    expect(startSentence(undefined, today)).toBeUndefined();
  });
});

describe('a move to Accepted from the board', () => {
  it('plays once, even if the list reloads before the play is saved', async () => {
    setWideScreen(true);
    const plays = celebrations();
    const open = anOpportunity({ id: 'm1', stage: 'OFFER', changeCount: 4 });
    let accepted = false;
    mockApi({
      'GET /opportunities?status=OPEN': () => jsonResponse(200, { items: accepted ? [] : [open] }),
      // Still waiting to be celebrated: the play hasn't been saved yet.
      'GET /opportunities?status=CLOSED': () =>
        jsonResponse(200, { items: accepted ? [won()] : [] }),
      'POST /opportunities/m1/stage-changes': () => {
        accepted = true;
        return jsonResponse(201, won());
      },
      'POST /opportunities/m1/celebrations': () => plays.reply(),
      'GET /accepted': () => jsonResponse(200, RECAP),
      'GET /opportunities/m1': () => jsonResponse(200, won()),
      'GET /leads': () => jsonResponse(200, { items: [] }),
    });
    renderApp('/');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Move Acme to another stage' }),
    );
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('radio', { name: 'Accepted' }),
    );
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Move' }));

    const dialog = await celebration();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Senior Engineer' }),
    ).toBeInTheDocument();
    await screen.findByRole('region', { name: 'Wrap up your search' });
    expect(screen.queryByRole('dialog', { name: 'You got the job!' })).not.toBeInTheDocument();
    expect(plays.posted).toEqual(['m1']);
  });
});

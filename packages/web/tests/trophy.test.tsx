// @module-tag accepted
import { localDate, type Opportunity } from '@jot/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { ApiClientProvider } from '../src/api/ApiClientProvider';
import { AuthProvider } from '../src/auth/AuthProvider';
import { ConfigContext } from '../src/config';
import { latestAccepted, startingText, TrophyCard } from '../src/features/accepted/TrophyCard';
import { formatCalendarDate } from '../src/format';
import { anOpportunity, API, jsonResponse, mockApi, renderApp } from './harness';
import { setWideScreen } from './media';

// Feature 015, US2: the accepted job comes first, on the overview and in the Archive.

afterEach(() => {
  vi.restoreAllMocks();
});

function inDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDate(date);
}

const AT = '2026-11-28T15:00:00.000Z';
const START = inDays(29);
const offer = (startDate?: string) => ({
  ...(startDate && { startDate }),
  createdAt: '2026-11-20T12:00:00.000Z',
  updatedAt: '2026-11-20T12:00:00.000Z',
});
const won = (overrides: Partial<Opportunity> = {}) =>
  anOpportunity({
    id: 'won',
    company: 'Northwind Labs',
    title: 'Staff Platform Engineer',
    stage: 'ACCEPTED',
    status: 'CLOSED',
    lastStageChangeAt: AT,
    offer: offer(START),
    ...overrides,
  });
const openOne = (id: string, company: string, overrides: Partial<Opportunity> = {}) =>
  anOpportunity({ id, company, stage: 'APPLIED', ...overrides });
const rejected = anOpportunity({
  id: 'rej',
  company: 'Gone Co',
  stage: 'REJECTED',
  status: 'CLOSED',
  lastStageChangeAt: '2026-11-01T00:00:00.000Z',
});

function accepted(list: { id: string; acceptedAt: string }[], leads = [] as unknown[]) {
  return {
    accepted: list.map((a) => ({ company: 'x', title: 'y', ...a })),
    recap: { opportunities: 5, applications: 4, interviewsHeld: 3, offers: 2, leads },
  };
}

function mockLists(
  open: Opportunity[],
  closed: Opportunity[],
  acceptedBody: unknown = accepted([{ id: 'won', acceptedAt: AT }]),
  extra = {},
) {
  return mockApi({
    'GET /opportunities?status=OPEN': () => jsonResponse(200, { items: open }),
    'GET /opportunities?status=CLOSED': () => jsonResponse(200, { items: closed }),
    'GET /accepted': () => jsonResponse(200, acceptedBody),
    ...extra,
  });
}

const trophy = () => screen.findByRole('region', { name: 'You got the job!' });

describe('the trophy card', () => {
  it('leads the overview with the job, its start, the plays and the wrap-up', async () => {
    mockLists(
      [openOne('a', 'Open One'), openOne('b', 'Open Two', { stage: 'OFFER' })],
      [
        won({
          celebrationCount: 7,
          wrapUp: { items: [{ id: 'x', name: 'X', done: true }], version: 1 },
        }),
        rejected,
      ],
      accepted(
        [{ id: 'won', acceptedAt: AT }],
        [
          { id: 'l1', name: 'Dana', thanked: true, noThanksNeeded: false },
          { id: 'l2', name: 'Avery', thanked: false, noThanksNeeded: false },
        ],
      ),
    );
    renderApp('/');

    const card = await trophy();
    // The whole game, not one level (owner, 2026-12-01).
    expect(within(card).getByText('Game complete').tagName).toBe('P');
    expect(card).not.toHaveTextContent(/level complete/i);
    expect(
      within(card).getByRole('link', { name: 'Staff Platform Engineer at Northwind Labs' }),
    ).toHaveAttribute('href', '/opportunities/won');
    expect(
      within(card).getByText(`Starting ${formatCalendarDate(START)}, in 29 days`).tagName,
    ).toBe('P');
    expect(card).toHaveTextContent('Celebrated 7 times');
    // One item (ticked), two leads (one thanked), two others (open): 2 of 5.
    const progress = await within(card).findByRole('link', { name: 'Wrap-up: 2 of 5 done' });
    expect(progress).toHaveAttribute('href', '/opportunities/won#wrap-up');
    expect(within(card).getByRole('button', { name: 'Celebrate again' })).toBeInTheDocument();
    // It comes before the board.
    const heading = screen.getByRole('heading', { name: 'Wrapping up your search' });
    expect(card.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says "once", and nothing before the first play', async () => {
    mockLists([], [won({ celebrationCount: 1 })]);
    const { unmount } = renderApp('/');
    expect(await trophy()).toHaveTextContent('Celebrated once');
    unmount();
    vi.restoreAllMocks();

    mockLists([], [won()]);
    renderApp('/');
    expect(await trophy()).not.toHaveTextContent('Celebrated');
  });

  it('shows the most recently accepted of two', async () => {
    const older = won({
      id: 'older',
      company: 'Older Co',
      lastStageChangeAt: '2026-12-01T00:00:00.000Z',
    });
    mockLists(
      [],
      [older, won()],
      accepted([
        { id: 'won', acceptedAt: AT },
        { id: 'older', acceptedAt: '2026-10-01T00:00:00.000Z' },
      ]),
    );
    renderApp('/');

    // The acceptance dates decide, not the latest change.
    await waitFor(async () => expect(await trophy()).toHaveTextContent('Northwind Labs'));
  });

  it('plays the celebration again from the card', async () => {
    mockLists([], [won({ celebrationCount: 2 })], undefined, {
      'POST /opportunities/won/celebrations': () => jsonResponse(200, won({ celebrationCount: 3 })),
    });
    renderApp('/');

    await userEvent.click(within(await trophy()).getByRole('button', { name: 'Celebrate again' }));

    const dialog = await screen.findByRole('dialog', { name: 'You got the job!' });
    expect(await within(dialog).findByText('Celebration #3')).toBeInTheDocument();
  });

  it('leaves the overview exactly as it was when nothing is accepted', async () => {
    setWideScreen(true);
    const fetch = mockLists([openOne('a', 'Open One')], [rejected]);
    renderApp('/');

    await screen.findByRole('article', { name: 'Open One' });
    expect(screen.queryByRole('region', { name: 'You got the job!' })).not.toBeInTheDocument();
    expect(screen.queryByText('Wrapping up your search')).not.toBeInTheDocument();
    const asked = fetch.mock.calls.map(([input]) =>
      typeof input === 'string' ? new URL(input).pathname : '',
    );
    expect(asked).not.toContain('/accepted');
  });

  it('keeps every card and its actions on the wrap-up board', async () => {
    setWideScreen(true);
    mockLists([openOne('a', 'Open One')], [won()]);
    renderApp('/');

    const board = await screen.findByRole('region', { name: 'Wrapping up your search' });
    const card = await within(board).findByRole('article', { name: 'Open One' });
    expect(
      within(card).getByRole('button', { name: 'Move Open One to another stage' }),
    ).toBeInTheDocument();
  });
});

describe('the start, as the card says it', () => {
  it('counts down, then says it started', () => {
    const today = '2026-11-28';
    const date = formatCalendarDate;
    expect(startingText('2026-12-27', today)).toBe(`Starting ${date('2026-12-27')}, in 29 days`);
    expect(startingText('2026-11-29', today)).toBe(`Starting ${date('2026-11-29')}, tomorrow`);
    expect(startingText('2026-11-28', today)).toBe(`Starting ${date('2026-11-28')}, today`);
    expect(startingText('2026-11-27', today)).toBe(`Started ${date('2026-11-27')}`);
    expect(startingText(undefined, today)).toBeUndefined();
  });

  it('picks the latest acceptance, or the latest change while the dates load', () => {
    const a = won({ id: 'a', lastStageChangeAt: '2026-11-01T00:00:00.000Z' });
    const b = won({ id: 'b', lastStageChangeAt: '2026-11-02T00:00:00.000Z' });
    expect(latestAccepted([a, b, rejected], undefined)?.id).toBe('b');
    expect(latestAccepted([a, b], [{ id: 'gone' }, { id: 'a' }, { id: 'b' }])?.id).toBe('a');
    expect(latestAccepted([rejected], [])).toBeUndefined();
  });
});

describe('the Archive', () => {
  const declined = anOpportunity({
    id: 'dec',
    company: 'Declined Co',
    stage: 'DECLINED',
    status: 'CLOSED',
  });

  it('puts accepted opportunities in their own section, first', async () => {
    mockLists([], [rejected, won(), declined]);
    renderApp('/archive');

    const first = await screen.findByRole('region', { name: 'Accepted' });
    const rest = screen.getByRole('region', { name: 'Other closed opportunities' });
    expect(first.compareDocumentPosition(rest) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      within(first)
        .getAllByRole('article')
        .map((card) => card.querySelector('h3')?.textContent),
    ).toEqual(['Northwind Labs']);
    expect(within(rest).getAllByRole('article')).toHaveLength(2);
  });

  it('searches within each section, and leaves out one with no match', async () => {
    mockLists([], [rejected, won(), declined]);
    renderApp('/archive?q=declined');

    await screen.findByRole('region', { name: 'Other closed opportunities' });
    expect(screen.queryByRole('region', { name: 'Accepted' })).not.toBeInTheDocument();
  });

  it('is one list, as before, when nothing is accepted', async () => {
    mockLists([], [rejected, declined]);
    renderApp('/archive');

    expect(await screen.findByRole('list', { name: 'Closed opportunities' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Accepted' })).not.toBeInTheDocument();
  });
});

describe('the trophy card on its own', () => {
  it('shows nothing without an accepted opportunity', () => {
    mockApi({ 'GET /accepted': () => jsonResponse(200, accepted([])) });
    const { container } = render(
      <ConfigContext.Provider value={{ appEnv: 'local', apiUrl: API }}>
        <AuthProvider>
          <ApiClientProvider>
            <QueryClientProvider client={new QueryClient()}>
              <MemoryRouter>
                <TrophyCard open={[]} closed={[rejected]} />
              </MemoryRouter>
            </QueryClientProvider>
          </ApiClientProvider>
        </AuthProvider>
      </ConfigContext.Provider>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('the trophy card’s progress', () => {
  it('counts the others from this job’s own acceptance', async () => {
    const closedBetween = anOpportunity({
      id: 'between',
      company: 'Between Co',
      stage: 'WITHDRAWN',
      status: 'CLOSED',
      lastStageChangeAt: '2026-11-29T00:00:00.000Z',
    });
    // The newest acceptance listed is one the board doesn't have; its date must not be used.
    mockLists(
      [],
      [won(), closedBetween],
      accepted([
        { id: 'gone', acceptedAt: '2026-12-01T00:00:00.000Z' },
        { id: 'won', acceptedAt: AT },
      ]),
    );
    renderApp('/');

    expect(
      await within(await trophy()).findByRole('link', { name: 'Wrap-up: 1 of 4 done' }),
    ).toBeInTheDocument();
  });
});

// @module-tag accepted
import type { Opportunity, OpportunityWithHistory } from '@jot/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { anOpportunity, jsonResponse, mockApi, renderApp } from './harness';
import { formatDate } from '../src/format';
import { fill } from './user';

// Feature 015, US3: wrapping up the search on the accepted opportunity.

afterEach(() => {
  vi.restoreAllMocks();
});

const AT = '2026-11-28T15:00:00.000Z';
const OFFER = { createdAt: '2026-11-20T12:00:00.000Z', updatedAt: '2026-11-20T12:00:00.000Z' };

function won(overrides: Partial<OpportunityWithHistory> = {}): OpportunityWithHistory {
  const base = anOpportunity({
    id: 'won',
    company: 'Northwind Labs',
    title: 'Staff Engineer',
    stage: 'ACCEPTED',
    status: 'CLOSED',
    changeCount: 2,
    lastStageChangeAt: AT,
  });
  return {
    ...base,
    history: [
      ...base.history,
      {
        seq: 2,
        fromStage: 'CONSIDERING',
        toStage: 'ACCEPTED',
        changedAt: AT,
        note: null,
        recordedAt: AT,
      },
    ],
    ...overrides,
  };
}

const applied = anOpportunity({ id: 'a', company: 'Applied Co', stage: 'APPLIED', changeCount: 2 });
const withOffer = anOpportunity({
  id: 'b',
  company: 'Offer Co',
  stage: 'INTERVIEWING',
  changeCount: 3,
  offer: OFFER,
});
const inOffer = anOpportunity({ id: 'c', company: 'Stage Co', stage: 'OFFER', changeCount: 4 });
const closedAfter = anOpportunity({
  id: 'd',
  company: 'Closed After',
  stage: 'WITHDRAWN',
  status: 'CLOSED',
  lastStageChangeAt: '2026-11-29T10:00:00.000Z',
});
const closedBefore = anOpportunity({
  id: 'e',
  company: 'Closed Before',
  stage: 'REJECTED',
  status: 'CLOSED',
  lastStageChangeAt: '2026-11-01T10:00:00.000Z',
});

const lead = (id: string, name: string, linked: boolean, thanked?: object) => ({
  id,
  name,
  createdAt: AT,
  updatedAt: AT,
  ...(thanked && { thanked }),
  opportunities: linked
    ? [
        {
          id: 'won',
          company: 'Northwind Labs',
          title: 'Staff Engineer',
          stage: 'ACCEPTED',
          status: 'CLOSED',
        },
      ]
    : [],
  notes: [],
});

interface Setup {
  opportunity?: OpportunityWithHistory;
  open?: Opportunity[];
  closed?: Opportunity[];
  leads?: unknown[];
  routes?: Parameters<typeof mockApi>[0];
}

async function openPage({
  opportunity = won(),
  open = [applied, withOffer, inOffer],
  closed = [opportunity, closedAfter, closedBefore],
  leads = [
    lead('l1', 'Dana Reyes', true),
    lead('l2', 'Avery Kim', true, { at: AT }),
    lead('l3', 'Never Linked', false),
  ],
  routes = {},
}: Setup = {}) {
  const fetch = mockApi({
    'GET /opportunities/won': () => jsonResponse(200, opportunity),
    'GET /opportunities?status=OPEN': () => jsonResponse(200, { items: open }),
    'GET /opportunities?status=CLOSED': () => jsonResponse(200, { items: closed }),
    'GET /leads': () => jsonResponse(200, { items: leads }),
    ...routes,
  });
  const { queryClient } = renderApp('/opportunities/won');
  const section = await screen.findByRole('region', { name: 'Wrap up your search' });
  return { fetch, section, queryClient };
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// How many times the app asked for a path.
const asked = (fetch: ReturnType<typeof mockApi>, path: string) =>
  fetch.mock.calls.filter(([input]) => typeof input === 'string' && input.endsWith(path)).length;

const part = (section: HTMLElement, name: string) => within(section).getByRole('group', { name });

describe('wrapping up', () => {
  it('is only on an accepted opportunity', async () => {
    mockApi({
      'GET /opportunities/won': () => jsonResponse(200, won({ stage: 'OFFER', status: 'OPEN' })),
    });
    renderApp('/opportunities/won');
    await screen.findByRole('heading', { level: 2, name: 'Staff Engineer' });
    expect(screen.queryByRole('region', { name: 'Wrap up your search' })).not.toBeInTheDocument();
  });

  it('lists the rest of the search with what each becomes, ticked, and the ones closed since', async () => {
    const { section } = await openPage();
    const others = await waitFor(() => {
      const group = part(section, 'Close the rest of your search');
      expect(within(group).getAllByRole('checkbox')).toHaveLength(3);
      return group;
    });
    const boxes = within(others).getAllByRole('checkbox');
    expect(boxes.map((box) => (box as HTMLInputElement).checked)).toEqual([true, true, true]);
    expect(boxes.map((box) => box.closest('label')?.textContent)).toEqual([
      'Applied Co, Senior Engineer · becomes Withdrawn',
      'Offer Co, Senior Engineer · becomes Declined',
      'Stage Co, Senior Engineer · becomes Declined',
    ]);
    expect(within(others).getByRole('link', { name: 'Closed After' })).toBeInTheDocument();
    expect(others).toHaveTextContent('Closed After · Withdrawn');
    expect(others).not.toHaveTextContent('Closed Before');
    // 0 items ticked, 1 of 2 leads thanked, 1 of 4 others closed.
    expect(within(section).getByText('2 of 9 done')).toBeInTheDocument();
  });

  it('closes the ones picked, after asking, each by a stage change, and names any that failed', async () => {
    const posted: { id: string; body: unknown }[] = [];
    const move =
      (id: string, ok = true) =>
      ({ body }: { body: unknown }) => {
        posted.push({ id, body });
        return ok
          ? jsonResponse(201, { ...applied, id, stage: 'WITHDRAWN', status: 'CLOSED' })
          : jsonResponse(409, {
              code: 'CONFLICT',
              message: 'This opportunity changed since you loaded it. Reload and try again.',
            });
      };
    const { section } = await openPage({
      routes: {
        'POST /opportunities/a/stage-changes': move('a'),
        'POST /opportunities/c/stage-changes': move('c', false),
      },
    });
    const others = await waitFor(() => part(section, 'Close the rest of your search'));
    const offerCo = await within(others).findByRole('checkbox', { name: /Offer Co/ });
    await userEvent.click(offerCo);
    expect(offerCo).not.toBeChecked();

    await userEvent.click(within(others).getByRole('button', { name: 'Close selected' }));

    const confirm = screen.getByRole('alertdialog', { name: 'Close 2 opportunities?' });
    expect(
      within(confirm)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Applied Co becomes Withdrawn', 'Stage Co becomes Declined']);
    expect(posted).toEqual([]);
    await userEvent.click(within(confirm).getByRole('button', { name: 'Close 2 opportunities' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(posted).toEqual([
      {
        id: 'a',
        body: {
          toStage: 'WITHDRAWN',
          note: 'Closed after accepting the offer from Northwind Labs',
          expectedChangeCount: 2,
        },
      },
      {
        id: 'c',
        body: {
          toStage: 'DECLINED',
          note: 'Closed after accepting the offer from Northwind Labs',
          expectedChangeCount: 4,
        },
      },
    ]);
    expect(within(others).getByRole('alert')).toHaveTextContent(
      "Couldn't close Stage Co: This opportunity changed since you loaded it. Reload and try again.",
    );
  });

  it('can be cancelled before anything closes', async () => {
    const { section } = await openPage();
    const others = await waitFor(() => part(section, 'Close the rest of your search'));
    await userEvent.click(await within(others).findByRole('button', { name: 'Close selected' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(within(others).getByRole('button', { name: 'Close selected' })).toHaveFocus();
  });

  it('says "Nothing left open" with nothing to close, and no button', async () => {
    const { section } = await openPage({ open: [], closed: [won(), closedBefore] });
    const others = part(section, 'Close the rest of your search');
    expect(await within(others).findByText('Nothing left open')).toBeInTheDocument();
    expect(within(others).queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('thanking the people who helped', () => {
  it('lists each lead who helped once, and saves a tick on its own', async () => {
    const patched: unknown[] = [];
    let danaThanked: object | undefined;
    const leads = () => [
      lead('l1', 'Dana Reyes', true, danaThanked),
      lead('l2', 'Avery Kim', true, { at: AT }),
      lead('l3', 'Never Linked', false),
    ];
    const { section } = await openPage({
      leads: leads(),
      routes: {
        'GET /leads': () => jsonResponse(200, { items: leads() }),
        'PATCH /leads/l1': ({ body }) => {
          patched.push(body);
          danaThanked = { at: AT };
          return jsonResponse(200, { ...lead('l1', 'Dana Reyes', true), thanked: danaThanked });
        },
      },
    });
    const group = part(section, 'Thank the people who helped');
    const dana = await within(group).findByRole('checkbox', { name: 'Thanked Dana Reyes' });
    expect(dana).not.toBeChecked();
    expect(dana.closest('label')).toHaveTextContent('Dana Reyes · Thanked');
    expect(within(group).getByRole('checkbox', { name: 'Thanked Avery Kim' })).toBeChecked();
    expect(within(group).queryByRole('checkbox', { name: /Never Linked/ })).not.toBeInTheDocument();

    await userEvent.click(dana);

    expect(dana).toBeChecked();
    expect(patched).toEqual([{ thanked: true }]);
    await waitFor(() => expect(within(section).getByText('3 of 9 done')).toBeInTheDocument());
  });

  it('says so when no lead helped', async () => {
    const { section } = await openPage({ leads: [lead('l3', 'Never Linked', false)] });
    expect(
      await within(part(section, 'Thank the people who helped')).findByText(
        'No networking leads to thank',
      ),
    ).toBeInTheDocument();
  });
});

describe('before you start', () => {
  const items = (section: HTMLElement) => part(section, 'Before you start');

  it('starts with the three standard items, and saves each tick from the last version saved', async () => {
    const saves: { items: { id: string; done: boolean }[]; expectedVersion: number }[] = [];
    const { section } = await openPage({
      routes: {
        'PATCH /opportunities/won/wrap-up': ({ body }) => {
          const save = body as (typeof saves)[number];
          saves.push(save);
          return jsonResponse(
            200,
            won({ wrapUp: { items: save.items as never, version: save.expectedVersion + 1 } }),
          );
        },
      },
    });
    const list = items(section);
    const boxes = within(list).getAllByRole('checkbox');
    expect(boxes.map((box) => box.closest('label')?.textContent)).toEqual([
      'Sign the offer letter',
      'Background check',
      'Give notice',
    ]);

    await userEvent.click(within(list).getByRole('checkbox', { name: 'Sign the offer letter' }));
    await userEvent.click(within(list).getByRole('checkbox', { name: 'Give notice' }));

    await waitFor(() => expect(saves).toHaveLength(2));
    expect(saves.map((s) => [s.expectedVersion, s.items.map((i) => i.done)])).toEqual([
      [0, [true, false, false]],
      [1, [true, false, true]],
    ]);
    expect(within(list).getByRole('checkbox', { name: 'Give notice' })).toBeChecked();
  });

  it('adds, renames and removes (after asking) the owner’s own items', async () => {
    let saved = won().wrapUp;
    const { section } = await openPage({
      routes: {
        'PATCH /opportunities/won/wrap-up': ({ body }) => {
          const save = body as { items: never[]; expectedVersion: number };
          saved = { items: save.items, version: save.expectedVersion + 1 };
          return jsonResponse(200, won({ wrapUp: saved }));
        },
      },
    });
    const list = items(section);

    await fill(within(list).getByLabelText('Add an item'), '  Return the laptop ');
    await userEvent.click(within(list).getByRole('button', { name: 'Add' }));
    const added = await within(list).findByRole('checkbox', { name: 'Return the laptop' });
    expect(added).not.toBeChecked();
    expect(within(list).getByLabelText('Add an item')).toHaveValue('');
    await waitFor(() => expect(saved?.items).toHaveLength(4));
    expect(saved?.items[3]).toMatchObject({ name: 'Return the laptop', done: false });
    expect((saved?.items[3] as unknown as { id: string }).id).toMatch(/^[A-Za-z0-9_-]{1,100}$/);

    await userEvent.click(within(list).getByRole('button', { name: 'Rename Return the laptop' }));
    const rename = within(list).getByLabelText('New name for Return the laptop');
    await userEvent.clear(rename);
    await fill(rename, 'Return the old laptop');
    await userEvent.click(within(list).getByRole('button', { name: 'Save' }));
    expect(
      await within(list).findByRole('checkbox', { name: 'Return the old laptop' }),
    ).toBeInTheDocument();

    await userEvent.click(
      within(list).getByRole('button', { name: 'Remove Return the old laptop' }),
    );
    const ask = within(list).getByRole('group', { name: 'Remove Return the old laptop?' });
    await userEvent.click(within(ask).getByRole('button', { name: 'Keep' }));
    expect(
      within(list).getByRole('checkbox', { name: 'Return the old laptop' }),
    ).toBeInTheDocument();
    await userEvent.click(
      within(list).getByRole('button', { name: 'Remove Return the old laptop' }),
    );
    await userEvent.click(
      within(within(list).getByRole('group', { name: 'Remove Return the old laptop?' })).getByRole(
        'button',
        {
          name: 'Remove',
        },
      ),
    );

    await waitFor(() => expect(saved?.items).toHaveLength(3));
    expect(
      within(list).queryByRole('checkbox', { name: 'Return the old laptop' }),
    ).not.toBeInTheDocument();
  });

  it('holds at most 20 items', async () => {
    const twenty = Array.from({ length: 20 }, (_, i) => ({
      id: `i${i}`,
      name: `Item ${i}`,
      done: false,
    }));
    const { section } = await openPage({
      opportunity: won({ wrapUp: { items: twenty, version: 3 } }),
    });
    const list = items(section);
    expect(within(list).getByLabelText('Add an item')).toBeDisabled();
    expect(list).toHaveTextContent('You can have at most 20 items');
    expect(within(list).getByLabelText('Add an item')).toHaveAttribute('maxLength', '100');
  });

  it('says why and reloads when the checklist changed elsewhere', async () => {
    let gets = 0;
    const { section, fetch } = await openPage({
      routes: {
        'GET /opportunities/won': () => {
          gets += 1;
          return jsonResponse(200, won());
        },
        'PATCH /opportunities/won/wrap-up': () =>
          jsonResponse(409, {
            code: 'CONFLICT',
            message: 'The checklist changed since you loaded it. Reload and try again.',
          }),
      },
    });
    const list = items(section);
    const before = gets;
    const leadGets = asked(fetch, '/leads');

    await userEvent.click(within(list).getByRole('checkbox', { name: 'Background check' }));

    expect(await within(list).findByRole('alert')).toHaveTextContent(
      'The checklist changed since you loaded it. Reload and try again.',
    );
    expect(within(list).getByRole('checkbox', { name: 'Background check' })).not.toBeChecked();
    await waitFor(() => expect(gets).toBeGreaterThan(before));
    // Only the opportunity reloads.
    expect(asked(fetch, '/leads')).toBe(leadGets);
  });

  it('says which items Claude ticked', async () => {
    const { section } = await openPage({
      opportunity: won({
        wrapUp: {
          items: [{ id: 'notice', name: 'Give notice', done: true, doneVia: 'CLAUDE' }],
          version: 1,
        },
      }),
    });
    const row = within(items(section)).getByRole('checkbox', { name: 'Give notice' }).closest('li');
    expect(row).toHaveTextContent('via Claude');
  });
});

describe('the Leads page', () => {
  it('shows "Thanked" on each lead and lets it be changed', async () => {
    const patched: unknown[] = [];
    mockApi({
      'GET /leads': () =>
        jsonResponse(200, {
          items: [
            lead('l2', 'Avery Kim', false, { at: AT }),
            lead('l1', 'Dana Reyes', true, { at: AT, via: 'CLAUDE' }),
            lead('l3', 'Never Linked', false),
          ],
        }),
      'PATCH /leads/l1': ({ body }) => {
        patched.push(body);
        return jsonResponse(200, lead('l1', 'Dana Reyes', true));
      },
    });
    renderApp('/leads');

    const dana = await screen.findByRole('checkbox', { name: 'Thanked Dana Reyes' });
    expect(dana).toBeChecked();
    expect(dana.closest('label')).toHaveTextContent(/^Thanked$/);
    expect(screen.getByRole('article', { name: 'Dana Reyes' })).toHaveTextContent(
      `Thanked · ${formatDate(AT)} · via Claude`,
    );
    const avery = screen.getByRole('article', { name: 'Avery Kim' });
    expect(avery).toHaveTextContent(`Thanked · ${formatDate(AT)}`);
    expect(avery).not.toHaveTextContent('via Claude');
    expect(screen.getByRole('checkbox', { name: 'Thanked Never Linked' })).not.toBeChecked();

    await userEvent.click(dana);

    expect(patched).toEqual([{ thanked: false }]);
  });
});

describe('the checklist, more', () => {
  it('scrolls into view when opened from the trophy card', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    mockApi({
      'GET /opportunities/won': () => jsonResponse(200, won()),
      'GET /opportunities?status=OPEN': () => jsonResponse(200, { items: [] }),
      'GET /opportunities?status=CLOSED': () => jsonResponse(200, { items: [won()] }),
      'GET /leads': () => jsonResponse(200, { items: [] }),
    });
    renderApp('/opportunities/won#wrap-up');
    await screen.findByRole('region', { name: 'Wrap up your search' });
    await waitFor(() => expect(scroll).toHaveBeenCalled());
  });

  it('ticks an opportunity back after unticking it', async () => {
    const { section } = await openPage();
    const others = part(section, 'Close the rest of your search');
    const box = await within(others).findByRole('checkbox', { name: /Applied Co/ });
    await userEvent.click(box);
    await userEvent.click(box);
    expect(box).toBeChecked();
    await userEvent.click(within(others).getByRole('button', { name: 'Close selected' }));
    expect(screen.getByRole('alertdialog', { name: 'Close 3 opportunities?' })).toBeInTheDocument();
  });

  it('keeps the name when a rename is cancelled', async () => {
    const { section } = await openPage();
    const list = part(section, 'Before you start');
    await userEvent.click(within(list).getByRole('button', { name: 'Rename Give notice' }));
    await fill(within(list).getByLabelText('New name for Give notice'), ' later');
    await userEvent.click(within(list).getByRole('button', { name: 'Cancel' }));
    expect(within(list).getByRole('checkbox', { name: 'Give notice' })).toBeInTheDocument();
    await userEvent.click(within(list).getByRole('button', { name: 'Rename Give notice' }));
    expect(within(list).getByLabelText('New name for Give notice')).toHaveValue('Give notice');
  });

  it('saves the next tick from the version reloaded after a conflict', async () => {
    const saves: { expectedVersion: number }[] = [];
    let current = won();
    const { section } = await openPage({
      routes: {
        'GET /opportunities/won': () => jsonResponse(200, current),
        'PATCH /opportunities/won/wrap-up': ({ body }) => {
          const save = body as { items: never[]; expectedVersion: number };
          saves.push(save);
          if (saves.length === 1) {
            // Changed on another device meanwhile.
            current = won({
              wrapUp: {
                items: [{ id: 'notice', name: 'Give notice', done: true }] as never,
                version: 4,
              },
            });
            return jsonResponse(409, {
              code: 'CONFLICT',
              message: 'The checklist changed since you loaded it. Reload and try again.',
            });
          }
          return jsonResponse(200, won({ wrapUp: { items: save.items, version: 5 } }));
        },
      },
    });
    const list = part(section, 'Before you start');
    await userEvent.click(within(list).getByRole('checkbox', { name: 'Background check' }));
    const notice = await within(list).findByRole('checkbox', { name: 'Give notice' });
    await waitFor(() => expect(within(list).getAllByRole('checkbox')).toHaveLength(1));

    await userEvent.click(notice);

    await waitFor(() => expect(saves).toHaveLength(2));
    expect(saves[1]).toMatchObject({ expectedVersion: 4, items: [{ id: 'notice', done: false }] });
  });
});

describe('thanking, when the save fails', () => {
  it('puts the tick back and says why', async () => {
    const { section } = await openPage({
      routes: {
        'PATCH /leads/l1': () =>
          jsonResponse(404, { code: 'NOT_FOUND', message: 'Lead not found' }),
      },
    });
    const group = part(section, 'Thank the people who helped');
    const dana = await within(group).findByRole('checkbox', { name: 'Thanked Dana Reyes' });

    await userEvent.click(dana);

    expect(await within(group).findByRole('alert')).toHaveTextContent('Lead not found');
    expect(dana).not.toBeChecked();
  });
});

describe('closing the others, in detail', () => {
  it('links each one closed since, and disables Close with nothing picked', async () => {
    const { section } = await openPage();
    const others = part(section, 'Close the rest of your search');
    expect(await within(others).findByRole('link', { name: 'Closed After' })).toHaveAttribute(
      'href',
      '/opportunities/d',
    );
    for (const box of within(others).getAllByRole('checkbox')) {
      await userEvent.click(box);
    }
    expect(within(others).getByRole('button', { name: 'Close selected' })).toBeDisabled();
  });

  it('asks about one in the singular, says "Closing…" while it works, and shows no error after', async () => {
    const reply = deferred<Response>();
    const { section } = await openPage({
      open: [applied],
      routes: { 'POST /opportunities/a/stage-changes': () => reply.promise },
    });
    const others = part(section, 'Close the rest of your search');
    await userEvent.click(await within(others).findByRole('button', { name: 'Close selected' }));
    const confirm = screen.getByRole('alertdialog', { name: 'Close 1 opportunity?' });
    // Focus stays in the dialog.
    const close = within(confirm).getByRole('button', { name: 'Close 1 opportunity' });
    expect(close).toHaveFocus();
    await userEvent.tab();
    expect(within(confirm).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await userEvent.tab();
    expect(close).toHaveFocus();

    await userEvent.click(close);

    expect(within(confirm).getByRole('button', { name: 'Closing…' })).toBeDisabled();
    // Escape doesn't abandon it halfway.
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    reply.resolve(jsonResponse(201, { ...applied, stage: 'WITHDRAWN', status: 'CLOSED' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(within(others).queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('the start-date items, in detail', () => {
  it('shows no list with no items, and keeps Add off until there is a name', async () => {
    const { section } = await openPage({ opportunity: won({ wrapUp: { items: [], version: 2 } }) });
    const list = part(section, 'Before you start');
    expect(within(list).queryByRole('list')).not.toBeInTheDocument();
    const add = within(list).getByRole('button', { name: 'Add' });
    expect(add).toBeDisabled();
    await fill(within(list).getByLabelText('Add an item'), '   ');
    expect(add).toBeDisabled();
    await fill(within(list).getByLabelText('Add an item'), 'x');
    expect(add).toBeEnabled();
  });

  it('shows an added item before it is saved, then keeps the saved version', async () => {
    const reply = deferred<Response>();
    const { section, queryClient } = await openPage({
      routes: { 'PATCH /opportunities/won/wrap-up': () => reply.promise },
    });
    const list = part(section, 'Before you start');
    await fill(within(list).getByLabelText('Add an item'), 'Laptop');
    await userEvent.click(within(list).getByRole('button', { name: 'Add' }));

    expect(await within(list).findByRole('checkbox', { name: 'Laptop' })).toBeInTheDocument();
    const saved = [
      { id: 'offer-letter', name: 'Sign the offer letter', done: false },
      { id: 'background-check', name: 'Background check', done: false },
      { id: 'notice', name: 'Give notice', done: false },
      { id: 'x9', name: 'Laptop', done: false },
    ];
    reply.resolve(jsonResponse(200, won({ wrapUp: { items: saved, version: 1 } })));
    await waitFor(() =>
      expect(
        queryClient.getQueryData<OpportunityWithHistory>(['opportunity', 'won'])?.wrapUp,
      ).toEqual({ items: saved, version: 1 }),
    );
  });

  it('renames with the name trimmed, and keeps Save off for a blank name', async () => {
    const saves: { items: { name: string }[] }[] = [];
    const { section } = await openPage({
      routes: {
        'PATCH /opportunities/won/wrap-up': ({ body }) => {
          const save = body as { items: never[]; expectedVersion: number };
          saves.push(save);
          return jsonResponse(200, won({ wrapUp: { items: save.items, version: 1 } }));
        },
      },
    });
    const list = part(section, 'Before you start');
    await userEvent.click(within(list).getByRole('button', { name: 'Rename Give notice' }));
    const input = within(list).getByLabelText('New name for Give notice');
    await userEvent.clear(input);
    await fill(input, '   ');
    expect(within(list).getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.clear(input);
    await fill(input, '  Hand in notice  ');
    await userEvent.click(within(list).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]?.items[2]?.name).toBe('Hand in notice');
  });

  it('says "via Claude" only beside items Claude ticked', async () => {
    const { section } = await openPage();
    expect(part(section, 'Before you start')).not.toHaveTextContent('via Claude');
  });

  it('puts a failed tick back without reloading, then saves the next from what was saved', async () => {
    const saves: { items: { id: string; done: boolean }[]; expectedVersion: number }[] = [];
    const { section, fetch } = await openPage({
      routes: {
        'PATCH /opportunities/won/wrap-up': ({ body }) => {
          const save = body as (typeof saves)[number];
          saves.push(save);
          return saves.length === 1
            ? jsonResponse(400, { code: 'VALIDATION_ERROR', message: 'Name the item' })
            : jsonResponse(200, won({ wrapUp: { items: save.items as never, version: 1 } }));
        },
      },
    });
    const list = part(section, 'Before you start');
    const gets = asked(fetch, '/opportunities/won');
    const leadGets = asked(fetch, '/leads');

    await userEvent.click(within(list).getByRole('checkbox', { name: 'Background check' }));

    expect(await within(list).findByRole('alert')).toHaveTextContent('Name the item');
    expect(within(list).getByRole('checkbox', { name: 'Background check' })).not.toBeChecked();
    expect(asked(fetch, '/opportunities/won')).toBe(gets);
    expect(asked(fetch, '/leads')).toBe(leadGets);

    await userEvent.click(within(list).getByRole('checkbox', { name: 'Give notice' }));

    await waitFor(() => expect(saves).toHaveLength(2));
    expect(saves[1]?.items.map((i) => i.done)).toEqual([false, false, true]);
    await waitFor(() => expect(within(list).queryByRole('alert')).not.toBeInTheDocument());
  });
});

describe('ticks before the save is done', () => {
  it('show a start-date item ticked at once', async () => {
    const reply = deferred<Response>();
    const { section } = await openPage({
      routes: { 'PATCH /opportunities/won/wrap-up': () => reply.promise },
    });
    const list = part(section, 'Before you start');
    const box = within(list).getByRole('checkbox', { name: 'Give notice' });

    await userEvent.click(box);

    expect(box).toBeChecked();
    reply.resolve(jsonResponse(400, { code: 'VALIDATION_ERROR', message: 'Name the item' }));
    await waitFor(() => expect(box).not.toBeChecked());
  });

  it('show a lead thanked at once', async () => {
    const reply = deferred<Response>();
    const { section } = await openPage({
      routes: { 'PATCH /leads/l1': () => reply.promise },
    });
    const group = part(section, 'Thank the people who helped');
    const dana = await within(group).findByRole('checkbox', { name: 'Thanked Dana Reyes' });

    await userEvent.click(dana);

    expect(dana).toBeChecked();
    reply.resolve(jsonResponse(404, { code: 'NOT_FOUND', message: 'Lead not found' }));
    await waitFor(() => expect(dana).not.toBeChecked());
  });
});

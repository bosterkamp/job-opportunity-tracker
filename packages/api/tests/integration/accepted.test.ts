// @module-tag accepted
import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { afterAll, beforeEach, describe, expect, inject, it, vi } from 'vitest';
import { createHandler } from '../../src/handler.js';
import { deleteAllItems } from '../../src/local/reset.js';
import { createOpportunityRepo } from '../../src/repo/opportunityRepo.js';
import { createRecapRepo } from '../../src/repo/recapRepo.js';
import type { ApiEvent } from '../../src/router.js';
import { apiEvent } from '../unit/event.js';
import { documentClient, testConfig } from './dynamo.js';

// Feature 015: accepting an offer. The recap reads the whole table, so these tests have a
// table of their own, emptied at the start of each test.

const config = { ...testConfig(), tableName: inject('acceptedTableName') };
const docs = documentClient();
const run = `WIN${Date.now()}`;
let clock = new Date('2026-11-28T15:00:00.000Z');
let n = 0;
const newId = () => `${run}-${String(n++).padStart(4, '0')}`;
// Built inside each test (not at module load) so Stryker links the route code to these tests.
const handle = (event: ApiEvent, via?: 'CLAUDE', pageSize?: number) =>
  createHandler(config, {
    now: () => clock,
    newId,
    via,
    ...(pageSize && { recapRepo: createRecapRepo(docs, config.tableName, { pageSize }) }),
  })(event);

type Body = Record<string, unknown> & {
  id: string;
  stage: string;
  changeCount: number;
  celebrationPending?: boolean;
  celebrationCount?: number;
  wrapUp?: { items: Record<string, unknown>[]; version: number };
  code?: string;
  message?: string;
};
const parse = (result: { body?: string }) => JSON.parse(result.body ?? 'null') as Body;

async function fresh() {
  await deleteAllItems(docs, config.tableName);
  clock = new Date('2026-11-28T15:00:00.000Z');
}

async function opportunity(fields: Record<string, unknown> = {}, at = '2026-10-01T12:00:00.000Z') {
  clock = new Date(at);
  return parse(
    await handle(
      apiEvent('POST', '/opportunities', {
        body: { company: 'Northwind Labs', title: 'Staff Engineer', ...fields },
      }),
    ),
  );
}

async function move(o: { id: string; changeCount: number }, toStage: string, via?: 'CLAUDE') {
  const result = await handle(
    apiEvent('POST', `/opportunities/${o.id}/stage-changes`, {
      body: { toStage, expectedChangeCount: o.changeCount },
    }),
    via,
  );
  expect(result.statusCode).toBe(201);
  return parse(result);
}

const celebrate = (id: string) => handle(apiEvent('POST', `/opportunities/${id}/celebrations`));
const saveWrapUp = (id: string, body: unknown, via?: 'CLAUDE') =>
  handle(apiEvent('PATCH', `/opportunities/${id}/wrap-up`, { body }), via);
const accepted = async (pageSize?: number) =>
  parse(await handle(apiEvent('GET', '/accepted'), undefined, pageSize)) as unknown as {
    accepted: Record<string, unknown>[];
    recap: Record<string, unknown>;
  };

async function stored(id: string) {
  const result = await docs.send(
    new QueryCommand({
      TableName: config.tableName,
      KeyConditionExpression: 'PK = :pk AND SK = :sk',
      ExpressionAttributeValues: { ':pk': `OPP#${id}`, ':sk': 'OPP' },
    }),
  );
  return (result.Items ?? [])[0] as Record<string, unknown>;
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterAll(() => {
  docs.destroy();
});

describe('a move to Accepted', () => {
  it('waits to be celebrated, from the web app and through Claude', async () => {
    await fresh();
    const web = await move(await opportunity(), 'ACCEPTED');
    expect(web.celebrationPending).toBe(true);
    const viaClaude = await move(await opportunity(), 'ACCEPTED', 'CLAUDE');
    expect(viaClaude.celebrationPending).toBe(true);
    expect((await stored(viaClaude.id)).celebrationPending).toBe(true);
  });

  it('stops waiting when it moves away, to an open stage or another outcome', async () => {
    await fresh();
    const back = await move(await move(await opportunity(), 'ACCEPTED'), 'OFFER');
    expect(back.celebrationPending).toBeUndefined();
    expect(await stored(back.id)).not.toHaveProperty('celebrationPending');
    const declined = await move(await move(await opportunity(), 'ACCEPTED'), 'DECLINED');
    expect(declined).not.toHaveProperty('celebrationPending');
  });

  it('leaves other moves alone', async () => {
    await fresh();
    const o = await move(await move(await opportunity(), 'APPLIED'), 'REJECTED');
    expect(await stored(o.id)).not.toHaveProperty('celebrationPending');
  });
});

describe('POST /opportunities/{id}/celebrations', () => {
  it('counts every play and clears the pending flag, changing nothing else', async () => {
    await fresh();
    const o = await move(await opportunity(), 'ACCEPTED');
    const before = await stored(o.id);
    const counts = [];
    for (let i = 0; i < 3; i++) {
      const result = await celebrate(o.id);
      expect(result.statusCode).toBe(200);
      counts.push(parse(result).celebrationCount);
    }
    expect(counts).toEqual([1, 2, 3]);
    const after = await stored(o.id);
    expect(after).not.toHaveProperty('celebrationPending');
    const { celebrationPending: _flag, ...rest } = before;
    expect(after).toEqual({ ...rest, celebrationCount: 3 });
    expect(parse(await celebrate(o.id))).toMatchObject({ id: o.id, stage: 'ACCEPTED' });
  });

  it('counts two plays at once as two', async () => {
    await fresh();
    const o = await move(await opportunity(), 'ACCEPTED');
    await Promise.all([celebrate(o.id), celebrate(o.id)]);
    expect((await stored(o.id)).celebrationCount).toBe(2);
  });

  it('keeps the count when the opportunity leaves Accepted and comes back', async () => {
    await fresh();
    const o = await move(await opportunity(), 'ACCEPTED');
    await celebrate(o.id);
    await celebrate(o.id);
    const back = await move(await move(o, 'OFFER'), 'ACCEPTED');
    expect(back).toMatchObject({ celebrationCount: 2, celebrationPending: true });
    expect(parse(await celebrate(back.id)).celebrationCount).toBe(3);
  });

  it('is only for an accepted opportunity that exists', async () => {
    await fresh();
    const missing = await celebrate('nope');
    expect(missing.statusCode).toBe(404);
    expect(parse(missing)).toEqual({ code: 'NOT_FOUND', message: 'Opportunity not found' });
    const open = await opportunity();
    const refused = await celebrate(open.id);
    expect(refused.statusCode).toBe(409);
    expect(parse(refused)).toEqual({
      code: 'NOT_ACCEPTED',
      message: 'Only an accepted opportunity has a celebration.',
    });
    expect(await stored(open.id)).not.toHaveProperty('celebrationCount');
  });
});

describe('PATCH /opportunities/{id}/wrap-up', () => {
  const items = [
    { id: 'offer-letter', name: 'Sign the offer letter', done: true },
    { id: 'notice', name: 'Give notice', done: false },
    { id: 'x1', name: ' Return the laptop ', done: false },
  ];

  it('replaces the items and moves the version on', async () => {
    await fresh();
    const o = await move(await opportunity(), 'ACCEPTED');
    const result = await saveWrapUp(o.id, { items, expectedVersion: 0 });
    expect(result.statusCode).toBe(200);
    expect(parse(result).wrapUp).toEqual({
      items: [
        { id: 'offer-letter', name: 'Sign the offer letter', done: true },
        { id: 'notice', name: 'Give notice', done: false },
        { id: 'x1', name: 'Return the laptop', done: false },
      ],
      version: 1,
    });
    const second = parse(await saveWrapUp(o.id, { items: [], expectedVersion: 1 }));
    expect(second.wrapUp).toEqual({ items: [], version: 2 });
    expect(second).toMatchObject({ id: o.id, company: 'Northwind Labs' });
  });

  it('refuses a stale version, and the second of two racing saves', async () => {
    await fresh();
    const o = await move(await opportunity(), 'ACCEPTED');
    const message = 'The checklist changed since you loaded it. Reload and try again.';
    const stale = await saveWrapUp(o.id, { items, expectedVersion: 3 });
    expect(stale.statusCode).toBe(409);
    expect(parse(stale)).toEqual({ code: 'CONFLICT', message });
    const results = await Promise.all([
      saveWrapUp(o.id, { items, expectedVersion: 0 }),
      saveWrapUp(o.id, { items: [], expectedVersion: 0 }),
    ]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    await saveWrapUp(o.id, { items, expectedVersion: 1 });
    const racing = await Promise.all([
      saveWrapUp(o.id, { items, expectedVersion: 2 }),
      saveWrapUp(o.id, { items: [], expectedVersion: 2 }),
    ]);
    expect(racing.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(parse(racing.find((r) => r.statusCode === 409) ?? {})).toEqual({
      code: 'CONFLICT',
      message,
    });
  });

  it('is only for an accepted opportunity that exists, and checks the items', async () => {
    await fresh();
    expect((await saveWrapUp('nope', { items, expectedVersion: 0 })).statusCode).toBe(404);
    const open = await opportunity();
    const refused = await saveWrapUp(open.id, { items, expectedVersion: 0 });
    expect(refused.statusCode).toBe(409);
    expect(parse(refused)).toEqual({
      code: 'NOT_ACCEPTED',
      message: 'Only an accepted opportunity has a wrap-up checklist.',
    });
    const o = await move(await opportunity(), 'ACCEPTED');
    const bad = await saveWrapUp(o.id, {
      items: [{ id: 'a', name: ' ', done: false }],
      expectedVersion: 0,
    });
    expect(bad.statusCode).toBe(400);
    expect(parse(bad)).toMatchObject({ code: 'VALIDATION_ERROR', message: 'Name the item' });
  });

  it('keeps the items when the opportunity leaves Accepted, and can’t save them then', async () => {
    await fresh();
    const o = await move(await opportunity(), 'ACCEPTED');
    await saveWrapUp(o.id, { items, expectedVersion: 0 });
    const back = await move(parse(await celebrate(o.id)), 'OFFER');
    expect(back.wrapUp?.version).toBe(1);
    expect((await saveWrapUp(o.id, { items, expectedVersion: 1 })).statusCode).toBe(409);
    const again = await move(back, 'ACCEPTED');
    expect(again.wrapUp?.items).toHaveLength(3);
  });

  it('marks what Claude ticks, and clears the mark when the web app changes it', async () => {
    await fresh();
    const o = await move(await opportunity(), 'ACCEPTED');
    const viaClaude = parse(await saveWrapUp(o.id, { items, expectedVersion: 0 }, 'CLAUDE'));
    expect(viaClaude.wrapUp?.items[0]).toEqual({ ...items[0], doneVia: 'CLAUDE' });
    // Renaming one in the web app keeps the mark on what Claude ticked; unticking clears it.
    const renamed = items.map((item) =>
      item.id === 'notice' ? { ...item, name: 'Notice' } : item,
    );
    const web = parse(await saveWrapUp(o.id, { items: renamed, expectedVersion: 1 }));
    expect(web.wrapUp?.items[0]).toEqual({ ...items[0], doneVia: 'CLAUDE' });
    const unticked = renamed.map((item) => ({ ...item, done: false }));
    const cleared = parse(await saveWrapUp(o.id, { items: unticked, expectedVersion: 2 }));
    expect(cleared.wrapUp?.items[0]).toEqual({ ...items[0], done: false });
  });
});

describe('GET /accepted', () => {
  it('is empty, with a zero recap, when there is nothing', async () => {
    await fresh();
    expect(await accepted()).toEqual({
      accepted: [],
      recap: { opportunities: 0, applications: 0, interviewsHeld: 0, offers: 0, leads: [] },
    });
  });

  it('lists the accepted, newest acceptance first, with their start dates', async () => {
    await fresh();
    const first = await opportunity({ company: 'First Co' });
    await handle(
      apiEvent('PATCH', `/opportunities/${first.id}/offer`, { body: { startDate: '2026-12-27' } }),
    );
    clock = new Date('2026-11-01T12:00:00.000Z');
    await move(parse(await handle(apiEvent('GET', `/opportunities/${first.id}`))), 'ACCEPTED');
    const second = await opportunity({ company: 'Second Co' });
    clock = new Date('2026-11-20T12:00:00.000Z');
    await move(second, 'ACCEPTED');
    const open = await opportunity({ company: 'Still Open' });
    expect(open.stage).toBe('CONSIDERING');
    // Accepted, then moved back: it has an acceptance date but isn't accepted.
    clock = new Date('2026-11-21T12:00:00.000Z');
    await move(await move(await opportunity({ company: 'Moved Back' }), 'ACCEPTED'), 'OFFER');

    expect((await accepted()).accepted).toEqual([
      {
        id: second.id,
        company: 'Second Co',
        title: 'Staff Engineer',
        acceptedAt: '2026-11-20T12:00:00.000Z',
      },
      {
        id: first.id,
        company: 'First Co',
        title: 'Staff Engineer',
        acceptedAt: '2026-11-01T12:00:00.000Z',
        startDate: '2026-12-27',
      },
    ]);
  });

  it('recaps the whole search, read in pages', async () => {
    await fresh();
    const lead = async (name: string) =>
      parse(await handle(apiEvent('POST', '/leads', { body: { name } }))).id;
    const dana = await lead('Dana Reyes');
    const avery = await lead('Avery Kim');
    const never = await lead('Never Linked');
    await handle(apiEvent('PATCH', `/leads/${never}`, { body: { noThanksNeeded: true } }));
    await handle(apiEvent('PATCH', `/leads/${avery}`, { body: { thanked: true } }));
    const gone = await lead('Gone Lead');

    const won = await opportunity({ leadId: dana }, '2026-09-02T14:10:00.000Z');
    clock = new Date('2026-10-01T12:00:00.000Z');
    await handle(
      apiEvent('POST', `/opportunities/${won.id}/interviews`, {
        body: { heldAt: '2026-10-01T10:00:00.000Z' },
      }),
    );
    await handle(
      apiEvent('POST', `/opportunities/${won.id}/interviews`, {
        body: { heldAt: '2026-12-01T10:00:00.000Z' },
      }),
    );
    await handle(
      apiEvent('PATCH', `/opportunities/${won.id}/offer`, { body: { baseSalary: 200000 } }),
    );
    const wonNow = parse(await handle(apiEvent('GET', `/opportunities/${won.id}`)));
    await move(await move(wonNow, 'APPLIED'), 'ACCEPTED');

    const rejected = await opportunity({ leadId: avery });
    await move(await move(rejected, 'APPLIED'), 'REJECTED');
    const withdrawn = await opportunity({ leadId: dana });
    await move(withdrawn, 'WITHDRAWN');
    await opportunity({ leadId: gone });
    clock = new Date('2026-11-28T15:00:00.000Z');
    await handle(apiEvent('DELETE', `/leads/${gone}`, { headers: { 'x-confirm-delete': 'true' } }));
    // An item stored before feature 012, with only a count of interviews held.
    const older = await opportunity();
    await docs.send(
      new PutCommand({
        TableName: config.tableName,
        Item: { ...(await stored(older.id)), interviewCount: 2 },
      }),
    );

    const expected = {
      firstCreatedAt: '2026-09-02T14:10:00.000Z',
      opportunities: 5,
      applications: 2,
      interviewsHeld: 3,
      offers: 1,
      // Every lead, linked to an opportunity or not (owner, 2026-11-30); a deleted one is gone.
      leads: [
        { id: avery, name: 'Avery Kim', thanked: true, noThanksNeeded: false },
        { id: dana, name: 'Dana Reyes', thanked: false, noThanksNeeded: false },
        { id: never, name: 'Never Linked', thanked: false, noThanksNeeded: true },
      ],
    };
    expect((await accepted()).recap).toEqual(expected);
    expect((await accepted(2)).recap).toEqual(expected);
  });
});

describe('PATCH /leads/{id} with thanked', () => {
  async function lead() {
    return parse(
      await handle(
        apiEvent('POST', '/leads', { body: { name: 'Dana Reyes', email: 'dana@example.com' } }),
      ),
    );
  }
  const patch = (id: string, body: unknown, via?: 'CLAUDE') =>
    handle(apiEvent('PATCH', `/leads/${id}`, { body }), via);

  it('records when the lead was thanked, and clears it, leaving the rest', async () => {
    await fresh();
    const { id } = await lead();
    clock = new Date('2026-11-29T10:00:00.000Z');

    const thanked = await patch(id, { thanked: true });
    expect(thanked.statusCode).toBe(200);
    expect(parse(thanked)).toMatchObject({
      name: 'Dana Reyes',
      email: 'dana@example.com',
      thanked: { at: '2026-11-29T10:00:00.000Z' },
    });
    expect(parse(thanked).thanked).not.toHaveProperty('via');

    const cleared = parse(await patch(id, { thanked: false }));
    expect(cleared).not.toHaveProperty('thanked');
    expect(cleared).toMatchObject({ name: 'Dana Reyes', email: 'dana@example.com' });
  });

  it('marks a thank-you recorded through Claude', async () => {
    await fresh();
    const { id } = await lead();
    expect(parse(await patch(id, { thanked: true }, 'CLAUDE')).thanked).toEqual({
      at: '2026-11-28T15:00:00.000Z',
      via: 'CLAUDE',
    });
  });

  it('records no thanks needed, each decision replacing the other, and clears it', async () => {
    await fresh();
    const { id } = await lead();
    clock = new Date('2026-11-30T09:00:00.000Z');
    await patch(id, { thanked: true });

    const skipped = parse(await patch(id, { noThanksNeeded: true }));
    expect(skipped.noThanksNeeded).toEqual({ at: '2026-11-30T09:00:00.000Z' });
    expect(skipped).not.toHaveProperty('thanked');

    const thanked = parse(await patch(id, { thanked: true }, 'CLAUDE'));
    expect(thanked.thanked).toEqual({ at: '2026-11-30T09:00:00.000Z', via: 'CLAUDE' });
    expect(thanked).not.toHaveProperty('noThanksNeeded');

    expect(parse(await patch(id, { noThanksNeeded: true }, 'CLAUDE')).noThanksNeeded).toEqual({
      at: '2026-11-30T09:00:00.000Z',
      via: 'CLAUDE',
    });
    const cleared = parse(await patch(id, { noThanksNeeded: false }));
    expect(cleared).not.toHaveProperty('noThanksNeeded');
    expect(cleared).not.toHaveProperty('thanked');
    expect(cleared).toMatchObject({ name: 'Dana Reyes', email: 'dana@example.com' });
  });

  it('refuses thanked and no thanks needed at once', async () => {
    await fresh();
    const { id } = await lead();
    const both = await patch(id, { thanked: true, noThanksNeeded: true });
    expect(both.statusCode).toBe(400);
    // Nothing was saved.
    const [saved] = parse(await handle(apiEvent('GET', '/leads'))).items as Body[];
    expect(saved).not.toHaveProperty('thanked');
    expect(saved).not.toHaveProperty('noThanksNeeded');
  });

  it('leaves thanked alone when a patch doesn’t mention it', async () => {
    await fresh();
    const { id } = await lead();
    await patch(id, { thanked: true });
    expect(parse(await patch(id, { phone: '555-0100' }))).toMatchObject({
      phone: '555-0100',
      thanked: { at: '2026-11-28T15:00:00.000Z' },
    });
  });

  it('leaves no thanks needed alone when a patch doesn’t mention it', async () => {
    await fresh();
    const { id } = await lead();
    await patch(id, { noThanksNeeded: true });
    expect(parse(await patch(id, { phone: '555-0101' }))).toMatchObject({
      phone: '555-0101',
      noThanksNeeded: { at: '2026-11-28T15:00:00.000Z' },
    });
  });
});

describe('the accepted-offer repository', () => {
  const repo = () => createOpportunityRepo(docs, config.tableName);

  it('records no play for an opportunity that isn’t accepted, or isn’t there', async () => {
    await fresh();
    const open = await opportunity();
    expect(await repo().recordCelebration(open.id)).toBeUndefined();
    expect(await repo().recordCelebration('missing')).toBeUndefined();
    expect(await stored(open.id)).not.toHaveProperty('celebrationCount');
  });

  it('refuses to save the checklist of one that isn’t accepted', async () => {
    await fresh();
    const open = await opportunity();
    await expect(repo().saveWrapUp(open.id, { items: [], version: 1 }, 0)).rejects.toMatchObject({
      code: 'CONFLICT',
    });
  });

  it('answers 409 when the opportunity leaves Accepted between the read and the play', async () => {
    await fresh();
    const o = await move(await opportunity(), 'ACCEPTED');
    const real = repo();
    const result = await createHandler(config, {
      now: () => clock,
      newId,
      repo: { ...real, recordCelebration: () => Promise.resolve(undefined) },
    })(apiEvent('POST', `/opportunities/${o.id}/celebrations`));
    expect(result.statusCode).toBe(409);
    expect(parse(result)).toEqual({
      code: 'NOT_ACCEPTED',
      message: 'Only an accepted opportunity has a celebration.',
    });
  });
});

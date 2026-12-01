// @module-tag accepted
// @module-tag mcp
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { celebrationLine } from '@jot/shared';
import { describe, expect, it } from 'vitest';
import { createRoutes, defaultDeps } from '../../src/handler.js';
import { createTable, deleteTable } from '../../src/local/table.js';
import { apiCaller } from '../../src/mcp/apiCall.js';
import { createChangeLimiter, MAX_CHANGES_PER_MINUTE } from '../../src/mcp/rateLimit.js';
import { createMcpServer } from '../../src/mcp/server.js';
import { registerReadTools, registerWriteTools } from '../../src/mcp/tools.js';
import { createDispatcher, createRouter } from '../../src/router.js';
import { apiEvent } from '../unit/event.js';
import { documentClient, rawClient, testConfig } from './dynamo.js';

// Feature 015 through Claude: the accepted offer, and ticking off the wrap-up checklist.

type Json = Record<string, unknown>;
type Result = { isError?: boolean; structuredContent?: Json; content: { text: string }[] };

async function setup() {
  const tableName = `JobTracker-mcpa-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  await createTable(rawClient(), tableName);
  const config = { ...testConfig(), tableName, appEnv: 'aws' as const };
  let n = 0;
  const clock = { now: new Date('2026-11-28T15:00:00.000Z') };
  const base = { ...defaultDeps(config), now: () => clock.now, newId: () => `id-${n++}` };
  const web = createRouter(createRoutes(base), 'aws');
  const claude = createDispatcher(createRoutes({ ...base, via: 'CLAUDE' }));
  const deps = { api: apiCaller(claude, 'owner-sub'), now: () => clock.now };
  const server = createMcpServer([
    (s) => registerReadTools(s, deps),
    (s) =>
      registerWriteTools(s, {
        ...deps,
        takeChange: createChangeLimiter(documentClient(), tableName),
        readPosting: () => Promise.reject(new Error('not used')),
      }),
  ]);
  const client = new Client({ name: 'test', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(b), client.connect(a)]);

  const call = async (name: string, args: Json = {}) =>
    (await client.callTool({ name, arguments: args })) as Result;
  const viaWeb = async (method: string, path: string, body?: unknown) => {
    const result = await web(apiEvent(method, path, { body, sub: 'owner-sub' }));
    return JSON.parse(result.body ?? 'null') as Json & { id: string; changeCount: number };
  };
  const opportunity = async (fields: Json, stages: string[] = [], at?: string) => {
    if (at) {
      clock.now = new Date(at);
    }
    let o = await viaWeb('POST', '/opportunities', { title: 'Engineer', ...fields });
    for (const toStage of stages) {
      o = await viaWeb('POST', `/opportunities/${o.id}/stage-changes`, {
        toStage,
        expectedChangeCount: o.changeCount,
      });
    }
    return o;
  };
  return {
    call,
    viaWeb,
    client,
    clock,
    opportunity,
    close: async () => {
      await client.close();
      await deleteTable(rawClient(), tableName);
    },
  };
}

const refusal = (result: Result) => (result.isError ? result.content[0]?.text : undefined);

// One accepted opportunity, linked to Dana; others open and closed; Avery helped on another.
async function seeded(t: Awaited<ReturnType<typeof setup>>) {
  const dana = await t.viaWeb('POST', '/leads', { name: 'Dana Reyes' });
  const avery = await t.viaWeb('POST', '/leads', { name: 'Avery Kim' });
  const won = await t.opportunity(
    { company: 'Northwind Labs', leadId: dana.id },
    [],
    '2026-09-02T12:00:00.000Z',
  );
  await t.viaWeb('PATCH', `/opportunities/${won.id}/offer`, { startDate: '2026-12-27' });
  const applied = await t.opportunity({ company: 'Applied Co', leadId: avery.id }, ['APPLIED']);
  const offered = await t.opportunity({ company: 'Offer Co' }, ['OFFER']);
  await t.opportunity({ company: 'Old No', title: 'Engineer' }, ['REJECTED']);
  t.clock.now = new Date('2026-11-28T15:00:00.000Z');
  const current = await t.viaWeb('GET', `/opportunities/${won.id}`);
  await t.viaWeb('POST', `/opportunities/${won.id}/stage-changes`, {
    toStage: 'ACCEPTED',
    expectedChangeCount: current.changeCount,
  });
  return { won, applied, offered, dana, avery };
}

describe('get_accepted_offer', () => {
  it('says so when nothing is accepted', async () => {
    const t = await setup();
    try {
      await t.opportunity({ company: 'Acme' }, ['APPLIED']);
      expect((await t.call('get_accepted_offer')).structuredContent).toEqual({
        accepted: null,
        message: 'No accepted offer yet.',
      });
    } finally {
      await t.close();
    }
  });

  it('gives the accepted job, the recap, the checklist, the leads and the rest of the search', async () => {
    const t = await setup();
    try {
      const { won, applied, offered } = await seeded(t);
      await t.viaWeb('POST', `/opportunities/${won.id}/celebrations`);
      await t.viaWeb('POST', `/opportunities/${won.id}/celebrations`);

      expect((await t.call('get_accepted_offer')).structuredContent).toEqual({
        accepted: { id: won.id, company: 'Northwind Labs', title: 'Engineer' },
        acceptedAt: '2026-11-28T15:00:00.000Z',
        startDate: '2026-12-27',
        celebrations: 2,
        lastCelebrationLine: celebrationLine(won.id, 2),
        recap: {
          firstCreatedAt: '2026-09-02T12:00:00.000Z',
          days: 87,
          opportunities: 4,
          applications: 4,
          interviewsHeld: 0,
          offers: 1,
          leads: ['Avery Kim', 'Dana Reyes'],
        },
        checklist: [
          { name: 'Sign the offer letter', done: false, viaClaude: false },
          { name: 'Background check', done: false, viaClaude: false },
          { name: 'Give notice', done: false, viaClaude: false },
        ],
        leads: [
          { name: 'Avery Kim', thanked: false, noThanksNeeded: false },
          { name: 'Dana Reyes', thanked: false, noThanksNeeded: false },
        ],
        others: [
          {
            id: offered.id,
            company: 'Offer Co',
            title: 'Engineer',
            stage: 'OFFER',
            closesAs: 'DECLINED',
          },
          {
            id: applied.id,
            company: 'Applied Co',
            title: 'Engineer',
            stage: 'APPLIED',
            closesAs: 'WITHDRAWN',
          },
        ],
        progress: { done: 0, total: 7 },
      });
    } finally {
      await t.close();
    }
  });

  it('gives the one named of two, and refuses one that isn’t accepted', async () => {
    const t = await setup();
    try {
      const { won, applied } = await seeded(t);
      const later = await t.opportunity({ company: 'Later Co' }, ['ACCEPTED']);
      expect((await t.call('get_accepted_offer')).structuredContent?.accepted).toMatchObject({
        id: later.id,
      });
      const named = (await t.call('get_accepted_offer', { opportunityId: won.id }))
        .structuredContent;
      expect(named?.accepted).toMatchObject({ id: won.id });
      expect(named?.celebrations).toBe(0);
      expect(named?.lastCelebrationLine).toBeNull();
      expect(refusal(await t.call('get_accepted_offer', { opportunityId: applied.id }))).toBe(
        `NOT_ACCEPTED: That opportunity isn't accepted. Accepted: Later Co (${later.id}), Northwind Labs (${won.id}).`,
      );
    } finally {
      await t.close();
    }
  });
});

describe('update_wrap_up', () => {
  it('ticks and unticks an item by name, in any case, through Claude', async () => {
    const t = await setup();
    try {
      const { won } = await seeded(t);
      expect(
        (await t.call('update_wrap_up', { item: 'background CHECK', done: true }))
          .structuredContent,
      ).toEqual({ item: { name: 'Background check', done: true } });
      const stored = await t.viaWeb('GET', `/opportunities/${won.id}`);
      expect(stored.wrapUp).toEqual({
        items: [
          { id: 'offer-letter', name: 'Sign the offer letter', done: false },
          { id: 'background-check', name: 'Background check', done: true, doneVia: 'CLAUDE' },
          { id: 'notice', name: 'Give notice', done: false },
        ],
        version: 1,
      });
      await t.call('update_wrap_up', {
        opportunityId: won.id,
        item: 'Background check',
        done: false,
      });
      const after = (await t.call('get_accepted_offer')).structuredContent as {
        checklist: Json[];
      };
      expect(after.checklist[1]).toEqual({
        name: 'Background check',
        done: false,
        viaClaude: true,
      });
    } finally {
      await t.close();
    }
  });

  it('marks a lead who helped as thanked, through Claude, and not', async () => {
    const t = await setup();
    try {
      const { dana } = await seeded(t);
      expect(
        (await t.call('update_wrap_up', { lead: 'dana reyes', thanked: true })).structuredContent,
      ).toEqual({ lead: { name: 'Dana Reyes', thanked: true } });
      const leads = (await t.call('list_leads')).structuredContent?.leads as Json[];
      expect(leads.find((l) => l.id === dana.id)).toMatchObject({ thanked: true });
      expect(leads.find((l) => l.name === 'Avery Kim')).toMatchObject({ thanked: false });
      const stored = (await t.viaWeb('GET', '/leads')).items as Json[];
      expect(stored.find((l) => l.id === dana.id)?.thanked).toEqual({
        at: '2026-11-28T15:00:00.000Z',
        via: 'CLAUDE',
      });
      await t.call('update_wrap_up', { lead: 'Dana Reyes', thanked: false });
      const progress = (await t.call('get_accepted_offer')).structuredContent?.progress;
      expect(progress).toEqual({ done: 0, total: 7 });
    } finally {
      await t.close();
    }
  });

  it('marks a lead as needing no thanks, through Claude, which a thank-you replaces', async () => {
    const t = await setup();
    try {
      const { dana } = await seeded(t);
      expect(
        (await t.call('update_wrap_up', { lead: 'Dana Reyes', noThanksNeeded: true }))
          .structuredContent,
      ).toEqual({ lead: { name: 'Dana Reyes', noThanksNeeded: true } });
      const leads = (await t.call('list_leads')).structuredContent?.leads as Json[];
      expect(leads.find((l) => l.id === dana.id)).toMatchObject({
        thanked: false,
        noThanksNeeded: true,
      });
      const stored = (await t.viaWeb('GET', '/leads')).items as Json[];
      expect(stored.find((l) => l.id === dana.id)?.noThanksNeeded).toEqual({
        at: '2026-11-28T15:00:00.000Z',
        via: 'CLAUDE',
      });
      const accepted = (await t.call('get_accepted_offer')).structuredContent;
      expect(accepted?.progress).toEqual({ done: 1, total: 7 });
      expect(accepted?.leads).toContainEqual({
        name: 'Dana Reyes',
        thanked: false,
        noThanksNeeded: true,
      });

      await t.call('update_wrap_up', { lead: 'Dana Reyes', thanked: true });
      const after = (await t.viaWeb('GET', '/leads')).items as Json[];
      expect(after.find((l) => l.id === dana.id)).not.toHaveProperty('noThanksNeeded');
      await t.call('update_wrap_up', { lead: 'Dana Reyes', thanked: false });
      expect((await t.call('get_accepted_offer')).structuredContent?.progress).toEqual({
        done: 0,
        total: 7,
      });
    } finally {
      await t.close();
    }
  });

  it('refuses unknown names with the names there are, and anything but one pair', async () => {
    const t = await setup();
    try {
      await seeded(t);
      expect(refusal(await t.call('update_wrap_up', { item: 'Laptop', done: true }))).toBe(
        'VALIDATION_ERROR: Unknown checklist item: Laptop. Items are Sign the offer letter, Background check, Give notice.',
      );
      expect(refusal(await t.call('update_wrap_up', { lead: 'Sam', thanked: true }))).toBe(
        'VALIDATION_ERROR: Unknown lead: Sam. Leads that helped are Avery Kim, Dana Reyes.',
      );
      const pair =
        'VALIDATION_ERROR: Give either item with done, or lead with thanked or noThanksNeeded';
      for (const args of [
        {},
        { item: 'Give notice' },
        { lead: 'Dana Reyes' },
        { item: 'Give notice', done: true, lead: 'Dana Reyes', thanked: true },
        { item: 'Give notice', done: true, lead: 'Dana Reyes' },
        { lead: 'Dana Reyes', thanked: true, item: 'Give notice' },
        // Both decisions at once, or one with an item.
        { lead: 'Dana Reyes', thanked: true, noThanksNeeded: false },
        { item: 'Give notice', done: true, noThanksNeeded: true },
        { item: 'Give notice', done: true, thanked: true },
      ]) {
        expect(refusal(await t.call('update_wrap_up', args))).toBe(pair);
      }
    } finally {
      await t.close();
    }
  });

  it('is refused with nothing accepted, and counts toward the change limit', async () => {
    const t = await setup();
    try {
      expect(refusal(await t.call('update_wrap_up', { item: 'Give notice', done: true }))).toBe(
        'NOT_ACCEPTED: No accepted offer yet.',
      );
      await seeded(t);
      for (let i = 0; i < MAX_CHANGES_PER_MINUTE; i++) {
        await t.call('update_wrap_up', { item: 'Give notice', done: i % 2 === 0 });
      }
      expect(refusal(await t.call('update_wrap_up', { item: 'Give notice', done: true }))).toMatch(
        /^RATE_LIMITED: /,
      );
    } finally {
      await t.close();
    }
  });

  it('has no way to add, rename or remove items, and is not destructive', async () => {
    const t = await setup();
    try {
      const { tools } = await t.client.listTools();
      const tool = tools.find((x) => x.name === 'update_wrap_up');
      expect(Object.keys(tool?.inputSchema.properties ?? {})).toEqual([
        'opportunityId',
        'item',
        'done',
        'lead',
        'thanked',
        'noThanksNeeded',
      ]);
      expect(tool?.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false });
      expect(tools.find((x) => x.name === 'get_accepted_offer')?.annotations).toMatchObject({
        readOnlyHint: true,
      });
    } finally {
      await t.close();
    }
  });
});

// @module-tag accepted
import { describe, expect, it } from 'vitest';
import {
  AcceptedSchema,
  LeadPatchSchema,
  LeadSchema,
  OpportunitySchema,
  WrapUpPatchSchema,
} from '../../src/schemas.js';

// Feature 015: what accepting an offer stores, and what saving the checklist accepts.

function issuesFor(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return (result.error?.issues ?? []).map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

const AT = '2026-11-28T15:00:00.000Z';
const opportunity = {
  id: 'o1',
  company: 'Northwind Labs',
  title: 'Staff Platform Engineer',
  stage: 'ACCEPTED',
  status: 'CLOSED',
  createdAt: AT,
  updatedAt: AT,
  lastStageChangeAt: AT,
  changeCount: 5,
};

describe('an accepted opportunity', () => {
  it('keeps the celebration flag, the play count and the checklist', () => {
    const wrapUp = {
      items: [
        { id: 'offer-letter', name: 'Sign the offer letter', done: true, doneVia: 'CLAUDE' },
        { id: 'x1', name: 'Return the laptop', done: false },
      ],
      version: 2,
    };
    expect(
      OpportunitySchema.parse({
        ...opportunity,
        celebrationPending: true,
        celebrationCount: 7,
        wrapUp,
      }),
    ).toMatchObject({ celebrationPending: true, celebrationCount: 7, wrapUp });
  });

  it('reads the same without them, as stored before this feature', () => {
    const parsed = OpportunitySchema.parse(opportunity);
    expect(parsed).not.toHaveProperty('celebrationPending');
    expect(parsed).not.toHaveProperty('celebrationCount');
    expect(parsed).not.toHaveProperty('wrapUp');
  });

  it('refuses a negative or fractional count, or a flag that is false', () => {
    expect(OpportunitySchema.safeParse({ ...opportunity, celebrationCount: -1 }).success).toBe(
      false,
    );
    expect(OpportunitySchema.safeParse({ ...opportunity, celebrationCount: 1.5 }).success).toBe(
      false,
    );
    expect(OpportunitySchema.safeParse({ ...opportunity, celebrationPending: false }).success).toBe(
      false,
    );
  });
});

const item = (id: string, name = 'Item', done = false) => ({ id, name, done });

describe('saving the checklist', () => {
  it('takes the items, trimmed, at the version read', () => {
    expect(
      WrapUpPatchSchema.parse({
        items: [item('offer-letter', '  Sign the offer letter  ', true), item('x-1_A', 'Laptop')],
        expectedVersion: 0,
      }),
    ).toEqual({
      items: [item('offer-letter', 'Sign the offer letter', true), item('x-1_A', 'Laptop')],
      expectedVersion: 0,
    });
    expect(WrapUpPatchSchema.parse({ items: [], expectedVersion: 4 }).items).toEqual([]);
  });

  it('holds at most 20 items', () => {
    const items = Array.from({ length: 21 }, (_, i) => item(`i${i}`));
    expect(issuesFor(WrapUpPatchSchema.safeParse({ items, expectedVersion: 0 }))).toEqual([
      { path: 'items', message: 'You can have at most 20 items' },
    ]);
    expect(
      WrapUpPatchSchema.safeParse({ items: items.slice(0, 20), expectedVersion: 0 }).success,
    ).toBe(true);
  });

  it('needs a name of 1 to 100 characters', () => {
    const check = (name: unknown) =>
      issuesFor(
        WrapUpPatchSchema.safeParse({
          items: [{ id: 'a', name, done: false }],
          expectedVersion: 0,
        }),
      );
    expect(check('   ')).toEqual([{ path: 'items.0.name', message: 'Name the item' }]);
    expect(check(undefined)).toEqual([{ path: 'items.0.name', message: 'Name the item' }]);
    expect(check('x'.repeat(101))).toEqual([
      { path: 'items.0.name', message: 'Must be 100 characters or fewer' },
    ]);
    expect(check('x'.repeat(100))).toEqual([]);
  });

  it('needs each item to have its own id, of letters, numbers, - and _', () => {
    const message = 'Each item needs its own id';
    const check = (items: unknown[]) =>
      issuesFor(WrapUpPatchSchema.safeParse({ items, expectedVersion: 0 }));
    expect(check([item('a'), item('b'), item('a')])).toEqual([{ path: 'items.2.id', message }]);
    expect(check([item('has space')])).toEqual([{ path: 'items.0.id', message }]);
    expect(check([item('')])).toEqual([{ path: 'items.0.id', message }]);
    expect(check([{ name: 'No id', done: false }])).toEqual([{ path: 'items.0.id', message }]);
  });

  it('needs done to be true or false, and nothing else on an item or the save', () => {
    expect(
      issuesFor(
        WrapUpPatchSchema.safeParse({
          items: [{ id: 'a', name: 'A', done: 'yes' }],
          expectedVersion: 0,
        }),
      ),
    ).toEqual([{ path: 'items.0.done', message: 'Choose done or not done' }]);
    expect(
      issuesFor(
        WrapUpPatchSchema.safeParse({
          items: [{ ...item('a'), doneVia: 'CLAUDE' }],
          expectedVersion: 0,
        }),
      ),
    ).toEqual([{ path: 'items.0', message: 'Unknown field: doneVia' }]);
    expect(
      issuesFor(WrapUpPatchSchema.safeParse({ items: [], expectedVersion: 0, extra: 1 })),
    ).toEqual([{ path: '', message: 'Unknown field: extra' }]);
  });

  it('needs the version as a whole number from 0', () => {
    for (const expectedVersion of [-1, 1.5, '1', undefined]) {
      expect(issuesFor(WrapUpPatchSchema.safeParse({ items: [], expectedVersion }))).toEqual([
        { path: 'expectedVersion', message: 'Must be a whole number' },
      ]);
    }
  });
});

describe('thanking a lead', () => {
  it('is set or cleared with true or false', () => {
    expect(LeadPatchSchema.parse({ thanked: true })).toEqual({ thanked: true });
    expect(LeadPatchSchema.parse({ thanked: false })).toEqual({ thanked: false });
    expect(LeadPatchSchema.parse({ name: 'Dana' })).toEqual({ name: 'Dana' });
    expect(issuesFor(LeadPatchSchema.safeParse({ thanked: 'yes' }))).toEqual([
      { path: 'thanked', message: 'Choose thanked or not' },
    ]);
  });

  it('is returned with when, and whether through Claude', () => {
    const lead = { id: 'l1', name: 'Dana', createdAt: AT, updatedAt: AT };
    expect(LeadSchema.parse({ ...lead, thanked: { at: AT, via: 'CLAUDE' } }).thanked).toEqual({
      at: AT,
      via: 'CLAUDE',
    });
    expect(LeadSchema.parse(lead)).not.toHaveProperty('thanked');
  });
});

describe('no thanks needed for a lead (2026-11-30)', () => {
  it('is set or cleared with true or false, and never with thanked at once', () => {
    expect(LeadPatchSchema.parse({ noThanksNeeded: true })).toEqual({ noThanksNeeded: true });
    expect(LeadPatchSchema.parse({ noThanksNeeded: false })).toEqual({ noThanksNeeded: false });
    // Clearing one while setting the other is fine.
    expect(LeadPatchSchema.parse({ thanked: true, noThanksNeeded: false })).toEqual({
      thanked: true,
      noThanksNeeded: false,
    });
    expect(issuesFor(LeadPatchSchema.safeParse({ noThanksNeeded: 'no' }))).toEqual([
      { path: 'noThanksNeeded', message: 'Choose whether thanks are needed' },
    ]);
    expect(issuesFor(LeadPatchSchema.safeParse({ thanked: true, noThanksNeeded: true }))).toEqual([
      { path: 'noThanksNeeded', message: "A lead can't be both thanked and need no thanks" },
    ]);
  });

  it('is returned with when, and whether through Claude', () => {
    const lead = { id: 'l1', name: 'Dana', createdAt: AT, updatedAt: AT };
    expect(
      LeadSchema.parse({ ...lead, noThanksNeeded: { at: AT, via: 'CLAUDE' } }).noThanksNeeded,
    ).toEqual({ at: AT, via: 'CLAUDE' });
    expect(LeadSchema.parse(lead)).not.toHaveProperty('noThanksNeeded');
  });
});

describe('the accepted list', () => {
  it('has the accepted opportunities and the recap', () => {
    const body = {
      accepted: [
        {
          id: 'o1',
          company: 'Northwind Labs',
          title: 'Staff',
          acceptedAt: AT,
          startDate: '2026-12-27',
        },
      ],
      recap: {
        firstCreatedAt: '2026-09-02T14:10:00.000Z',
        opportunities: 42,
        applications: 31,
        interviewsHeld: 17,
        offers: 3,
        leads: [{ id: 'l1', name: 'Dana Reyes', thanked: false, noThanksNeeded: false }],
      },
    };
    expect(AcceptedSchema.parse(body)).toEqual(body);
    const none = { accepted: [], recap: { ...body.recap, leads: [] } };
    delete (none.recap as { firstCreatedAt?: string }).firstCreatedAt;
    expect(AcceptedSchema.parse(none)).toEqual(none);
  });
});

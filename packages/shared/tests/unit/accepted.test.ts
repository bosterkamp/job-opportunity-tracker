// @module-tag accepted
import { describe, expect, it } from 'vitest';
import {
  acceptedAt,
  calendarDaysBetween,
  CELEBRATION_LINES,
  celebratedText,
  celebrationLine,
  celebrationRun,
  daysText,
  DEFAULT_WRAP_UP_ITEMS,
  markWrapUpItems,
  searchRecap,
  startText,
  wrapUpItems,
  wrapUpOthers,
  wrapUpOutcome,
  wrapUpProgress,
  wrapUpVersion,
  type RecapOpportunity,
} from '../../src/accepted.js';
import type { Opportunity, StageChange } from '../../src/schemas.js';

// Feature 015: accepting an offer, the win.

const IDS = ['01JACCEPTED0000000000000001', '01JACCEPTED0000000000000002', 'another-id'];
const plays = (id: string, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => celebrationLine(id, from + i));

describe('the celebration lines', () => {
  it('are 20 different short lines, none empty', () => {
    expect(CELEBRATION_LINES).toHaveLength(20);
    expect(new Set(CELEBRATION_LINES).size).toBe(20);
    for (const line of CELEBRATION_LINES) {
      expect(line.trim()).toBe(line);
      expect(line.length).toBeGreaterThan(0);
      expect(line.length).toBeLessThanOrEqual(60);
    }
  });

  it('cheer beating the whole game, never finishing one level', () => {
    // Each stage of the search is a level; the job is the game (owner, 2026-12-01).
    expect(CELEBRATION_LINES).toContain('Game complete. You did it.');
    expect(CELEBRATION_LINES).toContain('Every level cleared. You beat the game.');
    for (const line of CELEBRATION_LINES) {
      expect(line).not.toMatch(/level complete|leveled up/i);
    }
  });

  it('show every line once in each run of 20 plays', () => {
    for (const id of IDS) {
      for (const [from, to] of [
        [1, 20],
        [21, 40],
        [41, 60],
        [181, 200],
      ] as const) {
        expect(new Set(plays(id, from, to)).size).toBe(20);
      }
    }
  });

  it('are the same for the same opportunity and play, on every device', () => {
    expect(plays(IDS[0] as string, 1, 40)).toEqual(plays(IDS[0] as string, 1, 40));
    // Pinned, so a change to the shuffle (which would change every device's lines) is seen.
    expect(celebrationRun('01JACCEPTED0000000000000001', 0)).toEqual(PINNED_RUN_0);
    expect(celebrationRun('01JACCEPTED0000000000000001', 1)).toEqual(PINNED_RUN_1);
  });

  it('come in a random order: not the list order, and different between runs and opportunities', () => {
    const runs = IDS.flatMap((id) => [0, 1, 2].map((run) => celebrationRun(id, run).join(',')));
    expect(new Set(runs).size).toBe(runs.length);
    expect(runs).not.toContain(CELEBRATION_LINES.map((_, i) => i).join(','));
  });

  it('never show the same line twice in a row, across a run boundary', () => {
    for (const id of [...IDS, ...Array.from({ length: 60 }, (_, i) => `id-${i}`)]) {
      const lines = plays(id, 1, 120);
      lines.slice(1).forEach((line, i) => expect(line).not.toBe(lines[i]));
    }
  });

  it('swap the first two of a run that would repeat the last run’s final line', () => {
    // Found by search: an id whose second run, as shuffled, starts with the first run's last.
    const id = SWAPPED_ID;
    const first = celebrationRun(id, 0);
    const second = celebrationRun(id, 1);
    expect(second[1]).toBe(first[19]);
    expect(second[0]).not.toBe(first[19]);
    expect(new Set(second).size).toBe(20);
  });

  it('never swap the first run, which has nothing before it', () => {
    // As shuffled, this id's first run starts with the line a run before it would have ended on.
    expect(celebrationRun('first-89', 0)).toEqual([
      0, 6, 5, 16, 10, 11, 18, 13, 1, 12, 15, 8, 17, 4, 2, 3, 19, 14, 9, 7,
    ]);
  });

  it('treat a play below 1, or a fraction, as a whole play from 1', () => {
    const id = IDS[0] as string;
    expect(celebrationLine(id, 0)).toBe(celebrationLine(id, 1));
    expect(celebrationLine(id, -5)).toBe(celebrationLine(id, 1));
    expect(celebrationLine(id, 2.7)).toBe(celebrationLine(id, 2));
    expect(celebrationLine(id, 21)).toBe(CELEBRATION_LINES[celebrationRun(id, 1)[0] as number]);
  });

  it('count the plays in words', () => {
    expect(celebratedText(1)).toBe('once');
    expect(celebratedText(2)).toBe('2 times');
    expect(celebratedText(7)).toBe('7 times');
  });
});

describe('the start date', () => {
  it('counts down in calendar days', () => {
    expect(startText('2026-12-27', '2026-11-28')).toBe('in 29 days');
    expect(startText('2026-11-30', '2026-11-28')).toBe('in 2 days');
    expect(startText('2026-11-29', '2026-11-28')).toBe('tomorrow');
    expect(startText('2026-11-28', '2026-11-28')).toBe('today');
    expect(startText('2026-11-27', '2026-11-28')).toBe('started');
    expect(startText(undefined, '2026-11-28')).toBeUndefined();
  });

  it('crosses month, year and daylight-saving boundaries', () => {
    expect(startText('2027-01-04', '2026-12-28')).toBe('in 7 days');
    expect(startText('2026-03-01', '2026-02-28')).toBe('tomorrow');
    expect(calendarDaysBetween('2026-03-07', '2026-03-09')).toBe(2);
    expect(calendarDaysBetween('2026-11-28', '2026-11-01')).toBe(-27);
  });

  it('says how long the search took', () => {
    expect(daysText(0)).toBe('under a day');
    expect(daysText(-1)).toBe('under a day');
    expect(daysText(1)).toBe('1 day');
    expect(daysText(52)).toBe('52 days');
  });
});

const change = (seq: number, toStage: StageChange['toStage'], changedAt: string): StageChange => ({
  seq,
  fromStage: null,
  toStage,
  changedAt,
  note: null,
  recordedAt: changedAt,
});

describe('the acceptance date', () => {
  it('is the latest change to Accepted', () => {
    expect(
      acceptedAt([
        change(1, 'CONSIDERING', '2026-09-01T00:00:00.000Z'),
        change(2, 'ACCEPTED', '2026-11-01T00:00:00.000Z'),
        change(3, 'OFFER', '2026-11-02T00:00:00.000Z'),
        change(4, 'ACCEPTED', '2026-11-03T00:00:00.000Z'),
      ]),
    ).toBe('2026-11-03T00:00:00.000Z');
  });

  it('goes by date, not the order recorded', () => {
    expect(
      acceptedAt([
        change(5, 'ACCEPTED', '2026-11-03T00:00:00.000Z'),
        change(4, 'ACCEPTED', '2026-11-05T00:00:00.000Z'),
        change(6, 'ACCEPTED', '2026-11-01T00:00:00.000Z'),
      ]),
    ).toBe('2026-11-05T00:00:00.000Z');
  });

  it('is missing when it was never accepted', () => {
    expect(acceptedAt([change(1, 'CONSIDERING', '2026-09-01T00:00:00.000Z')])).toBeUndefined();
  });
});

describe('the start-date items', () => {
  it('are the three standard ones until changed', () => {
    expect(wrapUpItems({})).toEqual(DEFAULT_WRAP_UP_ITEMS);
    expect(DEFAULT_WRAP_UP_ITEMS.map((i) => [i.id, i.name, i.done])).toEqual([
      ['offer-letter', 'Sign the offer letter', false],
      ['background-check', 'Background check', false],
      ['notice', 'Give notice', false],
    ]);
    expect(wrapUpVersion({})).toBe(0);
    const wrapUp = { items: [{ id: 'a', name: 'A', done: true }], version: 3 };
    expect(wrapUpItems({ wrapUp })).toEqual(wrapUp.items);
    expect(wrapUpVersion({ wrapUp })).toBe(3);
  });

  it('are marked through Claude only when Claude ticked or unticked them', () => {
    const before = [
      { id: 'a', name: 'A', done: true, doneVia: 'CLAUDE' as const },
      { id: 'b', name: 'B', done: false },
      { id: 'c', name: 'C', done: true, doneVia: 'CLAUDE' as const },
    ];
    const next = [
      { id: 'a', name: 'A renamed', done: true },
      { id: 'b', name: 'B', done: true },
      { id: 'c', name: 'C', done: false },
      { id: 'd', name: 'D', done: false },
    ];
    expect(markWrapUpItems(before, next, undefined)).toEqual([
      { id: 'a', name: 'A renamed', done: true, doneVia: 'CLAUDE' },
      { id: 'b', name: 'B', done: true },
      { id: 'c', name: 'C', done: false },
      { id: 'd', name: 'D', done: false },
    ]);
    expect(markWrapUpItems(before, next, 'CLAUDE')).toEqual([
      { id: 'a', name: 'A renamed', done: true, doneVia: 'CLAUDE' },
      { id: 'b', name: 'B', done: true, doneVia: 'CLAUDE' },
      { id: 'c', name: 'C', done: false, doneVia: 'CLAUDE' },
      { id: 'd', name: 'D', done: false, doneVia: 'CLAUDE' },
    ]);
  });
});

type Other = Pick<
  Opportunity,
  'id' | 'stage' | 'status' | 'lastStageChangeAt' | 'offer' | 'changeCount'
>;
const other = (
  id: string,
  stage: Other['stage'],
  last = '2026-11-01T00:00:00.000Z',
  changeCount = 1,
): Other => ({
  id,
  changeCount,
  stage,
  status: ['CONSIDERING', 'APPLIED', 'CONTACTED', 'INTERVIEWING', 'OFFER'].includes(stage)
    ? 'OPEN'
    : 'CLOSED',
  lastStageChangeAt: last,
});
const OFFER = { createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z' };

describe('wrapping up the others', () => {
  it('declines those with an offer or in the Offer stage, and withdraws the rest', () => {
    expect(wrapUpOutcome({ stage: 'INTERVIEWING', offer: OFFER })).toBe('DECLINED');
    expect(wrapUpOutcome({ stage: 'OFFER' })).toBe('DECLINED');
    expect(wrapUpOutcome({ stage: 'APPLIED' })).toBe('WITHDRAWN');
    expect(wrapUpOutcome({ stage: 'CONSIDERING' })).toBe('WITHDRAWN');
  });

  it('lists those open now or at the acceptance, but no accepted one', () => {
    const at = '2026-11-28T15:00:00.000Z';
    const all = [
      other('won', 'ACCEPTED', at),
      other('open', 'APPLIED'),
      other('closed-after', 'WITHDRAWN', '2026-11-28T16:00:00.000Z'),
      other('closed-at', 'WITHDRAWN', at),
      other('closed-before', 'REJECTED', '2026-11-20T00:00:00.000Z'),
      other('another-win', 'ACCEPTED', '2026-11-29T00:00:00.000Z'),
    ];
    expect(wrapUpOthers(all, at).map((o) => o.id)).toEqual(['open', 'closed-after']);
  });

  it('keeps the newer copy of one listed both open and closed, in either order', () => {
    const at = '2026-11-28T15:00:00.000Z';
    const stillOpen = other('x', 'APPLIED', '2026-11-20T00:00:00.000Z', 2);
    const closed = other('x', 'WITHDRAWN', '2026-11-28T16:00:00.000Z', 3);
    expect(wrapUpOthers([stillOpen, closed], at)).toEqual([closed]);
    expect(wrapUpOthers([closed, stillOpen], at)).toEqual([closed]);
    expect(wrapUpOthers([closed, { ...closed, stage: 'REJECTED' }], at)).toEqual([closed]);
  });

  it('counts the progress over items, leads and others', () => {
    expect(
      wrapUpProgress(
        [{ done: true }, { done: false }, { done: true }],
        [{ thanked: { at: 'x' } }, {}],
        [{ status: 'CLOSED' }, { status: 'OPEN' }],
      ),
    ).toEqual({ done: 4, total: 7 });
    expect(wrapUpProgress([{ done: false }], [], [])).toEqual({ done: 0, total: 1 });
    // A lead needing no thanks is decided, so done too (2026-11-30).
    expect(
      wrapUpProgress([], [{ noThanksNeeded: { at: 'x' } }, { thanked: { at: 'x' } }, {}], []),
    ).toEqual({ done: 2, total: 3 });
    expect(
      wrapUpProgress([], [], [{ status: 'CLOSED' }, { status: 'CLOSED' }, { status: 'OPEN' }]),
    ).toEqual({ done: 2, total: 3 });
  });
});

const recapOpp = (overrides: Partial<RecapOpportunity>): RecapOpportunity => ({
  createdAt: '2026-10-01T00:00:00.000Z',
  stages: ['CONSIDERING'],
  ...overrides,
});

describe('the search recap', () => {
  const now = new Date('2026-11-28T12:00:00.000Z');

  it('is all zeros with nothing tracked', () => {
    expect(searchRecap([], [], now)).toEqual({
      opportunities: 0,
      applications: 0,
      interviewsHeld: 0,
      offers: 0,
      leads: [],
    });
  });

  it('counts applications from the stages each history reached', () => {
    const reached = ['APPLIED', 'CONTACTED', 'INTERVIEWING', 'OFFER', 'ACCEPTED', 'DECLINED'];
    const applied = [...reached, 'REJECTED'].map((stage) =>
      recapOpp({ stages: ['CONSIDERING', stage as RecapOpportunity['stages'][number]] }),
    );
    const notApplied = [
      recapOpp({ stages: ['CONSIDERING'] }),
      recapOpp({ stages: ['CONSIDERING', 'WITHDRAWN'] }),
      recapOpp({ stages: ['CONSIDERING', 'NO_RESPONSE'] }),
      recapOpp({ stages: ['CONSIDERING', 'NO_LONGER_AVAILABLE'] }),
    ];
    const recap = searchRecap([...applied, ...notApplied], [], now);
    expect(recap.opportunities).toBe(11);
    expect(recap.applications).toBe(7);
  });

  it('counts interviews held, not upcoming ones, and older counts without times', () => {
    const recap = searchRecap(
      [
        recapOpp({
          interviewCount: 3,
          interviewTimes: [
            '2026-11-01T00:00:00.000Z',
            '2026-11-28T12:00:00.000Z',
            '2026-12-02T00:00:00.000Z',
          ],
        }),
        recapOpp({ interviewCount: 2 }),
        recapOpp({}),
      ],
      [],
      now,
    );
    expect(recap.interviewsHeld).toBe(4);
  });

  it('counts offers and the first opportunity, and lists every lead by name, linked or not', () => {
    const recap = searchRecap(
      [
        recapOpp({ createdAt: '2026-10-05T00:00:00.000Z', offer: OFFER }),
        recapOpp({ createdAt: '2026-09-02T14:10:00.000Z' }),
        recapOpp({ createdAt: '2026-10-01T00:00:00.000Z' }),
        recapOpp({ offer: OFFER }),
      ],
      [
        { id: 'l1', name: 'dana Reyes', thanked: { at: '2026-11-28T00:00:00.000Z' } },
        { id: 'l2', name: 'Avery Kim' },
        // Not linked to any opportunity: still listed (owner, 2026-11-30).
        { id: 'l3', name: 'Never linked' },
        { id: 'l4', name: 'Zed No-thanks', noThanksNeeded: { at: '2026-11-30T00:00:00.000Z' } },
      ],
      now,
    );
    expect(recap.firstCreatedAt).toBe('2026-09-02T14:10:00.000Z');
    expect(recap.offers).toBe(2);
    expect(recap.leads).toEqual([
      { id: 'l2', name: 'Avery Kim', thanked: false, noThanksNeeded: false },
      { id: 'l1', name: 'dana Reyes', thanked: true, noThanksNeeded: false },
      { id: 'l3', name: 'Never linked', thanked: false, noThanksNeeded: false },
      { id: 'l4', name: 'Zed No-thanks', thanked: false, noThanksNeeded: true },
    ]);
  });
});

// The first two runs for one id, as first computed; see the pinned test above.
const PINNED_RUN_0 = [3, 17, 13, 7, 10, 12, 6, 15, 4, 16, 2, 9, 0, 18, 8, 14, 5, 1, 19, 11];
const PINNED_RUN_1 = [6, 18, 3, 16, 11, 0, 12, 4, 8, 2, 10, 14, 15, 13, 7, 17, 1, 19, 5, 9];
// Its second run, as shuffled, starts with line 7, which ended its first.
const SWAPPED_ID = 'id-12';

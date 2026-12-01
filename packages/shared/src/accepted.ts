import type { Via } from './changeSource.js';
import { interviewSummary } from './interviews.js';
import type { Opportunity, StageChange, WrapUpItem } from './schemas.js';
import type { Stage } from './stages.js';

// Accepting an offer, the win (feature 015): the celebration's lines and count, the start-date
// countdown, the search recap, and the wrap-up checklist.

export const ACCEPTED_MESSAGES = {
  NOT_ACCEPTED_CELEBRATION: 'Only an accepted opportunity has a celebration.',
  NOT_ACCEPTED_WRAP_UP: 'Only an accepted opportunity has a wrap-up checklist.',
  WRAP_UP_CONFLICT: 'The checklist changed since you loaded it. Reload and try again.',
  TOO_MANY_ITEMS: 'You can have at most 20 items',
  ITEM_NAME: 'Name the item',
  ITEM_ID: 'Each item needs its own id',
  NOTHING_ACCEPTED: 'No accepted offer yet.',
} as const;

export const MAX_WRAP_UP_ITEMS = 20;
export const MAX_WRAP_UP_ITEM_NAME = 100;

// The fun lines under "You got the job!" (FR-007b): short, warm, game-flavoured, and naming no
// real game or brand. Getting the job is beating the whole game, not one level: each stage the
// search moved through was a level (owner, 2026-12-01).
export const CELEBRATION_LINES = [
  'Game complete. You did it.',
  'Still employed. Still awesome.',
  'High score: one new job.',
  'Press start on day one.',
  'Final boss defeated. Offer accepted.',
  'Achievement unlocked: hired.',
  'Quest complete. Collect your reward.',
  'New game plus: the new job.',
  'Every level cleared. You beat the game.',
  'Victory lap, anyone?',
  'All those interviews paid off.',
  "Roll the credits. You're the star.",
  'Every application was worth it.',
  'Save point reached. Progress kept.',
  'One more time, for the win.',
  'Extra life: a brand new job.',
  'The search is over. The job is yours.',
  'Take a bow. You earned this.',
  'Final stage cleared. Well played.',
  'Player one has entered the office.',
] as const;

const LINES = CELEBRATION_LINES.length;

// A string's FNV-1a hash: the seed for an opportunity's shuffles.
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// A small seeded generator (mulberry32): the same seed always gives the same numbers, so every
// device and Claude agree on the order.
function generator(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Run `run` of an opportunity's plays, shuffled (Fisher–Yates).
function shuffledRun(opportunityId: string, run: number): number[] {
  const order = Array.from({ length: LINES }, (_, i) => i);
  const next = generator(hash(`${opportunityId}#${run}`));
  // Stryker disable next-line EqualityOperator: at i = 0 the last place would swap with itself
  for (let i = LINES - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  return order;
}

// The order of the lines for one run of 20 plays. A run that would start with the line the
// last one ended on swaps its first two, so no line shows twice in a row (research §1a).
export function celebrationRun(opportunityId: string, run: number): number[] {
  const order = shuffledRun(opportunityId, run);
  if (run > 0 && order[0] === shuffledRun(opportunityId, run - 1)[LINES - 1]) {
    [order[0], order[1]] = [order[1] as number, order[0] as number];
  }
  return order;
}

// The line for play `n` (1 for the first) of an opportunity's celebration: each run of 20
// plays shows every line once, in its own random order.
export function celebrationLine(opportunityId: string, n: number): string {
  const play = Math.max(1, Math.floor(n)) - 1;
  const place = celebrationRun(opportunityId, Math.floor(play / LINES))[play % LINES] as number;
  return CELEBRATION_LINES[place] as string;
}

// "Celebrated once", "Celebrated 7 times": the part after "Celebrated".
export const celebratedText = (count: number): string => (count === 1 ? 'once' : `${count} times`);

const DAY_MS = 24 * 60 * 60 * 1000;

// Whole days from one calendar date to another (YYYY-MM-DD), read as UTC midnight so a
// daylight-saving change never makes a day longer or shorter.
export const calendarDaysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

// When the new job starts, from the offer's start date and today: "in 29 days", "tomorrow",
// "today", or "started" once it has passed. Undefined with no start date.
export function startText(startDate: string | undefined, today: string): string | undefined {
  if (!startDate) {
    return undefined;
  }
  const days = calendarDaysBetween(today, startDate);
  if (days < 0) {
    return 'started';
  }
  if (days === 0) {
    return 'today';
  }
  return days === 1 ? 'tomorrow' : `in ${days} days`;
}

// "under a day", "1 day", "52 days": how long the search took.
export const daysText = (days: number): string => {
  if (days <= 0) {
    return 'under a day';
  }
  return days === 1 ? '1 day' : `${days} days`;
};

// When the opportunity was accepted: the date of its latest change to Accepted.
export function acceptedAt(
  history: readonly Pick<StageChange, 'toStage' | 'changedAt'>[],
): string | undefined {
  return history
    .filter((change) => change.toStage === 'ACCEPTED')
    .map((change) => change.changedAt)
    .sort()
    .at(-1);
}

// The start-date items when the owner hasn't changed them (data-model.md).
export const DEFAULT_WRAP_UP_ITEMS: readonly WrapUpItem[] = [
  { id: 'offer-letter', name: 'Sign the offer letter', done: false },
  { id: 'background-check', name: 'Background check', done: false },
  { id: 'notice', name: 'Give notice', done: false },
];

type WithWrapUp = Pick<Opportunity, 'wrapUp'>;

export const wrapUpItems = (o: WithWrapUp): readonly WrapUpItem[] =>
  o.wrapUp?.items ?? DEFAULT_WRAP_UP_ITEMS;

export const wrapUpVersion = (o: WithWrapUp): number => o.wrapUp?.version ?? 0;

// The items as saved: an item whose tick didn't change keeps its mark; one ticked or unticked
// now is marked when it's through Claude, and unmarked when it's in the web app.
export function markWrapUpItems(
  before: readonly WrapUpItem[],
  next: readonly { id: string; name: string; done: boolean }[],
  via: Via | undefined,
): WrapUpItem[] {
  return next.map((item) => {
    const old = before.find((b) => b.id === item.id);
    const doneVia = old && old.done === item.done ? old.doneVia : via;
    return { id: item.id, name: item.name, done: item.done, ...(doneVia && { doneVia }) };
  });
}

// How another opportunity closes when the owner wraps up (FR-014): Declined when it has an
// offer or is in the Offer stage, otherwise Withdrawn.
export const wrapUpOutcome = (o: Pick<Opportunity, 'offer' | 'stage'>): Stage =>
  o.offer || o.stage === 'OFFER' ? 'DECLINED' : 'WITHDRAWN';

type Other = Pick<Opportunity, 'id' | 'stage' | 'status' | 'lastStageChangeAt' | 'changeCount'>;

// The other opportunities to wrap up (FR-016): open now, or closed since the acceptance (so
// open at it), but never an accepted one (which leaves out the one being wrapped up, too).
// The lists are read from an index that can lag just behind a stage change, so one just
// closed can show in both the open and the closed list for a moment: the newer copy (the
// higher change count) is kept.
export function wrapUpOthers<T extends Other>(all: readonly T[], accepted: string): T[] {
  const newest = new Map<string, T>();
  for (const o of all) {
    const seen = newest.get(o.id);
    if (!seen || o.changeCount > seen.changeCount) {
      newest.set(o.id, o);
    }
  }
  return [...newest.values()].filter(
    (o) => o.stage !== 'ACCEPTED' && (o.status === 'OPEN' || o.lastStageChangeAt > accepted),
  );
}

// The checklist's progress (FR-018): ticked items, thanked leads and closed others, over all
// of them.
export function wrapUpProgress(
  items: readonly { done: boolean }[],
  leads: readonly { thanked?: unknown; noThanksNeeded?: unknown }[],
  others: readonly { status: Opportunity['status'] }[],
): { done: number; total: number } {
  // A lead is done once thanked, or once no thanks are needed (2026-11-30).
  const done =
    items.filter((item) => item.done).length +
    leads.filter((lead) => lead.thanked || lead.noThanksNeeded).length +
    others.filter((o) => o.status === 'CLOSED').length;
  return { done, total: items.length + leads.length + others.length };
}

// Stages that mean the owner applied, or got further (FR-004).
const APPLIED_STAGES: ReadonlySet<Stage> = new Set([
  'APPLIED',
  'CONTACTED',
  'INTERVIEWING',
  'OFFER',
  'ACCEPTED',
  'DECLINED',
  'REJECTED',
]);

export interface RecapOpportunity {
  createdAt: string;
  offer?: unknown;
  interviewCount?: number | null;
  interviewTimes?: readonly string[];
  // Every stage its history moved to.
  stages: readonly Stage[];
}

export interface SearchRecap {
  firstCreatedAt?: string;
  opportunities: number;
  applications: number;
  interviewsHeld: number;
  offers: number;
  // Every networking lead, by name, and whether they've been thanked; a deleted lead is left
  // out. Each one helped, linked to an opportunity or not (owner, 2026-11-30).
  leads: { id: string; name: string; thanked: boolean; noThanksNeeded: boolean }[];
}

// The search in numbers (FR-004, research §4).
export function searchRecap(
  opportunities: readonly RecapOpportunity[],
  leads: readonly { id: string; name: string; thanked?: unknown; noThanksNeeded?: unknown }[],
  now: Date,
): SearchRecap {
  const first = opportunities.map((o) => o.createdAt).sort()[0];
  return {
    ...(first && { firstCreatedAt: first }),
    opportunities: opportunities.length,
    applications: opportunities.filter((o) => o.stages.some((s) => APPLIED_STAGES.has(s))).length,
    interviewsHeld: opportunities.reduce((sum, o) => sum + interviewSummary(o, now).held, 0),
    offers: opportunities.filter((o) => o.offer).length,
    leads: leads
      .map(({ id, name, thanked, noThanksNeeded }) => ({
        id,
        name,
        thanked: Boolean(thanked),
        noThanksNeeded: Boolean(noThanksNeeded),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

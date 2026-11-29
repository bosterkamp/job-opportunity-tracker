import {
  calendarDaysBetween,
  celebrationLine,
  daysText,
  localDate,
  startText,
  type Opportunity,
} from '@jot/shared';
import { useId, type CSSProperties, type KeyboardEvent } from 'react';
import { useAccepted } from '../../api/hooks';
import { keepFocusInside } from '../../components/focusTrap';
import { formatCalendarDate } from '../../format';
import styles from './Celebration.module.css';

// The confetti's colours: the banner's neon.
// Stryker disable all: where each piece starts, when and how it spins only change the look
const CONFETTI_COLORS = ['#ff3fd8', '#00f0ff', '#ffe23b', '#ff4fa3'];
const CONFETTI = Array.from({ length: 40 }, (_, i) => ({
  // Spread across the screen and over the first second, the same every time.
  x: `${(i * 37) % 100}%`,
  delay: `${((i * 13) % 10) / 10}s`,
  spin: `${((i * 53) % 4) * 90 + 180}deg`,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length] as string,
}));
// Stryker restore all

// "You start Dec 27, 2026, in 29 days" or "You started Dec 27, 2026" (FR-003).
export function startSentence(startDate: string | undefined, today: string): string | undefined {
  const when = startText(startDate, today);
  if (!startDate || !when) {
    return undefined;
  }
  const date = formatCalendarDate(startDate);
  return when === 'started' ? `You started ${date}` : `You start ${date}, ${when}`;
}

function Recap({ opportunity }: { opportunity: Opportunity }) {
  const { data, isPending, isError } = useAccepted();
  if (isPending) {
    return <p className={styles.muted}>Adding up your search…</p>;
  }
  if (isError) {
    return null;
  }
  const { recap } = data;
  const acceptedAt =
    data.accepted.find((a) => a.id === opportunity.id)?.acceptedAt ?? opportunity.lastStageChangeAt;
  const days = recap.firstCreatedAt
    ? calendarDaysBetween(
        localDate(new Date(recap.firstCreatedAt)),
        localDate(new Date(acceptedAt)),
      )
    : 0;
  const rows: [string, string][] = [
    ['Your search took', daysText(days)],
    ['Opportunities tracked', String(recap.opportunities)],
    ['Applications', String(recap.applications)],
    ['Interviews held', String(recap.interviewsHeld)],
    ['Offers', String(recap.offers)],
  ];
  if (recap.leads.length > 0) {
    rows.push(['Networking leads who helped', recap.leads.map((lead) => lead.name).join(', ')]);
  }
  return (
    <dl className={styles.recap}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface CelebrationProps {
  opportunity: Opportunity;
  // Which play this is: 1 for the first.
  number: number;
  onClose: () => void;
  today?: string;
}

// The win (FR-001 to FR-007b): full screen, the sun rising over the grid with confetti, and the
// words on a solid panel so they're always readable. With reduced motion nothing moves (CSS).
export function Celebration({ opportunity: o, number, onClose, today }: CelebrationProps) {
  const id = useId();
  const start = startSentence(o.offer?.startDate, today ?? localDate());

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      onClose();
    }
    keepFocusInside(event);
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.scene} aria-hidden="true" data-testid="celebration-scene">
        <div className={styles.sun} />
        <div className={styles.grid} />
        <div className={styles.confetti}>
          {CONFETTI.map((piece, i) => (
            <span
              key={i}
              style={
                {
                  '--x': piece.x,
                  '--delay': piece.delay,
                  '--spin': piece.spin,
                  '--color': piece.color,
                } as CSSProperties
              }
            />
          ))}
        </div>
      </div>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        className={styles.panel}
        onKeyDown={handleKeyDown}
      >
        <p className={styles.kicker}>Celebration #{number}</p>
        <h2 id={`${id}-title`} className={styles.title}>
          You got the job!
        </h2>
        <p className={styles.line}>{celebrationLine(o.id, number)}</p>
        <p className={styles.job}>
          <strong>{o.title}</strong> at <strong>{o.company}</strong>
        </p>
        {start && <p className={styles.start}>{start}</p>}
        <Recap opportunity={o} />
        <button type="button" className={styles.close} onClick={onClose} autoFocus>
          Close
        </button>
      </div>
    </div>
  );
}

import {
  celebratedText,
  localDate,
  startText,
  wrapUpItems,
  wrapUpOthers,
  wrapUpProgress,
  type Opportunity,
} from '@jot/shared';
import { Link } from 'react-router';
import { useAccepted } from '../../api/hooks';
import { formatCalendarDate } from '../../format';
import { useCelebrate } from './celebrate';
import styles from './TrophyCard.module.css';

const byLatestChange = (a: Opportunity, b: Opportunity) =>
  b.lastStageChangeAt.localeCompare(a.lastStageChangeAt);

// The accepted opportunity the overview leads with: the most recently accepted (FR-008).
export function latestAccepted(
  closed: readonly Opportunity[],
  newestFirst: readonly { id: string }[] | undefined,
): Opportunity | undefined {
  const accepted = closed.filter((o) => o.stage === 'ACCEPTED');
  const latest = newestFirst?.find((a) => accepted.some((o) => o.id === a.id));
  return accepted.find((o) => o.id === latest?.id) ?? [...accepted].sort(byLatestChange)[0];
}

// "Starting Dec 27, 2026, in 29 days", or "Started Dec 27, 2026" once the day has come.
export function startingText(startDate: string | undefined, today: string): string | undefined {
  const when = startText(startDate, today);
  if (!startDate || !when) {
    return undefined;
  }
  const date = formatCalendarDate(startDate);
  return when === 'started' ? `Started ${date}` : `Starting ${date}, ${when}`;
}

interface TrophyCardProps {
  open: readonly Opportunity[];
  closed: readonly Opportunity[];
  today?: string;
}

// The trophy card above the board once an offer is accepted (FR-008): the job, when it starts,
// how often it has been celebrated, and how far the wrap-up has got.
export function TrophyCard({ open, closed, today }: TrophyCardProps) {
  const { data } = useAccepted();
  const celebrate = useCelebrate();
  const o = latestAccepted(closed, data?.accepted);
  if (!o) {
    return null;
  }
  const acceptedAt = data?.accepted.find((a) => a.id === o.id)?.acceptedAt;
  const progress =
    data && acceptedAt
      ? wrapUpProgress(
          wrapUpItems(o),
          data.recap.leads,
          wrapUpOthers([...open, ...closed], acceptedAt),
        )
      : undefined;
  const starting = startingText(o.offer?.startDate, today ?? localDate());
  const path = `/opportunities/${encodeURIComponent(o.id)}`;

  return (
    <section className={styles.card} aria-labelledby="trophy-heading">
      <div className={styles.sun} aria-hidden="true" />
      <div className={styles.body}>
        <p className={styles.kicker}>Level complete</p>
        <h3 id="trophy-heading" className={styles.heading}>
          You got the job!
        </h3>
        <p className={styles.job}>
          <Link to={path}>
            {o.title} at {o.company}
          </Link>
        </p>
        {starting && <p>{starting}</p>}
        <ul className={styles.facts}>
          {(o.celebrationCount ?? 0) > 0 && (
            <li>Celebrated {celebratedText(o.celebrationCount ?? 0)}</li>
          )}
          {progress && (
            <li>
              <Link to={`${path}#wrap-up`}>
                Wrap-up: {progress.done} of {progress.total} done
              </Link>
            </li>
          )}
        </ul>
        <button type="button" className={styles.again} onClick={() => celebrate(o)}>
          Celebrate again
        </button>
      </div>
    </section>
  );
}

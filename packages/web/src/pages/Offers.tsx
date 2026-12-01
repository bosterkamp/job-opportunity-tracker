import {
  isOffer,
  localDate,
  offerOverall,
  respondByText,
  stageLabel,
  type OfferFields as Settings,
  type Opportunity,
} from '@jot/shared';
import { Link } from 'react-router';
import { combineQueries } from '../api/combineQueries';
import { useOfferFields, useOpportunities } from '../api/hooks';
import { QueryState } from '../components/QueryState';
import { ScoreBadge } from '../components/ScoreCell';
import {
  CompareBar,
  CompareCheckbox,
  useCompareSelection,
} from '../features/offers/compareSelection';
import { formatCalendarDate } from '../format';
import { formatOfferValue } from '../offerFormat';
import styles from './Offers.module.css';
import page from './Page.module.css';

// Every open opportunity with an offer, or in the Offer stage (feature 013). Once one is
// closed (declined, accepted or otherwise) it leaves this page for the Archive (owner,
// 2026-11-30). Tick two or three to compare them. The settings are loaded first, so each
// overall score is weighted by how much each detail counts (feature 014) from the start.
export function OffersPage() {
  const open = useOpportunities('OPEN');
  const settings = useOfferFields();
  const offers = open.data && settings.data ? open.data.filter(isOffer) : undefined;

  return (
    <>
      <h2>Offers</h2>
      <QueryState what="your offers" {...combineQueries([open, settings])} />
      {offers?.length === 0 && (
        <div className={page.empty}>
          <p>
            No open offers. Add one from an opportunity's page, or move one to the Offer stage.
            Closed ones are in the <Link to="/archive">Archive</Link>.
          </p>
        </div>
      )}
      {offers && offers.length > 0 && settings.data && (
        <OfferList offers={offers} settings={settings.data} />
      )}
      {offers && (
        <p>
          <Link to="/settings" className={page.secondaryLink}>
            Custom fields and what each detail counts are in Settings
          </Link>
        </p>
      )}
    </>
  );
}

function OfferList({ offers, settings }: { offers: Opportunity[]; settings: Settings }) {
  const selection = useCompareSelection();
  const today = localDate();

  return (
    <>
      <CompareBar selection={selection} />
      <ul className={styles.list} aria-label="Offers">
        {offers.map((o) => {
          const respondBy = respondByText(o.offer?.respondBy, today, o.status, (ymd) =>
            formatCalendarDate(ymd),
          );
          const overall = offerOverall(o.offerScores, settings.fields, settings.weights);
          return (
            <li key={o.id} className={styles.row}>
              <CompareCheckbox selection={selection} id={o.id} name={`${o.company}, ${o.title}`} />
              <div className={styles.who}>
                <Link to={`/opportunities/${o.id}`} className={styles.company}>
                  {o.company}
                </Link>
                <span>{o.title}</span>
              </div>
              <dl className={styles.facts}>
                <div>
                  <dt>Stage</dt>
                  <dd>{stageLabel(o.stage)}</dd>
                </div>
                {o.offer ? (
                  <>
                    <div>
                      <dt>Base salary</dt>
                      <dd>
                        {o.offer.baseSalary === undefined
                          ? 'Not entered'
                          : formatOfferValue('baseSalary', o.offer.baseSalary)}
                      </dd>
                    </div>
                    <div>
                      <dt>Overall</dt>
                      <dd>
                        {overall === undefined ? (
                          'Not scored'
                        ) : (
                          <ScoreBadge score={overall} overall />
                        )}
                      </dd>
                    </div>
                  </>
                ) : (
                  <div>
                    <dt>Offer</dt>
                    <dd>
                      No details yet ·{' '}
                      <Link to={`/opportunities/${o.id}/offer`} className={styles.inlineLink}>
                        Add offer
                      </Link>
                    </dd>
                  </div>
                )}
              </dl>
              {respondBy && (
                <p className={respondBy.warning ? page.due : page.muted}>{respondBy.text}</p>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

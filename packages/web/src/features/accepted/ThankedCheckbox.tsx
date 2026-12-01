import type { Lead } from '@jot/shared';
import { useState } from 'react';
import { useUpdateLead } from '../../api/hooks';
import { formatDate } from '../../format';
import styles from './WrapUp.module.css';

// What's been decided about thanking a lead (feature 015): nothing yet, thanked, or no thanks
// needed (owner, 2026-11-30). The last two are one decision; choosing one clears the other.
type Decision = 'undecided' | 'thanked' | 'noThanks';

const decided = (lead: Lead): Decision =>
  lead.thanked ? 'thanked' : lead.noThanksNeeded ? 'noThanks' : 'undecided';

// When it was decided, and "via Claude" when Claude marked it.
function when(mark: Lead['thanked']) {
  return (
    <>
      {mark && ` ${formatDate(mark.at)}`}
      {mark?.via === 'CLAUDE' && ' · via Claude'}
    </>
  );
}

// "Thanked" on a networking lead (feature 015), on the wrap-up checklist and the Leads page.
// A choice shows the moment it's made, until the save is done (by then the leads have reloaded
// with it) or has failed, and is saved on its own.
//
// On the checklist the box is labelled with the lead's name. Once ticked, the name is greyed and
// "Thanked" follows it with the date. Until then, "No thanks needed" records a decision not to
// thank them: greyed the same way, with the date and an Undo (owner, 2026-11-30). On the Leads
// page the box is labelled "Thanked", with the date or "No thanks needed" after it.
export function ThankedCheckbox({ lead, showName = false }: { lead: Lead; showName?: boolean }) {
  const update = useUpdateLead(lead.id);
  const [chosen, setChosen] = useState<Decision | null>(null);
  const decision = chosen ?? decided(lead);
  const thanked = decision === 'thanked';

  function choose(next: Decision, patch: { thanked?: boolean; noThanksNeeded?: boolean }) {
    setChosen(next);
    update.mutate(patch, { onSettled: () => setChosen(null) });
  }

  return (
    <>
      <label className={showName && decision !== 'undecided' ? styles.checkDone : styles.check}>
        <input
          type="checkbox"
          checked={thanked}
          aria-label={`Thanked ${lead.name}`}
          onChange={(event) =>
            choose(event.target.checked ? 'thanked' : 'undecided', {
              thanked: event.target.checked,
            })
          }
        />
        <span aria-hidden="true">{showName ? lead.name : 'Thanked'}</span>
      </label>
      {showName && thanked && <span className={styles.muted}>Thanked{when(lead.thanked)}</span>}
      {showName && decision === 'noThanks' && (
        <>
          <span className={styles.muted}>No thanks needed{when(lead.noThanksNeeded)}</span>
          <span className={styles.itemActions}>
            <button
              type="button"
              className={styles.textButton}
              aria-label={`Undo no thanks needed for ${lead.name}`}
              onClick={() => choose('undecided', { noThanksNeeded: false })}
            >
              Undo
            </button>
          </span>
        </>
      )}
      {showName && decision === 'undecided' && (
        <span className={styles.itemActions}>
          <button
            type="button"
            className={styles.textButton}
            aria-label={`No thanks needed for ${lead.name}`}
            onClick={() => choose('noThanks', { noThanksNeeded: true })}
          >
            No thanks needed
          </button>
        </span>
      )}
      {!showName && thanked && lead.thanked && (
        <span className={styles.muted}>
          {' ·'}
          {when(lead.thanked)}
        </span>
      )}
      {!showName && !thanked && lead.noThanksNeeded && (
        <span className={styles.muted}> · No thanks needed{when(lead.noThanksNeeded)}</span>
      )}
      {update.error && (
        <p role="alert" className={styles.error}>
          {update.error.message}
        </p>
      )}
    </>
  );
}

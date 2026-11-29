import type { Lead } from '@jot/shared';
import { useState } from 'react';
import { useUpdateLead } from '../../api/hooks';
import { formatDate } from '../../format';
import styles from './WrapUp.module.css';

// "Thanked" on a networking lead (feature 015), on the wrap-up checklist and the Leads page.
// It shows the change the moment it's clicked, until the save is done (by then the leads have
// reloaded with it) or has failed, and saves it on its own.
export function ThankedCheckbox({ lead, showName = false }: { lead: Lead; showName?: boolean }) {
  const update = useUpdateLead(lead.id);
  const [clicked, setClicked] = useState<boolean | null>(null);
  const checked = clicked ?? Boolean(lead.thanked);
  return (
    <>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={checked}
          aria-label={`Thanked ${lead.name}`}
          onChange={(event) => {
            const value = event.target.checked;
            setClicked(value);
            update.mutate({ thanked: value }, { onSettled: () => setClicked(null) });
          }}
        />
        <span aria-hidden="true">
          {showName && <>{lead.name} · </>}
          Thanked
        </span>
      </label>
      {lead.thanked && checked && (
        <span className={styles.muted}>
          {` · ${formatDate(lead.thanked.at)}`}
          {lead.thanked.via === 'CLAUDE' && ' · via Claude'}
        </span>
      )}
      {update.error && (
        <p role="alert" className={styles.error}>
          {update.error.message}
        </p>
      )}
    </>
  );
}

import {
  acceptedAt,
  MAX_WRAP_UP_ITEM_NAME,
  MAX_WRAP_UP_ITEMS,
  stageLabel,
  wrapUpItems,
  wrapUpOthers,
  wrapUpOutcome,
  wrapUpProgress,
  type LeadWithOpportunities,
  type Opportunity,
  type OpportunityWithHistory,
  type WrapUpItem,
} from '@jot/shared';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Link, useLocation } from 'react-router';
import { useLeads, useOpportunities } from '../../api/hooks';
import dialog from '../../components/Dialog.module.css';
import { keepFocusInside } from '../../components/focusTrap';
import { ThankedCheckbox } from './ThankedCheckbox';
import { useCloseOthers, useWrapUpItems, type CloseFailure } from './useWrapUp';
import styles from './WrapUp.module.css';

const newItemId = () => `item-${Math.random().toString(36).slice(2, 10)}`;

// "Wrap up your search" on an accepted opportunity (FR-013 to FR-019): close the rest of the
// search, thank the people who helped, and tick off what's left before the start date.
export function WrapUp({ opportunity: o }: { opportunity: OpportunityWithHistory }) {
  const { hash } = useLocation();
  const sectionRef = useRef<HTMLElement>(null);
  // The trophy card links here (#wrap-up); the page loads after the browser looked for it.
  // Stryker disable ArrayDeclaration: the page opens with its hash; it doesn't change while open
  useEffect(() => {
    if (hash === '#wrap-up') {
      sectionRef.current?.scrollIntoView();
    }
  }, [hash]);
  // Stryker restore ArrayDeclaration
  const open = useOpportunities('OPEN');
  const closed = useOpportunities('CLOSED');
  const { data: allLeads } = useLeads();
  const at = acceptedAt(o.history) ?? o.lastStageChangeAt;
  const others =
    open.data && closed.data ? wrapUpOthers([...open.data, ...closed.data], at) : undefined;
  // Every networking lead, linked to an opportunity or not (FR-015, 2026-11-30).
  const leads = allLeads;
  const items = wrapUpItems(o);
  const progress =
    others && leads ? wrapUpProgress(items, leads, others) : wrapUpProgress(items, [], []);

  return (
    <section
      ref={sectionRef}
      id="wrap-up"
      aria-labelledby="wrap-up-heading"
      className={styles.wrapUp}
    >
      <div className={styles.header}>
        <h3 id="wrap-up-heading">Wrap up your search</h3>
        <p className={styles.progress} aria-live="polite">
          {progress.done} of {progress.total} done
        </p>
        {/* The same progress, drawn; the text above is what's read out. */}
        <span className={styles.bar} aria-hidden="true">
          <span
            className={styles.fill}
            style={{ width: `${progress.total ? (100 * progress.done) / progress.total : 0}%` }}
          />
        </span>
      </div>
      <Others accepted={o} others={others} />
      <Leads leads={leads} />
      <Items opportunity={o} />
    </section>
  );
}

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div className={styles.part} role="group" aria-labelledby={id}>
      <h4 id={id}>{title}</h4>
      {children}
    </div>
  );
}

function Others({ accepted, others }: { accepted: Opportunity; others?: Opportunity[] }) {
  const id = useId();
  const stillOpen = others?.filter((o) => o.status === 'OPEN') ?? [];
  // None start ticked: the owner picks which to close (2026-11-30).
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [failures, setFailures] = useState<CloseFailure[]>([]);
  const closeOthers = useCloseOthers(accepted);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected = stillOpen.filter((o) => ticked.has(o.id));

  function toggle(otherId: string, checked: boolean) {
    setTicked((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(otherId);
      } else {
        next.delete(otherId);
      }
      return next;
    });
  }

  async function closeSelected() {
    setFailures(await closeOthers(selected));
    setConfirming(false);
    triggerRef.current?.focus();
  }

  return (
    <Part id={`${id}-others`} title="Close the rest of your search">
      {others === undefined ? (
        <p className={styles.muted}>Loading…</p>
      ) : others.length === 0 ? (
        <p className={styles.muted}>Nothing left open</p>
      ) : (
        <ul className={styles.list}>
          {others.map((o) =>
            o.status === 'OPEN' ? (
              <li key={o.id}>
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={ticked.has(o.id)}
                    onChange={(event) => toggle(o.id, event.target.checked)}
                  />
                  <span>
                    {o.company}, {o.title}
                    <span className={styles.muted}> · becomes {stageLabel(wrapUpOutcome(o))}</span>
                  </span>
                </label>
              </li>
            ) : (
              <li key={o.id} className={styles.done}>
                <Link to={`/opportunities/${encodeURIComponent(o.id)}`}>{o.company}</Link>
                <span className={styles.muted}> · {stageLabel(o.stage)}</span>
              </li>
            ),
          )}
        </ul>
      )}
      {stillOpen.length > 0 && (
        <button
          ref={triggerRef}
          type="button"
          className={styles.primary}
          disabled={selected.length === 0}
          onClick={() => setConfirming(true)}
        >
          Close selected
        </button>
      )}
      {failures.length > 0 && (
        <div role="alert" className={styles.error}>
          {failures.map((failure) => (
            <p key={failure.company}>
              Couldn&apos;t close {failure.company}: {failure.message}
            </p>
          ))}
        </div>
      )}
      {confirming && (
        <ConfirmClose
          others={selected}
          onConfirm={closeSelected}
          onCancel={() => {
            setConfirming(false);
            triggerRef.current?.focus();
          }}
        />
      )}
    </Part>
  );
}

function ConfirmClose({
  others,
  onConfirm,
  onCancel,
}: {
  others: Opportunity[];
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}) {
  const id = useId();
  const [closing, setClosing] = useState(false);
  const count = others.length === 1 ? '1 opportunity' : `${others.length} opportunities`;

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape' && !closing) {
      onCancel();
    }
    keepFocusInside(event);
  }

  return (
    <>
      <div className={dialog.backdrop} onClick={onCancel} aria-hidden="true" />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        className={dialog.panel}
        onKeyDown={handleKeyDown}
      >
        <h3 id={`${id}-title`} className={dialog.title}>
          Close {count}?
        </h3>
        <ul className={styles.confirmList}>
          {others.map((o) => (
            <li key={o.id}>
              {o.company} becomes {stageLabel(wrapUpOutcome(o))}
            </li>
          ))}
        </ul>
        <div className={dialog.actions}>
          <button
            type="button"
            className={dialog.primary}
            autoFocus
            disabled={closing}
            onClick={() => {
              setClosing(true);
              void onConfirm();
            }}
          >
            {closing ? 'Closing…' : `Close ${count}`}
          </button>
          <button type="button" className={dialog.secondary} onClick={onCancel} disabled={closing}>
            Cancel
          </button>
        </div>
      </div>
    </>
  );
}

function Leads({ leads }: { leads?: LeadWithOpportunities[] }) {
  const id = useId();
  return (
    <Part id={`${id}-leads`} title="Thank the people who helped">
      {leads === undefined ? (
        <p className={styles.muted}>Loading…</p>
      ) : leads.length === 0 ? (
        <p className={styles.muted}>No networking leads to thank</p>
      ) : (
        <ul className={styles.list}>
          {leads.map((lead) => (
            <li key={lead.id}>
              <ThankedCheckbox lead={lead} showName />
            </li>
          ))}
        </ul>
      )}
    </Part>
  );
}

function Items({ opportunity }: { opportunity: OpportunityWithHistory }) {
  const id = useId();
  const items = wrapUpItems(opportunity);
  const { change, error } = useWrapUpItems(opportunity);
  const [name, setName] = useState('');
  const full = items.length >= MAX_WRAP_UP_ITEMS;

  function add(event: FormEvent) {
    // Stryker disable next-line all: the browser has nowhere to send the form, and Add is disabled while the name is blank or the list full
    event.preventDefault();
    const trimmed = name.trim();
    // Stryker disable next-line all: Add is disabled then, so the form can't be sent
    if (!trimmed || full) {
      return;
    }
    setName('');
    void change((current) => [...current, { id: newItemId(), name: trimmed, done: false }]);
  }

  return (
    <Part id={`${id}-items`} title="Before you start">
      {items.length > 0 && (
        <ul className={styles.list}>
          {items.map((item) => (
            <ItemRow key={item.id} item={item} change={change} />
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <form className={styles.addForm} onSubmit={add}>
        <label htmlFor={`${id}-new`}>Add an item</label>
        <div className={styles.addRow}>
          <input
            id={`${id}-new`}
            className={dialog.input}
            value={name}
            maxLength={MAX_WRAP_UP_ITEM_NAME}
            disabled={full}
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className={styles.button} disabled={full || !name.trim()}>
            Add
          </button>
        </div>
        {full && <p className={styles.muted}>You can have at most {MAX_WRAP_UP_ITEMS} items</p>}
      </form>
    </Part>
  );
}

type Change = ReturnType<typeof useWrapUpItems>['change'];

function ItemRow({ item, change }: { item: WrapUpItem; change: Change }) {
  const id = useId();
  const [mode, setMode] = useState<'view' | 'rename' | 'remove'>('view');
  const [name, setName] = useState(item.name);
  // A tick shows the moment it's clicked, until the save is done or put back.
  const [clicked, setClicked] = useState<boolean | null>(null);
  const done = clicked ?? item.done;

  const update = (fields: Partial<WrapUpItem>) =>
    change((items) => items.map((i) => (i.id === item.id ? { ...i, ...fields } : i)));

  if (mode === 'rename') {
    return (
      <li>
        <form
          className={styles.addRow}
          onSubmit={(event) => {
            // Stryker disable next-line all: the browser has nowhere to send the form
            event.preventDefault();
            // Stryker disable next-line all: Save is disabled while the name is blank
            if (name.trim()) {
              void update({ name: name.trim() });
              setMode('view');
            }
          }}
        >
          <label htmlFor={`${id}-name`} className={styles.visuallyHidden}>
            New name for {item.name}
          </label>
          <input
            id={`${id}-name`}
            className={dialog.input}
            value={name}
            maxLength={MAX_WRAP_UP_ITEM_NAME}
            autoFocus
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className={styles.button} disabled={!name.trim()}>
            Save
          </button>
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              setName(item.name);
              setMode('view');
            }}
          >
            Cancel
          </button>
        </form>
      </li>
    );
  }

  // Once ticked, an item is greyed and can't be renamed or removed; unticking brings them back
  // (owner, 2026-11-30).
  return (
    <li className={styles.itemRow}>
      <label className={done ? styles.checkDone : styles.check}>
        <input
          type="checkbox"
          checked={done}
          onChange={(event) => {
            const value = event.target.checked;
            // Stryker disable next-line CallExpression: in the test DOM the save's own early display renders first; a browser needs this (the end-to-end test's check() fails without it)
            setClicked(value);
            void update({ done: value }).then(() => setClicked(null));
          }}
        />
        <span>{item.name}</span>
      </label>
      {item.doneVia === 'CLAUDE' && <span className={styles.muted}>via Claude</span>}
      {done ? null : mode === 'remove' ? (
        <span className={styles.confirm} role="group" aria-label={`Remove ${item.name}?`}>
          <span>Remove {item.name}?</span>
          <button
            type="button"
            className={styles.button}
            autoFocus
            onClick={() => void change((items) => items.filter((i) => i.id !== item.id))}
          >
            Remove
          </button>
          <button type="button" className={styles.button} onClick={() => setMode('view')}>
            Keep
          </button>
        </span>
      ) : (
        <span className={styles.itemActions}>
          <button
            type="button"
            className={styles.textButton}
            aria-label={`Rename ${item.name}`}
            onClick={() => setMode('rename')}
          >
            Rename
          </button>
          <button
            type="button"
            className={styles.textButton}
            aria-label={`Remove ${item.name}`}
            onClick={() => setMode('remove')}
          >
            Remove
          </button>
        </span>
      )}
    </li>
  );
}

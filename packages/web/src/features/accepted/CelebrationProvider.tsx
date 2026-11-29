import type { Opportunity } from '@jot/shared';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { useOpportunities, useRecordCelebration } from '../../api/hooks';
import { Celebration } from './Celebration';
import { CelebrationContext } from './celebrate';
import styles from './CelebrationProvider.module.css';

interface Playing {
  opportunity: Opportunity;
  number: number;
}

// Holds the celebration (feature 015, research §6). It plays straight after a move to Accepted
// in the web app, from "Celebrate again" as often as the owner likes, and once, when the closed
// list loads (the overview, the Archive, an accepted opportunity's page), for an acceptance made
// elsewhere (through Claude) that hasn't been celebrated yet. Every play is counted on the
// server; a play that can't be saved still plays, and is saved when the device is back online.
export function CelebrationProvider({ children }: { children: ReactNode }) {
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const { mutate: record } = useRecordCelebration();
  // The closed list the overview, the Archive and the checklist load; watched here, not
  // loaded again.
  const { data: closed } = useOpportunities('CLOSED', { fetch: false });
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Played in this visit, so a list reloaded before the play is saved doesn't play it twice.
  const played = useRef(new Set<string>());
  const unsaved = useRef<string[]>([]);
  const returnFocus = useRef<HTMLElement | null>(null);

  const save = useCallback(
    (id: string) =>
      record(id, {
        onSuccess: (saved) =>
          setPlaying((current) =>
            current?.opportunity.id === saved.id && saved.celebrationCount
              ? { ...current, number: saved.celebrationCount }
              : current,
          ),
        onError: () => unsaved.current.push(id),
      }),
    // Stryker disable next-line ArrayDeclaration: the mutation's function doesn't change
    [record],
  );

  const celebrate = useCallback(
    (opportunity: Opportunity) => {
      played.current.add(opportunity.id);
      returnFocus.current = document.activeElement as HTMLElement | null;
      setPlaying({ opportunity, number: (opportunity.celebrationCount ?? 0) + 1 });
      setAnnouncement(`You got the job! ${opportunity.title} at ${opportunity.company}.`);
      save(opportunity.id);
    },
    // Stryker disable next-line ArrayDeclaration: save doesn't change
    [save],
  );

  // Acceptances not yet celebrated: the most recent one plays once, and none of the others
  // play in this visit.
  useEffect(() => {
    if (playing || !closed) {
      return;
    }
    const waiting = closed
      // The server removes the flag when an opportunity leaves Accepted.
      .filter((o) => o.celebrationPending && !played.current.has(o.id))
      .sort((a, b) => b.lastStageChangeAt.localeCompare(a.lastStageChangeAt));
    for (const o of waiting) {
      played.current.add(o.id);
    }
    if (waiting[0]) {
      celebrate(waiting[0]);
    }
  }, [closed, playing, celebrate]);

  useEffect(() => {
    const retry = () => unsaved.current.splice(0).forEach(save);
    window.addEventListener('online', retry);
    // Stryker disable next-line ArrowFunction: removing the listener when the app closes changes nothing the owner sees
    return () => window.removeEventListener('online', retry);
    // Stryker disable next-line ArrayDeclaration: save doesn't change
  }, [save]);

  function close(id: string) {
    const path = `/opportunities/${encodeURIComponent(id)}`;
    setPlaying(null);
    setAnnouncement('');
    // The owner ends up on the accepted opportunity's page (FR-001).
    if (pathname === path) {
      returnFocus.current?.focus();
    } else {
      void navigate(path);
    }
  }

  return (
    <CelebrationContext.Provider value={celebrate}>
      {children}
      {/* A polite live region, there before the play, so the news is read out (FR-006). */}
      <div aria-live="polite" className={styles.visuallyHidden} data-testid="celebration-news">
        {announcement}
      </div>
      {playing &&
        createPortal(
          <Celebration
            opportunity={playing.opportunity}
            number={playing.number}
            onClose={() => close(playing.opportunity.id)}
          />,
          document.body,
        )}
    </CelebrationContext.Provider>
  );
}

import {
  OpportunitySchema,
  OpportunityWithHistorySchema,
  wrapUpItems,
  wrapUpOutcome,
  wrapUpVersion,
  type Opportunity,
  type OpportunityWithHistory,
  type WrapUpItem,
} from '@jot/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApiClient } from '../../api/ApiClientProvider';
import { ApiError } from '../../api/client';
import { queryKeys } from '../../api/hooks';

type Items = readonly WrapUpItem[];

// Saves the start-date items (feature 015). Each change shows straight away, and saves go one
// at a time, each from the version the last one returned, so quick ticks don't refuse each
// other as stale. A conflict (a change from another device) reloads the opportunity.
export function useWrapUpItems(o: OpportunityWithHistory) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const saved = useRef({ items: wrapUpItems(o), version: wrapUpVersion(o) });
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [error, setError] = useState<string | null>(null);

  // A newer checklist from elsewhere (a reload) replaces what this page last saved. Not the
  // same version: that's this page's own change, shown before it's saved.
  useEffect(() => {
    // Stryker disable next-line ConditionalExpression,EqualityOperator: taking the same version again changes nothing a later save sends: a save in flight already read it, and a failed one puts it back
    if (wrapUpVersion(o) > saved.current.version) {
      saved.current = { items: wrapUpItems(o), version: wrapUpVersion(o) };
    }
  }, [o]);

  const show = useCallback(
    (wrapUp: Opportunity['wrapUp']) =>
      queryClient.setQueryData<OpportunityWithHistory>(queryKeys.detail(o.id), (old) =>
        old ? { ...old, wrapUp } : old,
      ),
    // Stryker disable next-line ArrayDeclaration: the client and the id don't change while the checklist is open
    [queryClient, o.id],
  );

  const change = useCallback(
    // Resolves once the change is saved, or has failed and been put back.
    (edit: (items: Items) => Items): Promise<void> => {
      const run = queue.current
        .catch(() => undefined)
        .then(async () => {
          const { items, version } = saved.current;
          const next = edit(items);
          show({ items: [...next], version });
          try {
            const updated = await api.request(
              'PATCH',
              `/opportunities/${encodeURIComponent(o.id)}/wrap-up`,
              {
                body: {
                  items: next.map(({ id, name, done }) => ({ id, name, done })),
                  expectedVersion: version,
                },
                schema: OpportunitySchema,
              },
            );
            saved.current = { items: wrapUpItems(updated), version: wrapUpVersion(updated) };
            show(updated.wrapUp);
            setError(null);
            await queryClient.invalidateQueries({ queryKey: queryKeys.lists });
          } catch (failure) {
            setError((failure as Error).message);
            show({ items: [...items], version });
            if (failure instanceof ApiError && failure.status === 409) {
              await queryClient.invalidateQueries({ queryKey: queryKeys.detail(o.id) });
            }
          }
        });
      queue.current = run;
      return run;
    },
    // Stryker disable next-line ArrayDeclaration: none of these change while the checklist is open
    [api, queryClient, o.id, show],
  );

  return { change, error };
}

export interface CloseFailure {
  company: string;
  message: string;
}

// Closes the other opportunities the owner picked, each by an ordinary stage change with its
// own conflict check (research §8). Resolves with the ones that couldn't be closed.
export function useCloseOthers(accepted: { company: string }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useCallback(
    async (others: readonly Opportunity[]): Promise<CloseFailure[]> => {
      const results = await Promise.allSettled(
        others.map((o) =>
          api.request('POST', `/opportunities/${encodeURIComponent(o.id)}/stage-changes`, {
            body: {
              toStage: wrapUpOutcome(o),
              note: `Closed after accepting the offer from ${accepted.company}`,
              expectedChangeCount: o.changeCount,
            },
            schema: OpportunityWithHistorySchema,
          }),
        ),
      );
      // Stryker disable next-line ObjectLiteral: reloading everything would reload these too
      await queryClient.invalidateQueries({ queryKey: queryKeys.lists });
      // Stryker disable next-line ObjectLiteral: reloading everything would reload these too
      await queryClient.invalidateQueries({ queryKey: queryKeys.details });
      return results.flatMap((result, i) =>
        result.status === 'rejected'
          ? [
              {
                company: (others[i] as Opportunity).company,
                message: (result.reason as Error).message,
              },
            ]
          : [],
      );
    },
    // Stryker disable next-line ArrayDeclaration: none of these change while the checklist is open
    [api, queryClient, accepted.company],
  );
}

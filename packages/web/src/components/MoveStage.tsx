import type { Opportunity } from '@jot/shared';
import { ApiError } from '../api/client';
import { CHANGED_ELSEWHERE_MESSAGE, useChangeStage } from '../api/hooks';
import { useCelebrate } from '../features/accepted/celebrate';
import { MoveStageMenu } from './MoveStageMenu';

// "Move to…" for one opportunity, saved through the API. A move to Accepted plays the
// celebration (feature 015).
export function MoveStage({ opportunity, label }: { opportunity: Opportunity; label?: string }) {
  const changeStage = useChangeStage(opportunity.id);
  const celebrate = useCelebrate();

  return (
    <MoveStageMenu
      currentStage={opportunity.stage}
      label={label}
      onMove={(move) =>
        changeStage
          .mutateAsync({ ...move, expectedChangeCount: opportunity.changeCount })
          .then((updated) => {
            if (updated.stage === 'ACCEPTED') {
              celebrate(updated);
            }
          })
          // Failures here are always Errors: an ApiError from the server or a schema error.
          .catch((error: Error) => {
            throw new Error(
              error instanceof ApiError && error.status === 409
                ? CHANGED_ELSEWHERE_MESSAGE
                : error.message,
            );
          })
      }
    />
  );
}

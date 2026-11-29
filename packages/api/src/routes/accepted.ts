import {
  ACCEPTED_MESSAGES,
  markWrapUpItems,
  searchRecap,
  wrapUpItems,
  WrapUpPatchSchema,
  type Accepted,
} from '@jot/shared';
import { ApiError, json } from '../http.js';
import type { OpportunityRepo } from '../repo/opportunityRepo.js';
import type { RecapRepo } from '../repo/recapRepo.js';
import type { Route } from '../router.js';
import type { OpportunityRouteDeps } from './opportunities.js';

// Accepting an offer, the win (feature 015): the accepted list with the search recap, a play
// of the celebration, and the wrap-up checklist's start-date items.

export interface AcceptedRouteDeps extends OpportunityRouteDeps {
  recapRepo: RecapRepo;
}

// The opportunity, which must be Accepted.
async function loadAccepted(repo: OpportunityRepo, id: string, message: string) {
  const current = await repo.getWithHistory(id);
  if (!current) {
    throw new ApiError('NOT_FOUND', 'Opportunity not found');
  }
  if (current.stage !== 'ACCEPTED') {
    throw new ApiError('NOT_ACCEPTED', message);
  }
  return current;
}

export function acceptedRoutes({ repo, recapRepo, now, via }: AcceptedRouteDeps): Route[] {
  return [
    {
      method: 'GET',
      path: '/accepted',
      async handle() {
        const { opportunities, leads } = await recapRepo.read();
        const accepted: Accepted['accepted'] = opportunities
          .filter((o) => o.stage === 'ACCEPTED' && o.acceptedAt)
          .map(({ id, company, title, acceptedAt, startDate }) => ({
            id,
            company,
            title,
            acceptedAt: acceptedAt as string,
            ...(startDate && { startDate }),
          }))
          .sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt) || b.id.localeCompare(a.id));
        return json(200, { accepted, recap: searchRecap(opportunities, leads, now()) });
      },
    },
    {
      method: 'POST',
      path: '/opportunities/:id/celebrations',
      async handle({ params }) {
        const id = params.id as string;
        await loadAccepted(repo, id, ACCEPTED_MESSAGES.NOT_ACCEPTED_CELEBRATION);
        const updated = await repo.recordCelebration(id);
        // It left Accepted since it was read.
        if (!updated) {
          throw new ApiError('NOT_ACCEPTED', ACCEPTED_MESSAGES.NOT_ACCEPTED_CELEBRATION);
        }
        return json(200, updated);
      },
    },
    {
      method: 'PATCH',
      path: '/opportunities/:id/wrap-up',
      async handle({ params, body }) {
        const id = params.id as string;
        const input = WrapUpPatchSchema.parse(body);
        const current = await loadAccepted(repo, id, ACCEPTED_MESSAGES.NOT_ACCEPTED_WRAP_UP);
        // A stale version is refused by the save's own condition, which also covers two saves
        // racing each other.
        const items = markWrapUpItems(wrapUpItems(current), input.items, via);
        return json(
          200,
          await repo.saveWrapUp(
            id,
            { items, version: input.expectedVersion + 1 },
            input.expectedVersion,
          ),
        );
      },
    },
  ];
}

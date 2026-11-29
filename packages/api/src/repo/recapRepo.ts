import { ScanCommand, type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { acceptedAt, type RecapOpportunity, type Stage } from '@jot/shared';
import { isLeadItem, isOpportunityItem, isStageChangeItem } from './keys.js';
import type { Item } from './query.js';
import type { RepoOptions } from './opportunityRepo.js';

// What the search recap and the accepted list need (feature 015, research §4): every
// opportunity with the stages its history reached, and every lead's name.
export interface RecapEntry extends RecapOpportunity {
  id: string;
  company: string;
  title: string;
  stage: Stage;
  startDate?: string;
  // The date of its latest change to Accepted, when it has one.
  acceptedAt?: string;
}

export interface RecapData {
  opportunities: RecapEntry[];
  leads: { id: string; name: string; thanked: boolean }[];
}

export interface RecapRepo {
  read(): Promise<RecapData>;
}

// Every attribute the recap reads, through placeholder names: several are reserved words.
const ATTRIBUTES = [
  'PK',
  'SK',
  'id',
  'company',
  'title',
  'stage',
  'createdAt',
  'leadId',
  'offer',
  'interviewCount',
  'interviewTimes',
  'toStage',
  'changedAt',
  'name',
  'thanked',
];
const NAMES = Object.fromEntries(ATTRIBUTES.map((attribute, i) => [`#a${i}`, attribute]));
const PROJECTION = Object.keys(NAMES).join(', ');

type Change = { toStage: Stage; changedAt: string };

export function createRecapRepo(
  client: DynamoDBDocumentClient,
  tableName: string,
  { pageSize }: RepoOptions = {},
): RecapRepo {
  // One person's data is a few hundred items, so one paged Scan reads it all (plan.md,
  // Complexity Tracking).
  async function scanAll(): Promise<Item[]> {
    const items: Item[] = [];
    let startKey: Item | undefined;
    do {
      const page = await client.send(
        new ScanCommand({
          TableName: tableName,
          ProjectionExpression: PROJECTION,
          ExpressionAttributeNames: NAMES,
          Limit: pageSize,
          ExclusiveStartKey: startKey,
        }),
      );
      items.push(...(page.Items ?? []));
      startKey = page.LastEvaluatedKey;
    } while (startKey);
    return items;
  }

  return {
    async read() {
      const items = await scanAll();
      const changes = new Map<string, Change[]>();
      // Stryker disable next-line MethodExpression: the partition's other items have no toStage, so they'd add no stage
      for (const item of items.filter(isStageChangeItem)) {
        const list = changes.get(item.PK as string) ?? [];
        list.push(item as unknown as Change);
        changes.set(item.PK as string, list);
      }
      const opportunities = items.filter(isOpportunityItem).map((item): RecapEntry => {
        const history = changes.get(item.PK as string) ?? [];
        const offer = item.offer as { startDate?: string } | undefined;
        const at = acceptedAt(history);
        return {
          id: item.id as string,
          company: item.company as string,
          title: item.title as string,
          stage: item.stage as Stage,
          createdAt: item.createdAt as string,
          stages: history.map((change) => change.toStage),
          ...(typeof item.leadId === 'string' && { leadId: item.leadId }),
          ...(offer && { offer }),
          ...(offer?.startDate && { startDate: offer.startDate }),
          ...(typeof item.interviewCount === 'number' && { interviewCount: item.interviewCount }),
          ...(item.interviewTimes !== undefined && {
            interviewTimes: Object.values(item.interviewTimes as Record<string, string>),
          }),
          ...(at && { acceptedAt: at }),
        };
      });
      const leads = items.filter(isLeadItem).map((item) => ({
        id: item.id as string,
        name: item.name as string,
        thanked: item.thanked !== undefined,
      }));
      return { opportunities, leads };
    },
  };
}

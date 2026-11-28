import { toHandler } from '@/server/http/route';
import { listItemsRoute } from '@/server/routes/v1-routes';

export const GET = toHandler(listItemsRoute);

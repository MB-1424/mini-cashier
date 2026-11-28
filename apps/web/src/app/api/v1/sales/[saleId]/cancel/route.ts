import { toHandler } from '@/server/http/route';
import { cancelSaleRoute } from '@/server/routes/v1-routes';

export const POST = toHandler(cancelSaleRoute);

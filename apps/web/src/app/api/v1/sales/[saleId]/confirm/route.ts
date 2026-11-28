import { toHandler } from '@/server/http/route';
import { confirmSaleRoute } from '@/server/routes/v1-routes';

export const POST = toHandler(confirmSaleRoute);

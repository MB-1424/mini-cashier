import { toHandler } from '@/server/http/route';
import { createSaleRoute } from '@/server/routes/v1-routes';

export const POST = toHandler(createSaleRoute);

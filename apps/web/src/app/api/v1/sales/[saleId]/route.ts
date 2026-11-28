import { toHandler } from '@/server/http/route';
import { getSaleRoute } from '@/server/routes/v1-routes';

export const GET = toHandler(getSaleRoute);

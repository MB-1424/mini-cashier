import { toHandler } from '@/server/http/route';
import { benchSetupRoute } from '@/server/routes/bench-routes';

export const POST = toHandler(benchSetupRoute);

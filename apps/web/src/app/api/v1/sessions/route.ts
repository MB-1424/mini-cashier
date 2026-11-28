import { toHandler } from '@/server/http/route';
import { signInRoute } from '@/server/routes/v1-routes';

export const POST = toHandler(signInRoute);

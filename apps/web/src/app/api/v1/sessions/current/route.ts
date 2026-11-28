import { toHandler } from '@/server/http/route';
import { signOutRoute } from '@/server/routes/v1-routes';

export const DELETE = toHandler(signOutRoute);

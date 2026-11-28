import { toHandler } from '@/server/http/route';
import { enrolDeviceRoute } from '@/server/routes/v1-routes';

export const POST = toHandler(enrolDeviceRoute);

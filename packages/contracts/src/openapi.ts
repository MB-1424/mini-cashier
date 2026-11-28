import { z } from 'zod';
import {
  confirmSaleRequest,
  createSaleRequest,
  enrolDeviceRequest,
  enrolDeviceResponse,
  issuedDocument,
  itemListResponse,
  problem,
  sale,
  signInRequest,
  signInResponse,
} from './schemas.ts';

// Builds the OpenAPI document of /api/v1 from the Zod schemas (API-8): one source.

const components = {
  EnrolDeviceRequest: enrolDeviceRequest,
  EnrolDeviceResponse: enrolDeviceResponse,
  SignInRequest: signInRequest,
  SignInResponse: signInResponse,
  ItemListResponse: itemListResponse,
  CreateSaleRequest: createSaleRequest,
  Sale: sale,
  ConfirmSaleRequest: confirmSaleRequest,
  IssuedDocument: issuedDocument,
  Problem: problem,
} as const;

type ComponentName = keyof typeof components;

const ref = (name: ComponentName) => ({ $ref: `#/components/schemas/${name}` });
const json = (name: ComponentName) => ({ content: { 'application/json': { schema: ref(name) } } });
const problemReply = (description: string) => ({
  description,
  content: { 'application/problem+json': { schema: ref('Problem') } },
});

const deviceToken = {
  name: 'X-Device-Token',
  in: 'header',
  required: true,
  schema: { type: 'string' },
};
const idempotencyKey = {
  name: 'Idempotency-Key',
  in: 'header',
  required: true,
  description: 'A UUID made once per user action and reused on every retry (outcome O4).',
  schema: { type: 'string', format: 'uuid' },
};
const saleId = {
  name: 'saleId',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};
const cashier = [{ deviceToken: [], session: [] }];
const failures = { default: problemReply('A problem (see the error catalogue)') };

const paths = {
  '/devices/enrol': {
    post: {
      summary: 'Enrol a handheld with a one-time code',
      parameters: [idempotencyKey],
      requestBody: { required: true, ...json('EnrolDeviceRequest') },
      responses: {
        '201': { description: 'Enrolled', ...json('EnrolDeviceResponse') },
        ...failures,
      },
    },
  },
  '/sessions': {
    post: {
      summary: 'Sign a cashier in on this device',
      parameters: [deviceToken, idempotencyKey],
      requestBody: { required: true, ...json('SignInRequest') },
      responses: { '201': { description: 'Signed in', ...json('SignInResponse') }, ...failures },
    },
  },
  '/sessions/current': {
    delete: {
      summary: 'Sign the cashier out',
      security: cashier,
      responses: { '204': { description: 'Signed out' }, ...failures },
    },
  },
  '/items': {
    get: {
      summary: 'Items for sale, with their shelf prices',
      security: cashier,
      responses: { '200': { description: 'Items', ...json('ItemListResponse') }, ...failures },
    },
  },
  '/sales': {
    post: {
      summary: 'Create a sale; the server prices it (outcome O1)',
      security: cashier,
      parameters: [idempotencyKey],
      requestBody: { required: true, ...json('CreateSaleRequest') },
      responses: { '201': { description: 'Created', ...json('Sale') }, ...failures },
    },
  },
  '/sales/{saleId}': {
    get: {
      summary: 'One sale',
      security: cashier,
      parameters: [saleId],
      responses: { '200': { description: 'The sale', ...json('Sale') }, ...failures },
    },
  },
  '/sales/{saleId}/confirm': {
    post: {
      summary: 'Pay the sale and issue its invoice',
      security: cashier,
      parameters: [saleId, idempotencyKey],
      requestBody: { required: true, ...json('ConfirmSaleRequest') },
      responses: { '201': { description: 'Issued', ...json('IssuedDocument') }, ...failures },
    },
  },
  '/sales/{saleId}/cancel': {
    post: {
      summary: 'Cancel an open sale',
      security: cashier,
      parameters: [saleId, idempotencyKey],
      responses: { '200': { description: 'Cancelled', ...json('Sale') }, ...failures },
    },
  },
};

/** The OpenAPI 3.1 document, with stable key order. */
export function buildOpenApi(): unknown {
  return {
    openapi: '3.1.0',
    info: { title: 'Mini Cashier API', version: '1' },
    servers: [{ url: '/api/v1' }],
    paths,
    components: {
      securitySchemes: {
        deviceToken: { type: 'apiKey', in: 'header', name: 'X-Device-Token' },
        session: { type: 'http', scheme: 'bearer' },
      },
      schemas: Object.fromEntries(
        Object.entries(components).map(([name, schema]) => [
          name,
          z.toJSONSchema(schema, { target: 'draft-2020-12', io: 'input', unrepresentable: 'any' }),
        ]),
      ),
    },
  };
}

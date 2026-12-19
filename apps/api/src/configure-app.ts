import { type INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { sdkCors } from './sdk/sdk-cors.js';

/** API-wide setup shared by `main.ts` and the e2e tests. */
export function configureApp(app: INestApplication): void {
  // Every route lives under /api, which is also what the web dev-server proxies.
  app.setGlobalPrefix('api');
  // Validates parameters that declare a `schema` (Zod here) and passes the rest through.
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  // Apps call the SDK routes from their own sites; nothing else answers another origin.
  app.enableCors(sdkCors);
}

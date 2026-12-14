import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { NodeAdapter, type NestNodeApplication } from '@nestjs/platform-node';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import { trustProxyFrom } from './trust-proxy.js';

// Local development reads DATABASE_URL and friends from .env; deployments set
// real environment variables, which win over the file.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

async function bootstrap() {
  const app = await NestFactory.create<NestNodeApplication>(
    AppModule,
    new NodeAdapter({ trustProxy: trustProxyFrom() }),
  );
  configureApp(app);
  // Close cleanly on SIGTERM. In a container Node runs as PID 1, which has no
  // default signal handlers, so without this a redeploy waits out the stop
  // timeout and then kills the process.
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();

import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { loadEnvironment } from './infrastructure/config/environment.js';
import { createDatabase } from './infrastructure/database/database.js';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { configureTransport } from './http/transport.js';
import { configureOpenApi } from './http/openapi.js';

const environment = loadEnvironment();
const database = createDatabase(environment);
const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(environment, database),
  { logger: false, bodyParser: false });
configureTransport(app, environment);
configureOpenApi(app, environment);
app.enableShutdownHooks();
// Bootstrap attaches the class transport before the HTTP socket starts listening.
await app.init();
await app.listen(3000, process.env.API_HOST ?? '127.0.0.1');

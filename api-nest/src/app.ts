import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

export async function createApp() {
  const app = await NestFactory.create(AppModule);
  const origins = process.env.BACKEND_CORS_ORIGINS ?? 'http://localhost:3000,http://127.0.0.1:3000';
  app.enableCors({ origin: origins.split(',').map(origin => origin.trim()).filter(Boolean), methods: ['GET'] });
  app.setGlobalPrefix('api/v1');
  return app;
}

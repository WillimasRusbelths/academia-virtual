import 'reflect-metadata';
import { readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { Module } from '@nestjs/common';
import type { Type } from '@nestjs/common';
import { PATH_METADATA, SELF_DECLARED_DEPS_METADATA } from '@nestjs/common/constants.js';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

/** Offline documentation uses real controllers with inert dependencies. It never
 * composes product workers or opens a database/mail/socket connection. */
export async function createDocumentationApplication(): Promise<NestExpressApplication> {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const extension = import.meta.url.endsWith('.ts') ? '.ts' : '.js';
  async function find(directory: string): Promise<string[]> {
    const result: string[] = [];
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const filename = path.join(directory, entry.name);
      if (entry.isDirectory()) result.push(...await find(filename));
      else if (entry.name.endsWith(`.controller${extension}`)) result.push(filename);
    }
    return result;
  }
  const controllers: Type<unknown>[] = [];
  const providers = new Map<string | symbol | Type<unknown>, { provide: string | symbol | Type<unknown>; useValue: object }>();
  for (const filename of await find(root)) {
    const exports: Record<string, unknown> = await import(pathToFileURL(filename).href);
    for (const value of Object.values(exports)) {
      if (typeof value !== 'function' || !Reflect.hasMetadata(PATH_METADATA, value)) continue;
      const controller = value as Type<unknown>;
      controllers.push(controller);
      const types: Type<unknown>[] = Reflect.getMetadata('design:paramtypes', controller) ?? [];
      const explicit: { index: number; param: string | symbol | Type<unknown> }[] = Reflect.getMetadata(SELF_DECLARED_DEPS_METADATA, controller) ?? [];
      for (let index = 0; index < types.length; index++) {
        const token = explicit.find(item => item.index === index)?.param ?? types[index];
        providers.set(token, { provide: token, useValue: { check: async () => {} } });
      }
    }
  }
  @Module({ controllers, providers: [...providers.values()] })
  class DocumentationModule {}
  return NestFactory.create<NestExpressApplication>(DocumentationModule, { logger: false, bodyParser: false });
}

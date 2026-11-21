import { Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { Server } from 'node:http';
import { CLASSES_MANAGEMENT } from './application/commands.js';
import type { ClassesManagement } from './application/commands.js';
import { ClassesController } from './entrypoints/http/classes.controller.js';
import { CLASSES_READ } from './application/queries.js';
import type { ClassesReadQueries } from './application/queries.js';
import { CLASSES_VIDEO } from './application/video.js';
import type { ClassesVideoManagement } from './application/video.js';
import { VideoController } from './entrypoints/http/video.controller.js';
import { CLASSES_CHAT } from './application/chat.js';
import type { ClassesChatApplication } from './application/chat.js';
import { CLASSES_TICKETS, type ClassesTicketsApplication } from './application/tickets.js';
import { CLASSES_MODERATION, type ClassesModerationApplication } from './application/moderation.js';
export const CLASSES_SOCKET_LIFECYCLE='CLASSES_SOCKET_LIFECYCLE';

@Module({})
export class ClassesModule {
  static forRoot(management: ClassesManagement, queries: ClassesReadQueries, video: ClassesVideoManagement, chat: ClassesChatApplication, tickets: ClassesTicketsApplication,
    moderation:ClassesModerationApplication, runtime?:{start(server:Server):void;close():Promise<void>}): DynamicModule {
    return { module: ClassesModule, controllers: [ClassesController, VideoController], providers: [
      {provide:CLASSES_SOCKET_LIFECYCLE,inject:[HttpAdapterHost],useFactory:(host:HttpAdapterHost)=>({
        onApplicationBootstrap:()=>runtime?.start(host.httpAdapter.getHttpServer() as Server),
        beforeApplicationShutdown:()=>runtime?.close(),
      })},
      { provide: CLASSES_VIDEO, useValue: video },
      { provide: CLASSES_CHAT, useValue: chat },
      { provide: CLASSES_TICKETS, useValue: tickets },
      { provide: CLASSES_MODERATION, useValue: moderation },
      { provide: CLASSES_MANAGEMENT, useValue: management }, { provide: CLASSES_READ, useValue: queries }] };
  }
}

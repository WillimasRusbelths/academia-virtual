import { Body, Controller, Get, Inject, Param, Put, Query, Req, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import { ACCESS_POLICY, CLASSES_MANAGEMENT_POLICY } from '../../../authorization/public/session.js';
import type { SessionActor } from '../../../authorization/public/session.js';
import { CLASSES_VIDEO } from '../../application/video.js';
import type { ClassesVideoManagement } from '../../application/video.js';
import { ClassError } from '../../public/errors.js';
@Controller('api/v1/classes')
@SetMetadata(ACCESS_POLICY,CLASSES_MANAGEMENT_POLICY)
export class VideoController {
  constructor(@Inject(CLASSES_VIDEO) private readonly video:ClassesVideoManagement) {}
  @Get('sessions/:classId/video-reference')
  async reference(@Req() req:Request&{actor:SessionActor},@Param('classId') id:string,@Query() query:Record<string,unknown>) {
    if(req.body!==undefined||Object.keys(query).length)throw new ClassError('VALIDATION_ERROR');
    return {data:await this.video.reference(req.actor,id)};
  }
  @Put('sessions/:classId/video-reference')
  async setReference(@Req() req:Request&{actor:SessionActor},@Param('classId') id:string,@Query() query:Record<string,unknown>,@Body() body:unknown) {
    if(Object.keys(query).length)throw new ClassError('VALIDATION_ERROR');return {data:await this.video.setReference(req.actor,id,body)};
  }
}

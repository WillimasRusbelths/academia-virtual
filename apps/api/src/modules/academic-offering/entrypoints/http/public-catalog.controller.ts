import { Controller, Get, Inject, Query, Req, SetMetadata } from '@nestjs/common';
import { ACCESS_POLICY } from '../../../authorization/public/session.js';
import { ACADEMIC_PUBLIC_QUERIES } from '../../application/queries.js';
import type { PublicCatalogReads } from '../../application/queries.js';
import { OfferingError } from '../../public/offer.js';
import { strictDto } from '../../../../http/transport.js';
import type { HttpRequest } from '../../../../http/error.filter.js';

/** Portada: oferta visible para visitantes sin sesión. No lee cookie ni actor y no acepta
 * filtros: la respuesta es igual para todos y puede compartirse en caché corta. */
@Controller('api/v1/public/courses')
@SetMetadata(ACCESS_POLICY, 'public')
export class AcademicPublicCatalogController {
  constructor(@Inject(ACADEMIC_PUBLIC_QUERIES) private readonly queries: PublicCatalogReads) {}
  @Get()
  async courses(@Req() request: HttpRequest & { body?: unknown }, @Query() input: unknown) {
    if (request.body !== undefined) throw new OfferingError({ code: 'VALIDATION_ERROR' });
    strictDto(input, {});
    return { data: await this.queries.publicCourses() };
  }
}

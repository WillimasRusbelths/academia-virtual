import 'reflect-metadata';
import { describe, expect, test, vi } from 'vitest';
import type { Pool } from 'pg';
import { ACCESS_POLICY } from '../../authorization/public/session.js';
import { AcademicPublicCatalogController } from '../entrypoints/http/public-catalog.controller.js';
import { createPublicCatalogQueries, publicCoursesSql } from '../infrastructure/offering-queries.js';
import { OfferingError } from '../public/offer.js';
import { withPublicCatalogCache } from './queries.js';
import type { PublicCatalogReads, PublicCourse } from './queries.js';

const course: PublicCourse = { id: '00000000-0000-4000-8000-000000000001', name: 'Anatomía humana', description: 'Curso base',
  groups: [{ id: '00000000-0000-4000-8000-000000000101', name: 'Grupo A', periodStart: '2027-01-15', periodEnd: '2027-06-30',
    schedule: [{ dayOfWeek: 1, startTime: '08:00', endTime: '10:00' }] }] };
const reads = (): PublicCatalogReads & { publicCourses: ReturnType<typeof vi.fn> } => ({ publicCourses: vi.fn(async () => ({ items: [course] })) });

describe('oferta pública de la portada', () => {
  test('es una ruta pública sin filtros ni cuerpo', async () => {
    expect(Reflect.getMetadata(ACCESS_POLICY, AcademicPublicCatalogController)).toBe('public');
    const controller = new AcademicPublicCatalogController(reads());
    await expect(controller.courses({} as never, {})).resolves.toEqual({ data: { items: [course] } });
    await expect(controller.courses({} as never, { q: 'x' })).rejects.toBeDefined();
    await expect(controller.courses({ body: {} } as never, {})).rejects.toBeInstanceOf(OfferingError);
  });

  test('la proyección SQL no expone cupos, precios, docentes ni cuentas y aplica la visibilidad del catálogo', () => {
    const projected = [...publicCoursesSql.matchAll(/jsonb_build_object\(([^)]*)/g)].map(match => match[1]).join(' ');
    for (const hidden of ['capacity', 'teacher', 'price', 'email', 'revision', 'occupancy', 'userId']) expect(projected).not.toContain(hidden);
    expect(publicCoursesSql).toContain(`c.state='PUBLISHED'`);
    expect(publicCoursesSql).toContain(`g.state='PUBLISHED'`);
    expect(publicCoursesSql).toContain('d.eligible');
    expect(publicCoursesSql).toContain(`"eligibilityVersion"=g."publishedTeacherEligibilityVersion"`);
    expect(publicCoursesSql).toContain(`'America/Lima'`);
    expect(publicCoursesSql).toContain('LIMIT 100');
  });

  test('lee en una sentencia y oculta el error de base de datos', async () => {
    const query = vi.fn(async () => ({ rows: [{ items: [course] }] }));
    await expect(createPublicCatalogQueries({ query } as unknown as Pool).publicCourses()).resolves.toEqual({ items: [course] });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith(publicCoursesSql);
    const failing = { query: vi.fn(async () => { throw new Error('connection refused at 10.0.0.4'); }) } as unknown as Pool;
    await expect(createPublicCatalogQueries(failing).publicCourses()).rejects.toMatchObject({ code: 'TEMPORARILY_UNAVAILABLE' });
  });

  test('la caché comparte una lectura durante el ttl y no guarda fallos', async () => {
    const source = reads();
    expect(withPublicCatalogCache(source, 0)).toBe(source);
    let now = 1000;
    const cached = withPublicCatalogCache(source, 2000, () => now);
    await Promise.all([cached.publicCourses(), cached.publicCourses()]);
    now = 2999; await cached.publicCourses();
    expect(source.publicCourses).toHaveBeenCalledTimes(1);
    now = 3000; await cached.publicCourses();
    expect(source.publicCourses).toHaveBeenCalledTimes(2);
    source.publicCourses.mockRejectedValueOnce(new Error('down'));
    now = 6000; await expect(cached.publicCourses()).rejects.toThrow('down');
    await expect(cached.publicCourses()).resolves.toEqual({ items: [course] });
  });
});

import { expect,test } from 'vitest';
import { navigationFor } from './navigation';
test('navegación usa segmentos completos y una entrada activa',()=>{
  expect(navigationFor('STUDENT','/mis-matriculas/abc').filter(link=>link.active).map(link=>link.href)).toEqual(['/mis-matriculas']);
  expect(navigationFor('STUDENT','/mis-matriculas-ajenas').some(link=>link.active)).toBe(false);
  expect(navigationFor('STUDENT','/inicio/extra').some(link=>link.active)).toBe(false);
});
test('cada rol recibe destinos permitidos sin administración o finanzas para docente/alumno',()=>{
  expect(navigationFor('ADMIN','/admin/incidencias/abc').filter(link=>link.active).map(link=>link.href)).toEqual(['/admin/compromisos']);
  expect(navigationFor('TEACHER','/inicio').some(link=>link.href==='/mis-grupos')).toBe(true);
  expect(navigationFor('TEACHER','/inicio').some(link=>link.href.startsWith('/admin')||link.href==='/reservar')).toBe(false);
  expect(navigationFor('STUDENT','/inicio').some(link=>link.href.startsWith('/admin'))).toBe(false);
});

import { expect,test } from 'vitest';
import { navigationFor } from './navigation';
test('navegación usa segmentos completos y una entrada activa',()=>{
  expect(navigationFor('STUDENT','/mis-matriculas/abc').filter(link=>link.active).map(link=>link.href)).toEqual(['/mis-matriculas']);
  expect(navigationFor('STUDENT','/mis-matriculas-ajenas').some(link=>link.active)).toBe(false);
  expect(navigationFor('STUDENT','/inicio/extra').some(link=>link.active)).toBe(false);
});
test('marco inicial no inventa enlaces para roles pendientes ni muestra administración al alumno',()=>{
  expect(navigationFor('ADMIN','/inicio')).toEqual([]);expect(navigationFor('TEACHER','/inicio')).toEqual([]);
  expect(navigationFor('STUDENT','/inicio').some(link=>link.href.startsWith('/admin'))).toBe(false);
});

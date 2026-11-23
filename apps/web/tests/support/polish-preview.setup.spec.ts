import { writeFileSync } from 'node:fs';
import { test,expect } from 'vitest';
import { classesFixture } from '../../../api/tests/support/classes.js';
import { preparePolishData } from './polish-data';
/** Explicit opt-in, synthetic persistent preview. Not part of src unit tests. */
test('prepara revisión visual 006 en un schema nuevo y conserva acceso solo privado',async()=>{
  expect(process.env.POLISH_PREVIEW_ISOLATED).toBe('1');
  const data=await classesFixture();
  try{
    const login=await preparePolishData(data);
    expect(data.isolated.schema).toMatch(/^t_classes_fixture_[a-f0-9]+$/);
    writeFileSync('/classes-private/preview-target.json',JSON.stringify({schema:data.isolated.schema}),{mode:0o600,flag:'wx'});
    writeFileSync('/classes-private/acceso-revision-006.txt',[
      'REVISIÓN VISUAL 006 — SOLO DATOS FICTICIOS',
      'http://localhost:5173/inicio',
      '',
      'ALUMNO CON MATRÍCULAS',login.studentEmail,login.password,
      '',
      'ALUMNO SIN MATRÍCULAS',login.emptyEmail,login.password,
      '',
      'Carga y error se inyectan únicamente en las pruebas y en la galería de revisión.',
      'Esta vista no acredita aceptación humana ni el despliegue del MVP.',
    ].join('\n'),{mode:0o600,flag:'wx'});
  }finally{await data.database.close();}
},120000);

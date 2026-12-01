import {test,expect} from '../support/polish-fixture';
test('harness aislado: login/me y más de cinco matrículas/órdenes reales',async({page,polish:f})=>{
  expect(f.isolated.schema).toMatch(/^t_/);
  await page.goto('/login');await page.getByLabel('Correo',{exact:true}).fill(f.login.studentEmail);await page.getByLabel('Contraseña',{exact:true}).fill(f.login.password);
  await page.getByRole('button',{name:'Iniciar sesión',exact:true}).press('Enter');await expect(page.locator('.av-study-row')).toHaveCount(5);
  expect((await page.request.get('/api/v1/me')).status()).toBe(200);
  const response=await page.request.get('/api/v1/enrollment/enrollments?page=1&pageSize=5');expect(response.status()).toBe(200);
  const result=(await response.json()).data;expect(result.items).toHaveLength(5);expect(result.total).toBeGreaterThan(5);
  expect((await f.pool.query('SELECT count(*)::int AS n FROM "EnrollmentOrder" WHERE "studentId"=$1',[f.student.userId])).rows[0].n).toBeGreaterThan(5);
  // The shared fixture verifies the financial fingerprint before/after use.
});

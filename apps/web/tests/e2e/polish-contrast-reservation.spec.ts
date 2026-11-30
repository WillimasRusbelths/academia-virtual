import {test,expect} from '../support/enrollment-reservation-fixture';
import {assertRenderedContrast} from '../support/polish-accessibility';

test('T040 reserva: cupos, checkbox nativo, resumen, confirmación local y vacío',async({page,context,enrollment:f,reservation})=>{
  test.setTimeout(180000);await reservation.seed('PRICED');
  await context.addCookies([{name:'av_session_dev',value:f.actors.owner.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  await page.goto('/reservar');const choice=page.getByRole('checkbox',{name:/Seleccionar Grupo ficticio visible/});await expect(choice).toBeEnabled();
  const normal=await assertRenderedContrast(page,'STUDENT:reservation:available');expect(normal.samples.some(s=>s.kind==='check')).toBe(true);
  await choice.press('Space');const checked=await assertRenderedContrast(page,'STUDENT:reservation:selected');expect(checked.samples.some(s=>s.kind==='check'&&s.ratio>=3)).toBe(true);
  await page.getByRole('button',{name:'Previsualizar selección'}).press('Enter');await expect(page.getByText('Total orientativo: PEN 125.00')).toBeVisible();
  await assertRenderedContrast(page,'STUDENT:reservation:preview');
  await page.getByRole('checkbox',{name:/Confirmo el conjunto/}).press('Space');await assertRenderedContrast(page,'STUDENT:reservation:confirmation-ready');
  // Never confirm a reservation for a color measurement.
  expect((await f.context.database.pool.query('SELECT count(*)::int AS n FROM "ReservationRequest" WHERE "studentId"=$1',[f.actors.owner.id])).rows[0].n).toBe(0);
  await page.goto('/reservar');await expect(choice).toBeEnabled();await page.getByLabel('Buscar curso o grupo').fill('sin-coincidencias-t040');await page.getByRole('button',{name:'Buscar',exact:true}).press('Enter');
  await expect(page.getByText('No hay grupos disponibles para esta consulta.',{exact:true})).toBeVisible();await assertRenderedContrast(page,'STUDENT:reservation:empty');
});

import {test,expect} from '../support/enrollment-reservation-fixture';
import {checkSemantics} from '../support/polish-semantics';

test('T042 reserva: cupos, selección, previsualización, consentimiento y vacío',async({page,context,enrollment:f,reservation})=>{
  await reservation.seed('PRICED');
  await context.addCookies([{name:'av_session_dev',value:f.actors.owner.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  await page.goto('/reservar');const choice=page.getByRole('checkbox',{name:/Seleccionar Grupo ficticio visible/});await expect(choice).toBeEnabled();
  await checkSemantics(page,'STUDENT:reservation:available');await choice.press('Space');await expect(choice).toBeChecked();await checkSemantics(page,'STUDENT:reservation:selected');
  await page.getByRole('button',{name:'Previsualizar selección'}).press('Enter');await expect(page.getByText('Total orientativo: PEN 125.00')).toBeVisible();await checkSemantics(page,'STUDENT:reservation:preview');
  await page.getByRole('checkbox',{name:/Confirmo el conjunto/}).press('Space');await checkSemantics(page,'STUDENT:reservation:consent');
  expect((await f.context.database.pool.query('SELECT count(*)::int AS n FROM "ReservationRequest" WHERE "studentId"=$1',[f.actors.owner.id])).rows[0].n).toBe(0);
  await page.goto('/reservar');await expect(choice).toBeEnabled();await page.getByLabel('Buscar curso o grupo').fill('sin-coincidencias-t042');await page.getByRole('button',{name:'Buscar',exact:true}).press('Enter');
  await expect(page.getByText('No hay grupos disponibles para esta consulta.',{exact:true})).toBeVisible();await checkSemantics(page,'STUDENT:reservation:empty');
});

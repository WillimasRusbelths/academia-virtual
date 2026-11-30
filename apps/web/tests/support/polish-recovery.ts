import {expect,type Page,type Route} from '@playwright/test';

export interface RecoveryRead {
  readonly name:string;readonly path:string;readonly endpoint:string;
  /** Only authorized records/context, never the navigation or an empty notice. */
  readonly records:string;readonly refresh?:string;
}
const diagnostic='PRIVATE_T038_DIAGNOSTIC';
export const recoveryCodes={401:'AUTH_REQUIRED',403:'FORBIDDEN',404:'NOT_FOUND',429:'RATE_LIMITED',503:'TEMPORARILY_UNAVAILABLE'} as const;
export function readFailure(route:Route,status:keyof typeof recoveryCodes){
  return route.fulfill({status,headers:status===429?{'Retry-After':'2'}:{},json:{error:{code:recoveryCodes[status],message:diagnostic}}});
}
const loading=/Cargando|Consultando/;
const failure=/acceso|permiso|no encontrad|no disponible|incierto|error|espera|no se pudieron|no se pudo|temporalmente|inténtalo/i;
/** Real positive reads bracket each injected transport failure. Recovery is an
 * explicit GET (existing refresh control or manual reload), never a command. */
export async function checkReadRecovery(page:Page,target:RecoveryRead){
  const matches=(url:URL)=>url.pathname===target.endpoint;
  const records=page.locator(target.records);
  async function positive(action:()=>Promise<unknown>){
    const response=page.waitForResponse(r=>matches(new URL(r.url()))&&r.request().method()==='GET');
    await action();expect((await response).status(),target.name+' positive API').toBe(200);
    await expect(records.first(),target.name+' authorized data').toBeVisible();
    expect(await page.locator('main [role=alert]').allTextContents()).toEqual([]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),target.name+' reflow').toBe(true);
  }
  await positive(()=>page.goto(target.path));
  for(const status of [503,429,403,404,401] as const){
    let release!:()=>void,arrive!:()=>void,calls=0;
    const held=new Promise<void>(resolve=>{release=resolve;});
    const arrived=new Promise<void>(resolve=>{arrive=resolve;});
    const handler=async(route:Route)=>{
      calls++;
      // Check access against the real API even for the held/error phase.
      const actual=await route.fetch();expect(actual.status(),target.name+' held API').toBe(200);
      arrive();await held;await readFailure(route,status);
    };
    await page.route(matches,handler);
    try{
      if(target.refresh)await page.getByRole('button',{name:target.refresh,exact:true}).press('Enter');
      else await page.reload();
      await arrived;
      await expect(page.locator('main [role=status]').filter({hasText:loading}).first()).toBeVisible();
      await expect(records,target.name+' loading retires records').toHaveCount(0);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),target.name+' loading reflow').toBe(true);
      release();
      if(status===401){await expect(page).toHaveURL(/\/login$/);await expect(page.locator('.av-app')).toHaveCount(0);}
      else {
        await expect(page.locator('main [role=alert],main [role=status]').filter({hasText:failure}).first(),target.name+' '+status+' notice').toBeVisible();
        await expect(records,target.name+' '+status+' retires records').toHaveCount(0);
      }
      await expect(page.getByText(diagnostic,{exact:false})).toHaveCount(0);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),target.name+' '+status+' reflow').toBe(true);
      await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      expect(calls,target.name+' no automatic replay').toBe(1);
    }finally{release();await page.unroute(matches,handler);}
    // A controlled 401 does not revoke the fixture cookie: the next explicit
    // navigation rechecks /me against the real API, rather than restoring cache.
    await positive(()=>page.goto(target.path));
  }
}

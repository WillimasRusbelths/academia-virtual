import {expect,type Page,type BrowserContext,type Route} from '@playwright/test';
export async function navigateWithin(page:Page,path:string){
  await page.evaluate(path=>{history.pushState(null,'',path);window.dispatchEvent(new Event('av:navigation'));},path);
}
export async function useIdentity(context:BrowserContext,name:string,secret:string){
  await context.clearCookies();await context.addCookies([{name,value:secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
}
/** Hold a genuine authorized GET, then release even after its scope was aborted. */
export async function holdRead(page:Page,endpoint:string){
  let arrive!:()=>void,release!:()=>void,finish!:()=>void,calls=0;
  const arrived=new Promise<void>(r=>{arrive=r;}),held=new Promise<void>(r=>{release=r;}),finished=new Promise<void>(r=>{finish=r;});
  const matches=(url:URL)=>url.pathname===endpoint;
  const handler=async(route:Route)=>{if(calls)return route.continue();calls++;try{const response=await route.fetch();expect(response.status()).toBe(200);arrive();await held;await route.fulfill({response}).catch(()=>undefined);}finally{finish();}};
  await page.route(matches,handler);
  return {arrived,release,async close(){release();if(calls)await finished;await page.unroute(matches,handler);},calls:()=>calls};
}

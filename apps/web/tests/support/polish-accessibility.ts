import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { controlsAccessible,keyboardTo } from './accessibility';
import { mkdirSync,appendFileSync } from 'node:fs';
// Navigation keeps its fast flat-surface smoke check. T040's full paint probe
// measures alpha/gradients, native values and necessary control/focus indicators.
export {measureRenderedContrast,assertRenderedContrast,assertHoveredContrast,contrastCheckpoint} from './polish-contrast';
export async function measureFlatTextContrast(page:Page){
  return page.locator('main').evaluate(main=>{
    const rgb=(color:string)=>color.match(/[\d.]+/g)?.map(Number)??[];
    const luminance=(color:number[])=>color.slice(0,3).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
    const samples:{tag:string;ratio:number;minimum:number}[]=[];let skippedGradients=0,skippedOpacity=0;
    for(const element of main.querySelectorAll<HTMLElement>('*')){
      if(![...element.childNodes].some(node=>node.nodeType===Node.TEXT_NODE&&node.textContent?.trim())||!element.getClientRects().length)continue;
      const style=getComputedStyle(element);if(style.visibility==='hidden')continue;
      let ancestor:Element|null=element,translucent=false;
      while(ancestor){if(parseFloat(getComputedStyle(ancestor).opacity)<1){translucent=true;break;}ancestor=ancestor.parentElement;}
      if(translucent){skippedOpacity++;continue;}
      let parent:Element|null=element,background:number[]|undefined,gradient=false;
      while(parent){const current=getComputedStyle(parent);if(current.backgroundImage!=='none'){gradient=true;break;}const value=rgb(current.backgroundColor);if(value.length===3||value[3]===1){background=value;break;}parent=parent.parentElement;}
      if(gradient){skippedGradients++;continue;}if(!background)background=[255,255,255];
      const foreground=rgb(style.color);if(foreground.length>3&&foreground[3]!==1)continue;
      const a=luminance(foreground),b=luminance(background),size=parseFloat(style.fontSize),bold=parseInt(style.fontWeight)>=700;
      samples.push({tag:element.tagName,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),minimum:size>=24||size>=18.6667&&bold?3:4.5});
    }
    return {samples,skippedGradients,skippedOpacity};
  });
}
export async function checkPolishPage(page:Page,path:string){
  await expect(page.locator('main'),path).toHaveCount(1);await expect(page.locator('h1'),path).toHaveCount(1);
  await expect(page.locator('main'),path).not.toContainText(/Consultando|Cargando/);
  await expect(page.getByRole('heading',{level:1}),path).not.toHaveText(/Acceso no permitido|Página no disponible/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' reflujo').toBe(true);
  const first=page.locator('main a[href],main button:enabled,main input:enabled').first();
  if(await first.count()){await expect(first).toHaveAccessibleName(/\S/);await keyboardTo(page,first);}
  await controlsAccessible(page);
  const contrast=await measureFlatTextContrast(page);
  expect(contrast.samples.filter(sample=>sample.ratio<sample.minimum),path+' contraste de texto renderizado en superficies planas').toEqual([]);
  if(process.env.POLISH_VISUAL_DIR){mkdirSync(process.env.POLISH_VISUAL_DIR,{recursive:true});appendFileSync(process.env.POLISH_VISUAL_DIR+'/contrast.jsonl',JSON.stringify({path:path.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g,':id'),width:page.viewportSize()!.width,...contrast})+'\n');}
  if(process.env.POLISH_VISUAL_DIR&&['/login','/inicio','/reservar','/mis-ordenes','/mis-matriculas','/mis-grupos','/admin/cuentas','/materiales','/clases'].includes(path)){
    const identity=page.locator('.av-identity div > span');const role=await identity.count()?await identity.textContent():'Publico';
    mkdirSync(process.env.POLISH_VISUAL_DIR,{recursive:true});
    await page.screenshot({path:`${process.env.POLISH_VISUAL_DIR}/${role}-${path.slice(1)}-${page.viewportSize()!.width}.png`,fullPage:true,animations:'disabled'});
  }
  await page.addStyleTag({content:'html {font-size:200% !important}'});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' texto 200%').toBe(true);
  await controlsAccessible(page);
  const invalid=await page.locator('main input:not([type=hidden]),main select,main textarea').evaluateAll(elements=>elements.filter(e=>!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')&&!(e as HTMLInputElement).labels?.length).map(e=>e.id));
  expect(invalid,path+' labels').toEqual([]);
}

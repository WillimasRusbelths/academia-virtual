import {expect,type Page} from '@playwright/test';
import {mkdirSync,appendFileSync} from 'node:fs';

/** DOM plus Chromium's computed accessibility tree; never a screen-reader run.
 * Diagnostics contain structural tags/attributes only, not account/chat text. */
export async function checkSemantics(page:Page,scene:string){
  await expect(page.locator('main'),scene).toHaveCount(1);
  await expect(page.locator('h1'),scene).toHaveCount(1);
  const modal=await page.locator('dialog:modal').count()>0;
  const issues=await page.evaluate(()=>{
    const errors:string[]=[];
    if(!document.documentElement.lang.startsWith('es'))errors.push('document-language');
    const visible=(e:Element)=>!!e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&!e.closest('[hidden],[inert],[aria-hidden="true"]');
    const ids=new Set<string>();
    for(const e of document.querySelectorAll('[id]')){if(ids.has(e.id))errors.push('duplicate-id:'+e.id);ids.add(e.id);}
    for(const e of document.querySelectorAll('[aria-labelledby],[aria-describedby],[aria-controls],[aria-errormessage]')){
      for(const attr of ['aria-labelledby','aria-describedby','aria-controls','aria-errormessage'])for(const id of e.getAttribute(attr)?.split(/\s+/).filter(Boolean)??[]){
        if(!document.getElementById(id))errors.push(e.tagName+':dangling-'+attr+':'+id);
      }
    }
    for(const input of document.querySelectorAll<HTMLInputElement>('input:not([type=hidden]),select,textarea')){
      if(!visible(input))continue;
      if(!input.labels?.length&&!input.getAttribute('aria-label')&&!input.getAttribute('aria-labelledby'))errors.push(input.tagName+':missing-label');
      if(input.getAttribute('aria-invalid')==='true'&&!input.getAttribute('aria-describedby')&&!input.getAttribute('aria-errormessage'))errors.push(input.tagName+':invalid-without-description');
    }
    let previous=0;
    for(const e of document.querySelectorAll('main h1,main h2,main h3,main h4,main h5,main h6')){
      if(!visible(e))continue;
      const level=Number(e.tagName.slice(1));if(level>previous+1)errors.push('heading-jump:'+previous+'-'+level);previous=level;
    }
    for(const e of document.querySelectorAll('main [role=alert],main [role=status]')){
      if(!visible(e))continue;
      if(e.closest('ol,ul')?.classList.contains('chat-messages'))errors.push('chat-history-live');
      if(e.querySelector('main,h1,.chat-messages'))errors.push('live-region-too-broad');
    }
    for(const e of document.querySelectorAll('svg'))if(visible(e)&&e.getAttribute('role')!=='img')errors.push('unlabelled-svg');
    for(const e of document.querySelectorAll('[tabindex]'))if(Number(e.getAttribute('tabindex'))>0)errors.push('positive-tabindex');
    const main=document.querySelector('main')!,h1=main.querySelector('h1')!;
    for(const e of main.querySelectorAll('h2,h3,form,table,[role=alert],[role=status]'))if(visible(e)&&h1.compareDocumentPosition(e)&Node.DOCUMENT_POSITION_PRECEDING)errors.push('content-before-title:'+e.tagName);
    // CSS reordering can make DOM/assistive reading disagree with the screen.
    for(const parent of document.querySelectorAll('main,main *,nav,nav *')){
      if(!visible(parent))continue;
      const style=getComputedStyle(parent);
      if(style.display.includes('flex')&&style.flexDirection.endsWith('reverse'))errors.push('reverse-reading-order:'+parent.tagName);
      if([...parent.children].some(e=>visible(e)&&getComputedStyle(e).order!=='0'))errors.push('css-order:'+parent.tagName);
    }
    return errors;
  });
  expect(issues,scene+' DOM semantics').toEqual([]);
  const scope=modal?page.locator('dialog:modal'):page;
  for(const control of await scope.locator('a[href],button,input:not([type=hidden]),select,textarea').all()){
    if(await control.isVisible())await expect(control,scene+' control name').toHaveAccessibleName(/\S/);
  }
  for(const dialog of await page.getByRole('dialog').all())await expect(dialog,scene+' dialog name').toHaveAccessibleName(/\S/);
  // Inspect computed roles/order without writing the private AX names to disk.
  const session=await page.context().newCDPSession(page);
  try{
    const {nodes}=await session.send('Accessibility.getFullAXTree');
    const exposed=nodes.filter(n=>!n.ignored);
    expect(exposed.filter(n=>n.role?.value==='main'),scene+' AX main').toHaveLength(modal?0:1);
    expect(exposed.filter(n=>n.role?.value==='heading'&&n.properties?.some(p=>p.name==='level'&&p.value.value===1)),scene+' AX h1').toHaveLength(modal?0:1);
    for(const node of exposed.filter(n=>['button','link','textbox','combobox','checkbox','spinbutton'].includes(String(n.role?.value))))expect(Boolean(node.name?.value?.trim()),scene+' AX control name').toBe(true);
    for(const node of exposed.filter(n=>['status','alert'].includes(String(n.role?.value))))expect(node.properties?.some(p=>p.name==='live'&&['polite','assertive'].includes(String(p.value.value))),scene+' AX live notice').toBe(true);
    expect(exposed.some(n=>n.role?.value==='RootWebArea'),scene+' AX root').toBe(true);
    const byId=new Map(nodes.map(n=>[n.nodeId,n]));
    const main=exposed.find(n=>n.role?.value===(modal?'dialog':'main'))!;
    expect(main,scene+' AX reading scope').toBeTruthy();
    const sequence:typeof nodes=[];
    function visit(id:string){const node=byId.get(id);if(!node)return;if(!node.ignored)sequence.push(node);for(const child of node.childIds??[])visit(child);}
    visit(main.nodeId);
    const h1=sequence.findIndex(n=>n.role?.value==='heading'&&(modal||n.properties?.some(p=>p.name==='level'&&p.value.value===1)));
    expect(h1,scene+' AX title order').toBeGreaterThanOrEqual(0);
    expect(sequence.slice(0,h1).filter(n=>['heading','button','textbox','combobox','checkbox'].includes(String(n.role?.value))),scene+' AX content before title').toEqual([]);
  }finally{await session.detach();}
  if(process.env.POLISH_SEMANTICS_DIR){mkdirSync(process.env.POLISH_SEMANTICS_DIR,{recursive:true});appendFileSync(process.env.POLISH_SEMANTICS_DIR+'/semantics.jsonl',JSON.stringify({scene,width:page.viewportSize()!.width,dom:true,computedAX:true})+'\n');}
}

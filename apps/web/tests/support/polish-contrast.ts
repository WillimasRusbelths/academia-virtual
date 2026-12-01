import {expect,type Page} from '@playwright/test';
import {appendFileSync,mkdirSync} from 'node:fs';
import {keyboardTo} from './accessibility';

export interface ContrastSample {
  kind:'text'|'value'|'placeholder'|'boundary'|'focus'|'selection'|'check';
  element:string;ratio:number;minimum:number;foreground:number[];background:number[];
  pixels:number;exempt:boolean;
}
interface FocusPaint {id:string;color:string;width:number;offset:number}
/** Paint solid swatches in the original element's compositing context. Two
 * in-memory Chromium PNGs provide the actual backdrop and foreground, including
 * gradients, alpha and group opacity. No glyph antialiasing or private strings
 * enter the result. Probe DOM/styles are restored even on a failed assertion. */
export async function measureRenderedContrast(page:Page,options:{focus?:boolean;currentFocusOnly?:boolean}={}){
  const focus:FocusPaint[]=[];
  try{
    await page.evaluate(()=>{
      let index=0;const modal=document.querySelector('dialog[open]');
      for(const element of (modal??document.body).querySelectorAll<HTMLElement>('*'))element.setAttribute('data-av-contrast-id',String(index++));
      if(modal)modal.setAttribute('data-av-contrast-id',String(index));
    });
    if(options.focus!==false){
      const initial=await page.locator('[data-av-contrast-id]:focus').evaluateAll(elements=>elements.flatMap(element=>{
        const s=getComputedStyle(element);return element.matches(':focus-visible')&&s.outlineStyle==='solid'&&parseFloat(s.outlineWidth)>=2
          ?[{id:element.getAttribute('data-av-contrast-id')!,color:s.outlineColor,width:parseFloat(s.outlineWidth),offset:parseFloat(s.outlineOffset)}]:[];
      }));focus.push(...initial);
      const candidates=options.currentFocusOnly?[]:await page.locator('[data-av-contrast-id]').evaluateAll(elements=>{
        const seen=new Set<string>();return elements.flatMap(element=>{
          if(!element.matches('a[href],button:enabled,input:enabled:not([type=hidden]),select:enabled,textarea:enabled')||!element.getClientRects().length||getComputedStyle(element).visibility==='hidden')return [];
          const s=getComputedStyle(element),layers=[];let ancestor:Element|null=element;
          while(ancestor){const a=getComputedStyle(ancestor);layers.push([a.backgroundColor,a.backgroundImage,a.opacity]);ancestor=ancestor.parentElement;}
          const signature=JSON.stringify([element.tagName,element.getAttribute('type'),s.color,s.borderColor,s.backgroundColor,element.hasAttribute('aria-current'),element.getAttribute('aria-invalid'),layers]);
          if(seen.has(signature))return [];seen.add(signature);return [element.getAttribute('data-av-contrast-id')!];
        });
      });
      for(const id of candidates){
        const control=page.locator(`[data-av-contrast-id="${id}"]`);
        if(!await control.isVisible()||!await control.isEnabled())continue;
        await keyboardTo(page,control);
        const paint=await control.evaluate(element=>{const s=getComputedStyle(element);return {id:element.getAttribute('data-av-contrast-id')!,color:s.outlineColor,width:parseFloat(s.outlineWidth),offset:parseFloat(s.outlineOffset),style:s.outlineStyle};});
        expect(paint.style,'T040 authored focus outline').toBe('solid');expect(paint.width).toBeGreaterThanOrEqual(2);
        focus.push(paint);
      }
    }
    await page.evaluate(()=>window.scrollTo(0,0));
    const paints=await page.evaluate(({focus})=>{
      interface Rect {x:number;y:number;width:number;height:number}
      interface Paint {kind:ContrastSample['kind'];element:string;minimum:number;exempt:boolean;rect:Rect;reference?:{x:number;y:number};color?:string;id:string}
      const paints:Paint[]=[];
      const visible=(element:Element)=>{
        if(!element.getClientRects().length||getComputedStyle(element).visibility==='hidden'||element.closest('.av-sr-only,[hidden],[inert]'))return false;
        for(let a:Element|null=element;a;a=a.parentElement){const s=getComputedStyle(a);if(s.display==='none'||Number(s.opacity)===0||s.clipPath!=='none')return false;}return true;
      };
      const label=(element:Element)=>element.tagName.toLowerCase()+(element.id?'#'+element.id.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g,':id'):'')+(element.classList.length?'.'+[...element.classList].join('.'):'');
      const rect=(r:DOMRect):Rect=>({x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height});
      for(const element of document.querySelectorAll<HTMLElement>('[data-av-contrast-id]')){
        if(!visible(element))continue;
        const s=getComputedStyle(element),id=element.getAttribute('data-av-contrast-id')!,name=label(element),box=rect(element.getBoundingClientRect());
        const minimum=parseFloat(s.fontSize)>=24||parseFloat(s.fontSize)>=14*4/3&&Number(s.fontWeight)>=700?3:4.5;
        const exempt=!!element.closest('button:disabled,input:disabled,select:disabled,textarea:disabled,[aria-disabled=true]');
        for(const node of element.childNodes){
          if(node.nodeType!==Node.TEXT_NODE||!node.textContent?.trim()||element instanceof SVGElement)continue;
          const range=document.createRange();range.selectNodeContents(node);
          for(const r of range.getClientRects())if(r.width>0&&r.height>0)paints.push({kind:'text',element:name,minimum,exempt,rect:rect(r),color:s.getPropertyValue('-webkit-text-fill-color')||s.color,id});
        }
        if(element.matches('input:not([type=hidden]):not([type=checkbox]):not([type=radio]),textarea,select')){
          if(!exempt&&Number(s.opacity)!==1)throw new Error('T040: native control opacity needs an in-control paint implementation.');
          const input=element as HTMLInputElement,placeholder=element.matches('input,textarea')&&!input.value&&!!input.getAttribute('placeholder');
          const ps=placeholder?getComputedStyle(element,'::placeholder'):s;
          // Native controls cannot contain probes. Their own opacity is copied
          // to a sibling; inactive controls are recorded as exempt, never a pass.
          const r={x:box.x+parseFloat(s.borderLeftWidth)+parseFloat(s.paddingLeft)+2,y:box.y+box.height/2-3,width:Math.max(3,Math.min(24,box.width-30)),height:6};
          paints.push({kind:placeholder?'placeholder':'value',element:name,minimum,exempt,rect:r,color:ps.color,id});
        }
        if(element.matches('input[type=checkbox],input[type=radio]'))paints.push({kind:'check',element:name,minimum:3,exempt,rect:box,id});
        if(!exempt&&element.matches('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea')){
          const width=parseFloat(s.borderLeftWidth);
          if(width>0&&s.borderLeftStyle!=='none')for(const outside of [false,true])paints.push({kind:'boundary',element:name+(outside?':outside':':inside'),minimum:3,exempt:false,
            rect:{x:box.x+width+3,y:box.y+box.height/2-2,width:3,height:3},reference:{x:box.x+(outside?-2:width+3),y:box.y+box.height/2},color:s.borderLeftColor,id});
        }
        if(element.getAttribute('aria-current')==='page')for(const [x,y,rx,ry] of [
          [box.x+8,box.y+box.height/2,box.x-2,box.y+box.height/2],
          [box.x+box.width-8,box.y+box.height/2,box.x+box.width+2,box.y+box.height/2],
          [box.x+box.width/2,box.y+8,box.x+box.width/2,box.y-2],
          [box.x+box.width/2,box.y+box.height-8,box.x+box.width/2,box.y+box.height+2],
        ])paints.push({kind:'selection',element:name,minimum:3,exempt:false,rect:{x,y,width:3,height:3},reference:{x:rx,y:ry},color:s.backgroundColor,id});
      }
      for(const paint of focus){
        const element=document.querySelector<HTMLElement>(`[data-av-contrast-id="${paint.id}"]`);if(!element||!visible(element))continue;
        const b=rect(element.getBoundingClientRect()),d=paint.offset+paint.width/2;
        const segments=[{x:b.x+8,y:b.y-d-1,width:Math.max(1,b.width-16),height:2},{x:b.x+8,y:b.y+b.height+d-1,width:Math.max(1,b.width-16),height:2},
          {x:b.x-d-1,y:b.y+8,width:2,height:Math.max(1,b.height-16)},{x:b.x+b.width+d-1,y:b.y+8,width:2,height:Math.max(1,b.height-16)}];
        for(const r of segments)paints.push({kind:'focus',element:label(element),minimum:3,exempt:false,rect:r,color:paint.color,id:paint.id});
      }
      // A long main outline can straddle the viewport occupied by a fixed
      // sidebar. Keep the visible viewport portion separate for hit testing.
      const split=paints.flatMap(p=>{
        const r=p.rect,edge=scrollY+innerHeight;
        return p.kind==='focus'&&r.y<edge&&r.y+r.height>edge
          ?[{...p,rect:{...r,height:edge-r.y}},{...p,rect:{...r,y:edge,height:r.y+r.height-edge}}]:[p];
      });paints.splice(0,paints.length,...split);
      for(const paint of paints){
        const element=document.querySelector<HTMLElement>(`[data-av-contrast-id="${paint.id}"]`)!;
        for(let a:Element|null=paint.kind==='focus'?element.parentElement:element;a;a=a.parentElement){
          const s=getComputedStyle(a),b=rect(a.getBoundingClientRect()),r=paint.rect;
          if(/hidden|auto|scroll|clip/.test(s.overflowX)){const end=Math.min(r.x+r.width,b.x+b.width-parseFloat(s.borderRightWidth));r.x=Math.max(r.x,b.x+parseFloat(s.borderLeftWidth));r.width=end-r.x;}
          if(/hidden|auto|scroll|clip/.test(s.overflowY)){const end=Math.min(r.y+r.height,b.y+b.height-parseFloat(s.borderBottomWidth));r.y=Math.max(r.y,b.y+parseFloat(s.borderTopWidth));r.height=end-r.y;}
        }
      }
      const level=(e:Element)=>{let z=0;for(let a:Element|null=e;a;a=a.parentElement){const n=Number(getComputedStyle(a).zIndex);if(Number.isFinite(n))z=Math.max(z,n);}return z;};
      const overlays=[...document.querySelectorAll<HTMLElement>('[data-av-contrast-id]')].filter(e=>{
        const s=getComputedStyle(e);return visible(e)&&s.position==='fixed'&&level(e)>0&&(s.backgroundColor!=='rgba(0, 0, 0, 0)'||s.backgroundImage!=='none');
      }).map(element=>({element,rect:rect(element.getBoundingClientRect()),level:level(element)}));
      const subtract=(r:Rect,o:Rect):Rect[]=>{
        const x=Math.max(r.x,o.x),y=Math.max(r.y,o.y),right=Math.min(r.x+r.width,o.x+o.width),bottom=Math.min(r.y+r.height,o.y+o.height);
        if(x>=right||y>=bottom)return [r];
        return [{x:r.x,y:r.y,width:r.width,height:y-r.y},{x:r.x,y:bottom,width:r.width,height:r.y+r.height-bottom},
          {x:r.x,y,width:x-r.x,height:bottom-y},{x:right,y,width:r.x+r.width-right,height:bottom-y}].filter(p=>p.width>0&&p.height>0);
      };
      // Clip every covered fragment, not just its midpoint: the skip link can
      // cover half of a brand's second text line. Its hidden half has no ink
      // contrast to evaluate. Fixed layers retain their real viewport bounds.
      return paints.flatMap(p=>{
        const element=document.querySelector<HTMLElement>(`[data-av-contrast-id="${p.id}"]`)!;let fragments=[p.rect];
        for(const overlay of overlays)if(overlay.level>level(element)&&!overlay.element.contains(element)&&!element.contains(overlay.element))fragments=fragments.flatMap(r=>subtract(r,overlay.rect));
        return fragments.map(r=>({...p,rect:r}));
      }).filter(p=>p.rect.width>0&&p.rect.height>0&&p.rect.x+p.rect.width>0&&p.rect.x<innerWidth&&p.rect.y+p.rect.height>0);
    },{focus});
    const masking=await page.addStyleTag({content:'[data-av-contrast-id] { -webkit-text-fill-color:transparent !important; text-shadow:none !important; outline-color:transparent !important; caret-color:transparent !important; } [data-av-contrast-id]::placeholder,[data-av-contrast-id]::file-selector-button {-webkit-text-fill-color:transparent !important;} [data-av-contrast-probe] {pointer-events:none !important;}'});
    const background=await page.screenshot({fullPage:true,animations:'disabled',caret:'hide',scale:'css'});
    await page.evaluate(paints=>{
      for(const paint of paints){
        if(!paint.color||paint.kind==='check'||paint.kind==='selection')continue;
        const element=document.querySelector<HTMLElement>(`[data-av-contrast-id="${paint.id}"]`)!;
        const native=element.matches('input,textarea,select'),parent=native?element.parentElement!:element;
        if(getComputedStyle(parent).position==='static'){
          if(!parent.hasAttribute('data-av-contrast-style'))parent.setAttribute('data-av-contrast-style',parent.getAttribute('style')??'');parent.style.position='relative';
        }
        const probe=document.createElement('span');probe.setAttribute('data-av-contrast-probe','');probe.setAttribute('aria-hidden','true');
        // Focus swatches must paint above adjacent ordinary backgrounds, while
        // staying below the application's fixed layers in the same opacity
        // context. Otherwise an occluding sibling is mistaken for focus ink.
        probe.style.cssText=`position:absolute!important;left:0!important;top:0!important;width:${paint.rect.width}px!important;height:${paint.rect.height}px!important;background:${paint.color}!important;z-index:${paint.kind==='focus'?'1':'auto'}!important;border:0!important;padding:0!important;margin:0!important;border-radius:0!important;`;
        if(native){const style=getComputedStyle(element);probe.style.opacity=String(Number(style.opacity)*(paint.kind==='placeholder'?Number(getComputedStyle(element,'::placeholder').opacity):1));}
        parent.append(probe);const origin=probe.getBoundingClientRect();probe.style.setProperty('left',paint.rect.x-scrollX-origin.left+'px','important');probe.style.setProperty('top',paint.rect.y-scrollY-origin.top+'px','important');
      }
    },paints);
    const foreground=await page.screenshot({fullPage:true,animations:'disabled',caret:'hide',scale:'css'});
    const result=await page.evaluate(async({background,foreground,paints})=>{
      const decode=async(data:string)=>{const raw=Uint8Array.from(atob(data),c=>c.charCodeAt(0)),bitmap=await createImageBitmap(new Blob([raw],{type:'image/png'}));const canvas=new OffscreenCanvas(bitmap.width,bitmap.height),ctx=canvas.getContext('2d')!;ctx.drawImage(bitmap,0,0);bitmap.close();return {width:canvas.width,height:canvas.height,data:ctx.getImageData(0,0,canvas.width,canvas.height).data};};
      const bg=await decode(background),fg=await decode(foreground);
      if(bg.width!==fg.width||bg.height!==fg.height)throw new Error('T040: el layout cambió entre capturas.');
      const pixel=(image:typeof bg,x:number,y:number)=>{const i=(Math.floor(y)*image.width+Math.floor(x))*4;return Array.from(image.data.slice(i,i+3));};
      const lum=(rgb:number[])=>rgb.map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
      const ratio=(a:number[],b:number[])=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
      const samples:ContrastSample[]=[];
      for(const paint of paints){
        const r=paint.rect;let worst=Infinity,colors:number[][]=[],pixels=0;
        // Pixel centers are at index + .5. Keep fully covered pixels: applying
        // another half-pixel inset to their indices drops a whole 2px strip.
        const left=Math.max(0,Math.ceil(r.x)),top=Math.max(0,Math.ceil(r.y)),right=Math.min(bg.width,Math.floor(r.x+r.width)),bottom=Math.min(bg.height,Math.floor(r.y+r.height));
        if(paint.kind==='check'){
          const counts=new Map<string,{rgb:number[];count:number}>();
          // Include the complete native perimeter, not the inset used to avoid
          // antialiasing on text probes: otherwise the true 1px border is lost.
          for(let y=Math.max(0,Math.floor(r.y));y<Math.min(bg.height,Math.ceil(r.y+r.height));y++)for(let x=Math.max(0,Math.floor(r.x));x<Math.min(bg.width,Math.ceil(r.x+r.width));x++){const rgb=pixel(bg,x,y),key=rgb.join(',');const prior=counts.get(key);counts.set(key,{rgb,count:(prior?.count??0)+1});pixels++;}
          const core=[...counts.values()].sort((a,b)=>b.count-a.count).slice(0,2);
          if(core.length===2){worst=ratio(core[0].rgb,core[1].rgb);colors=core.map(c=>c.rgb);}else pixels=0;
        }else for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
          const reference=paint.reference;if(reference&&(reference.x<0||reference.y<0||reference.x>=bg.width||reference.y>=bg.height))continue;
          const a=pixel(paint.kind==='selection'?bg:fg,x,y),b=pixel(bg,reference?.x??x,reference?.y??y),value=ratio(a,b);pixels++;
          if(value<worst){worst=value;colors=[a,b];}
        }
        if(pixels)samples.push({kind:paint.kind,element:paint.element,minimum:paint.minimum,exempt:paint.exempt,ratio:worst,foreground:colors[0],background:colors[1],pixels});
      }
      const unsupportedGraphics=[...document.querySelectorAll('svg:not([aria-hidden=true]),canvas,img')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>e.tagName);
      return {samples,width:bg.width,height:bg.height,focusControls:new Set(paints.filter(p=>p.kind==='focus').map(p=>p.id)).size,unsupportedGraphics};
    },{background:background.toString('base64'),foreground:foreground.toString('base64'),paints});
    await masking.evaluate(element=>{element.parentNode?.removeChild(element);});
    return result;
  }finally{
    await page.evaluate(()=>{
      document.querySelectorAll('[data-av-contrast-probe]').forEach(e=>e.remove());
      document.querySelectorAll<HTMLElement>('[data-av-contrast-style]').forEach(e=>{const original=e.getAttribute('data-av-contrast-style')!;if(original)e.setAttribute('style',original);else e.removeAttribute('style');e.removeAttribute('data-av-contrast-style');});
      document.querySelectorAll('[data-av-contrast-id]').forEach(e=>e.removeAttribute('data-av-contrast-id'));
      document.querySelectorAll('style').forEach(e=>{if(e.textContent?.startsWith('[data-av-contrast-id] {'))e.remove();});
    });
  }
}
export async function assertRenderedContrast(page:Page,scene:string,options:{focus?:boolean;currentFocusOnly?:boolean}={}){
  const result=await measureRenderedContrast(page,options),failures=result.samples.filter(s=>!s.exempt&&s.ratio<s.minimum);
  if(process.env.POLISH_CONTRAST_DIR){mkdirSync(process.env.POLISH_CONTRAST_DIR,{recursive:true});appendFileSync(process.env.POLISH_CONTRAST_DIR+'/measurements.jsonl',JSON.stringify({scene,viewportWidth:page.viewportSize()!.width,...result})+'\n');}
  expect(result.samples.length,scene+' measured paint').toBeGreaterThan(0);
  expect(result.unsupportedGraphics,scene+' graphics need explicit review').toEqual([]);
  expect(failures,scene+' contrast (unrounded)').toEqual([]);return result;
}
/** Existing command regressions also enforce contrast at their actual state.
 * The environment variable controls the sanitized artifact, never the assert. */
export async function contrastCheckpoint(page:Page,scene:string){await assertRenderedContrast(page,scene);}
/** Chromium's real :hover paint, forced through CDP so a full-page capture can
 * inspect a control below the viewport without moving the pointer onto another
 * element when returning to the document origin. No product event is emitted. */
export async function assertHoveredContrast(page:Page,selector:string,scene:string){
  const session=await page.context().newCDPSession(page);let nodeId:number|undefined;
  try{
    await session.send('DOM.enable');await session.send('CSS.enable');
    const document=await session.send('DOM.getDocument',{depth:0});
    const node=await session.send('DOM.querySelector',{nodeId:document.root.nodeId,selector});nodeId=node.nodeId;expect(nodeId,scene+' hover target').toBeGreaterThan(0);
    await session.send('CSS.forcePseudoState',{nodeId,forcedPseudoClasses:['hover']});
    return await assertRenderedContrast(page,scene,{focus:false});
  }finally{if(nodeId)await session.send('CSS.forcePseudoState',{nodeId,forcedPseudoClasses:[]});await session.detach();}
}

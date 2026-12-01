import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ApiFailure } from '../../shared/api-client';
import { readVideoAccess } from './api';
import type { ClassVideoAccess, ConfiguredClassVideo } from './api';

interface Handle {destroy():void;play():void}
interface MountOptions {
  src:string;scriptSrc:string;origin:string;referrerPolicy:'strict-origin';autoplay:false;
  onReady():void;onStateChange(state:number):void;onError(code:number):void;onAutoplayBlocked():void;
}
interface Driver {load(signal:AbortSignal):Promise<void>;mount(options:MountOptions):Promise<Handle>}
export interface PlaybackApi {scope(signal:AbortSignal):{video(id:string):Promise<ClassVideoAccess>}}
type Phase='IDLE'|'LOADING'|'NOT_CONFIGURED'|'CLASS_NOT_LIVE'|'READY'|'PLAYING'|'PAUSED'|'BUFFERING'|'ENDED'|'BLOCKED'|'ERROR'|'DENIED'|'HIDDEN'|'DISPOSED';
interface State {readonly phase:Phase;readonly reference:ConfiguredClassVideo|null;readonly errorCode?:number}
export const videoWarning='Video de prueba con YouTube. Su enlace puede compartirse fuera de la plataforma';
export function createVideoPlayerController(api:PlaybackApi,options:{classId:string;origin:string;driver:Driver;onDenied?():void}) {
  let state:State=Object.freeze({phase:'IDLE',reference:null}),visible=true,disposed=false,busy=false,epoch=0,playerEpoch=0;
  let handle:Handle|undefined,request:AbortController|undefined,timer:ReturnType<typeof setTimeout>|undefined,deadline:ReturnType<typeof setTimeout>|undefined,readyDeadline:ReturnType<typeof setTimeout>|undefined;
  let retryAt=0,failures=0,accessDenied=false;
  const listeners=new Set<()=>void>();
  const update=(s:State)=>{state=Object.freeze(s);for(const listener of listeners)listener();};
  const cancelTimer=()=>{if(timer!==undefined)clearTimeout(timer);timer=undefined;};
  const destroy=()=>{playerEpoch++;clearTimeout(readyDeadline);readyDeadline=undefined;const old=handle;handle=undefined;
    try{old?.destroy();}catch{/* The browser driver removes its iframe in finally. */}};
  const denied=()=>accessDenied;
  function validOrigin() {
    const u=new URL(options.origin);
    return u.origin===options.origin&&!u.username&&!u.password&&(u.protocol==='https:'||u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname));
  }
  async function refresh() {
    if(disposed||!visible||busy||accessDenied||Date.now()<retryAt)return;
    busy=true;cancelTimer();const current=++epoch;request=new AbortController();const signal=request.signal;
    const timeout=setTimeout(()=>{if(current!==epoch||disposed)return;request?.abort();destroy();update({phase:'ERROR',reference:null});},15000);deadline=timeout;
    let delay=5000;
    const bounded=<T,>(promise:Promise<T>)=>new Promise<T>((resolve,reject)=>{
      const abort=()=>reject(new Error('authorization timeout'));signal.addEventListener('abort',abort,{once:true});
      void promise.then(v=>{signal.removeEventListener('abort',abort);resolve(v);},e=>{signal.removeEventListener('abort',abort);reject(e);});
      if(signal.aborted)abort();
    });
    try {
      if(!validOrigin())throw new Error('origin');
      if(!state.reference)update({phase:'LOADING',reference:null});
      const value=readVideoAccess(await bounded(api.scope(signal).video(options.classId)));
      if(disposed||!visible||current!==epoch||signal.aborted)return;
      failures=0;retryAt=0;
      if(value.status!=='CONFIGURED'){destroy();update({phase:value.status,reference:null});return;}
      if(handle&&state.phase!=='ERROR'&&state.reference?.videoId===value.videoId&&state.reference.revision===value.revision) {
        update({...state,reference:value});return;
      }
      destroy();const instance=playerEpoch;
      update({phase:'LOADING',reference:value});
      await bounded(options.driver.load(signal));
      if(disposed||!visible||current!==epoch||signal.aborted)return;
      const active=()=>!disposed&&visible&&!signal.aborted&&instance===playerEpoch&&state.reference!==null;
      const phase=(next:Phase)=>{if(active())update({phase:next,reference:state.reference});};
      readyDeadline=setTimeout(()=>{if(active()){
        epoch++;busy=false;request?.abort();cancelTimer();clearTimeout(deadline);deadline=undefined;destroy();update({phase:'ERROR',reference:null});
      }},10000);
      const src=new URL('https://www.youtube.com/embed/'+value.videoId);
      src.searchParams.set('enablejsapi','1');src.searchParams.set('origin',options.origin);src.searchParams.set('autoplay','0');
      const mounting=options.driver.mount({src:src.href,scriptSrc:'https://www.youtube.com/iframe_api',origin:options.origin,referrerPolicy:'strict-origin',autoplay:false,
        onReady:()=>{if(active()){clearTimeout(readyDeadline);readyDeadline=undefined;phase('READY');}},onStateChange:s=>{const p=({0:'ENDED',1:'PLAYING',2:'PAUSED',3:'BUFFERING'} as const)[s as 0|1|2|3];if(p)phase(p);},
        onError:code=>{if(active())update({phase:'ERROR',reference:state.reference,errorCode:code});},onAutoplayBlocked:()=>phase('BLOCKED')}).then(raw=>{
          let removed=false;const once={play:()=>{if(!removed)raw.play();},destroy:()=>{if(!removed){removed=true;raw.destroy();}}};
          if(!active()||current!==epoch||signal.aborted)once.destroy();return once;
        });
      const mounted=await bounded(mounting);
      if(!active()||current!==epoch||signal.aborted){mounted.destroy();return;}
      handle=mounted;
    } catch(error) {
      if(disposed||!visible||current!==epoch)return;
      destroy();const denied=error instanceof ApiFailure&&[401,403,404].includes(error.status);
      accessDenied=denied;
      failures++;delay=error instanceof ApiFailure&&error.retryAfterSeconds!==undefined?Math.max(5000,error.retryAfterSeconds*1000):Math.min(60000,5000*2**Math.min(failures,4));
      retryAt=error instanceof ApiFailure&&error.retryAfterSeconds!==undefined?Date.now()+delay:0;
      update({phase:denied?'DENIED':'ERROR',reference:null});
      if(denied)options.onDenied?.();
    } finally {
      clearTimeout(timeout);if(deadline===timeout)deadline=undefined;
      if(current===epoch){busy=false;if(!disposed&&visible&&!denied())timer=setTimeout(()=>{void refresh();},delay);}
    }
  }
  return {
    snapshot:()=>state,subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};},refresh,
    play(){if(handle&&state.reference&&!['ERROR','DENIED','HIDDEN','DISPOSED','LOADING'].includes(state.phase))handle.play();},
    setVisible(value:boolean){if(disposed||visible===value)return;visible=value;
      if(!value){epoch++;busy=false;request?.abort();cancelTimer();clearTimeout(deadline);deadline=undefined;destroy();update({phase:accessDenied?'DENIED':'HIDDEN',reference:null});}
      else if(!accessDenied){if(Date.now()<retryAt){update({phase:'ERROR',reference:null});timer=setTimeout(()=>{void refresh();},retryAt-Date.now());}else void refresh();}
    },
    dispose(){if(disposed)return;disposed=true;epoch++;request?.abort();cancelTimer();clearTimeout(deadline);deadline=undefined;destroy();update({phase:'DISPOSED',reference:null});listeners.clear();},
  };
}
export type VideoPlayerController=ReturnType<typeof createVideoPlayerController>;
const messages:Record<Phase,string>={IDLE:'Video pendiente de consulta.',LOADING:'Comprobando acceso al video…',NOT_CONFIGURED:'Video aún no habilitado.',CLASS_NOT_LIVE:'La clase no está en curso.',READY:'Reproductor preparado. Pulsa reproducir para comprobar la señal.',PLAYING:'Reproduciendo video.',PAUSED:'Video en pausa.',BUFFERING:'Cargando video…',ENDED:'El video ha terminado.',BLOCKED:'El navegador bloqueó la reproducción. Pulsa reproducir.',ERROR:'No se pudo confirmar el video. Comprueba la señal y vuelve a consultar.',DENIED:'El acceso al video ya no está disponible.',HIDDEN:'Video detenido mientras esta página está oculta.',DISPOSED:'Video detenido.'};
export function VideoPlayerView({controller}:{readonly controller:VideoPlayerController}) {
  const s=useSyncExternalStore(controller.subscribe,controller.snapshot,controller.snapshot);
  return <section aria-label="Video de la clase"><p>{videoWarning}</p><p role={s.phase==='ERROR'||s.phase==='DENIED'?'alert':'status'}>{messages[s.phase]}{s.errorCode!==undefined&&` Código del proveedor: ${s.errorCode}.`}</p>
    {s.reference&&<button type="button" disabled={s.phase==='LOADING'||s.phase==='ERROR'} onClick={()=>controller.play()}>Reproducir video</button>}
    {s.phase==='ERROR'&&<button type="button" onClick={()=>void controller.refresh()}>Consultar video</button>}
  </section>;
}

interface YTPlayer {destroy():void;playVideo():void}
interface YTApi {Player:new(iframe:HTMLIFrameElement,options:{events:{onReady():void;onStateChange(e:{data:number}):void;onError(e:{data:number}):void;onAutoplayBlocked():void}})=>YTPlayer}
type YTWindow=Window&{YT?:YTApi;onYouTubeIframeAPIReady?:()=>void};
let loader:Promise<void>|undefined;
function loadProvider(signal:AbortSignal):Promise<void> {
  const win=window as YTWindow;
  if(signal.aborted)return Promise.reject(new Error('aborted'));
  if(win.YT?.Player)return Promise.resolve();
  if(!loader)loader=new Promise<void>((resolve,reject)=>{
    const prior=win.onYouTubeIframeAPIReady;
    const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.referrerPolicy='strict-origin';script.async=true;
    const finish=(error?:Error)=>{clearTimeout(deadline);win.onYouTubeIframeAPIReady=prior;script.onerror=null;if(error){script.remove();loader=undefined;reject(error);}else resolve();};
    const deadline=setTimeout(()=>finish(new Error('provider timeout')),10000);
    win.onYouTubeIframeAPIReady=()=>{prior?.();finish(win.YT?.Player?undefined:new Error('provider unavailable'));};
    script.onerror=()=>finish(new Error('provider unavailable'));document.head.append(script);
  });
  return new Promise<void>((resolve,reject)=>{
    const abort=()=>reject(new Error('aborted'));signal.addEventListener('abort',abort,{once:true});
    void loader!.then(()=>{signal.removeEventListener('abort',abort);if(!signal.aborted)resolve();},e=>{signal.removeEventListener('abort',abort);reject(e);});
  });
}
export function createBrowserVideoDriver(host:HTMLElement):Driver {
  return {load:loadProvider,async mount(options){
    const iframe=document.createElement('iframe');iframe.src=options.src;iframe.referrerPolicy=options.referrerPolicy;iframe.title='Video de prueba de la clase';
    iframe.allow='encrypted-media; fullscreen; picture-in-picture';iframe.allowFullscreen=true;iframe.style.width='100%';iframe.style.height='max(200px, min(56.25vw, 450px))';iframe.style.minWidth='200px';iframe.style.border='0';host.replaceChildren(iframe);
    const player=new (window as YTWindow).YT!.Player(iframe,{events:{onReady:options.onReady,onStateChange:e=>options.onStateChange(e.data),onError:e=>options.onError(e.data),onAutoplayBlocked:options.onAutoplayBlocked}});
    let destroyed=false;return {play(){if(!destroyed)player.playVideo();},destroy(){if(destroyed)return;destroyed=true;try{player.destroy();}finally{iframe.remove();host.replaceChildren();}}};
  }};
}
export function VideoPlayer({api,classId,onDenied}:{readonly api:PlaybackApi;readonly classId:string;readonly onDenied?:()=>void}) {
  const host=useRef<HTMLDivElement>(null),[controller,setController]=useState<VideoPlayerController>();
  useEffect(()=>{
    if(!host.current)return;
    const next=createVideoPlayerController(api,{classId,origin:location.origin,driver:createBrowserVideoDriver(host.current),onDenied});setController(next);
    const visibility=()=>next.setVisible(document.visibilityState==='visible');
    document.addEventListener('visibilitychange',visibility);visibility();if(document.visibilityState==='visible')void next.refresh();
    return()=>{document.removeEventListener('visibilitychange',visibility);next.dispose();};
  },[api,classId,onDenied]);
  return <div>{controller&&<VideoPlayerView controller={controller}/>}<div ref={host} className="class-video-host"/></div>;
}

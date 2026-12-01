import { createElement } from 'react';
import type { ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach,expect,test,vi } from 'vitest';
import { ApiFailure } from '../../shared/api-client';

// Contract-first T036. The glob resolves to an empty registry until T038;
// assertions fail for missing behavior, not a broken module import/config.
const modules=import.meta.glob<Record<string,unknown>>('./video-player.tsx');
const classId='11111111-1111-4111-8111-111111111111',origin='https://academy.example.invalid';
const reference={status:'CONFIGURED' as const,provider:'YOUTUBE_DEMO' as const,videoId:'test_id0001',revision:'1',checkedAt:'2026-11-19T12:00:00.000001Z',externalAccessLimited:true as const};
type Playback=typeof reference|{readonly status:'NOT_CONFIGURED'|'CLASS_NOT_LIVE'};
interface MountOptions {
  readonly src:string;readonly scriptSrc:string;readonly origin:string;readonly referrerPolicy:'strict-origin';readonly autoplay:false;
  readonly onReady:()=>void;readonly onStateChange:(state:number)=>void;readonly onError:(code:number)=>void;readonly onAutoplayBlocked:()=>void;
}
interface Handle {destroy():void;play():void}
interface VideoState {
  readonly phase:'IDLE'|'LOADING'|'NOT_CONFIGURED'|'CLASS_NOT_LIVE'|'READY'|'PLAYING'|'PAUSED'|'BUFFERING'|'ENDED'|'BLOCKED'|'ERROR'|'DENIED'|'HIDDEN'|'DISPOSED';
  readonly reference:typeof reference|null;readonly errorCode?:number;
}
interface Controller {
  snapshot():VideoState;subscribe(listener:()=>void):()=>void;
  refresh():Promise<void>;play():void;setVisible(visible:boolean):void;dispose():void;
}
interface Options {
  readonly classId:string;readonly origin:string;
  readonly onDenied?:()=>void;
  readonly driver:{load(signal:AbortSignal):Promise<void>;mount(options:MountOptions):Promise<Handle>};
}
interface ReadApi {scope(signal:AbortSignal):{video(id:string):Promise<Playback>}}
type Factory=(api:ReadApi,options:Options)=>Controller;
const pending=<T,>()=>{let resolve!:(v:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return {promise,resolve};};
const active:Controller[]=[];
afterEach(()=>{for(const controller of active.splice(0))controller.dispose();vi.useRealTimers();});
async function setup(value:unknown=reference,appOrigin=origin) {
  expect(modules['./video-player.tsx'],'T038 pending: video-player implementation must provide the real controller').toBeDefined();
  const module=await modules['./video-player.tsx']();
  expect(typeof module.createVideoPlayerController,'T038: missing video controller export').toBe('function');
  vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-19T12:00:00.000Z'));
  const read=vi.fn<()=>Promise<Playback>>().mockResolvedValue(value as Playback),signals:AbortSignal[]=[];
  const api:ReadApi={scope(signal){signals.push(signal);return {video:vi.fn(async(id:string)=>{expect(id).toBe(classId);return read();})};}};
  const handles:ReturnType<typeof handle>[]=[],mounts:MountOptions[]=[];
  function handle(){return {destroy:vi.fn(),play:vi.fn()};}
  const driver={load:vi.fn<Options['driver']['load']>().mockResolvedValue(undefined),mount:vi.fn<Options['driver']['mount']>().mockImplementation(async options=>{mounts.push(options);const h=handle();handles.push(h);return h;})};
  const onDenied=vi.fn(),controller=(module.createVideoPlayerController as Factory)(api,{classId,origin:appOrigin,driver,onDenied});active.push(controller);
  return {controller,read,signals,driver,mounts,handles,onDenied,View:module.VideoPlayerView as ComponentType<{controller:Controller}>};
}
test('VP01 authorization builds only the official embed, exact origin and explicit non-autoplay settings',async()=>{
  const s=await setup();await s.controller.refresh();expect(s.mounts).toHaveLength(1);
  const url=new URL(s.mounts[0].src);expect(url.origin).toBe('https://www.youtube.com');expect(url.pathname).toBe('/embed/test_id0001');
  expect(url.searchParams.get('enablejsapi')).toBe('1');expect(url.searchParams.get('origin')).toBe(origin);expect(url.searchParams.get('autoplay')).toBe('0');
  expect(s.mounts[0]).toMatchObject({scriptSrc:'https://www.youtube.com/iframe_api',origin,referrerPolicy:'strict-origin',autoplay:false});
  expect(s.handles[0].play).not.toHaveBeenCalled();
});
test.each(['NOT_CONFIGURED','CLASS_NOT_LIVE'] as const)('VP02 %s never mounts or loads a provider',async status=>{
  const s=await setup({status});await s.controller.refresh();expect(s.controller.snapshot()).toMatchObject({phase:status,reference:null});
  expect(s.driver.load).not.toHaveBeenCalled();expect(s.driver.mount).not.toHaveBeenCalled();
});
test.each([{...reference,videoId:'https://foreign.example.invalid/embed/x'},{...reference,videoId:'<iframe>'},
  {...reference,videoId:'javascript:x'},{...reference,videoId:'short'},{...reference,videoId:' test_id0001'},
  {...reference,revision:'0'},{...reference,externalAccessLimited:false},{...reference,provider:'OTHER'},
  {...reference,url:'https://foreign.example.invalid'},{...reference,origin:'https://foreign.example.invalid'},
  {...reference,checkedAt:'invalid'},{...reference,videoId:'test_id0001\n'},{...reference,revision:'1\n'}])('VP03 malformed or extra provider data cannot load a player: %j',async value=>{
  const s=await setup(value);await s.controller.refresh();expect(s.controller.snapshot()).toMatchObject({phase:'ERROR',reference:null});
  expect(s.driver.load).not.toHaveBeenCalled();expect(s.driver.mount).not.toHaveBeenCalled();
});
test.each(['javascript:alert(1)','https://user:pass@academy.example.invalid','https://academy.example.invalid/private','https://academy.example.invalid?token=x'])('VP04 refuses invalid application origin %s',async appOrigin=>{
  const s=await setup(reference,appOrigin);await s.controller.refresh();expect(s.driver.mount).not.toHaveBeenCalled();expect(s.controller.snapshot().reference).toBeNull();
});
test('VP05 ready differs from playing; playback requires user intent',async()=>{
  const s=await setup();await s.controller.refresh();expect(s.controller.snapshot().phase).not.toBe('PLAYING');
  s.mounts[0].onReady();expect(s.controller.snapshot().phase).toBe('READY');expect(s.handles[0].play).not.toHaveBeenCalled();
  s.controller.play();expect(s.handles[0].play).toHaveBeenCalledOnce();expect(s.controller.snapshot().phase).not.toBe('PLAYING');
  s.mounts[0].onStateChange(1);expect(s.controller.snapshot().phase).toBe('PLAYING');
  s.mounts[0].onStateChange(3);expect(s.controller.snapshot().phase).toBe('BUFFERING');
  s.mounts[0].onStateChange(2);expect(s.controller.snapshot().phase).toBe('PAUSED');
  s.mounts[0].onStateChange(0);expect(s.controller.snapshot().phase).toBe('ENDED');
});
test('VP06 browser-blocked playback offers explicit retry without repeated autoplay',async()=>{
  const s=await setup();await s.controller.refresh();s.mounts[0].onAutoplayBlocked();expect(s.controller.snapshot().phase).toBe('BLOCKED');expect(s.handles[0].play).not.toHaveBeenCalled();
});
test.each([2,5,100,101,150,153])('VP07 provider error %s is not accepted as playing or a permission denial',async code=>{
  const s=await setup();await s.controller.refresh();s.mounts[0].onError(code);
  expect(s.controller.snapshot()).toMatchObject({phase:'ERROR',errorCode:code});expect(s.controller.snapshot().phase).not.toBe('PLAYING');
});
test.each([401,403,404])('VP08 authority failure %s destroys the player and discards old callbacks',async status=>{
  const s=await setup();await s.controller.refresh();const old=s.mounts[0];s.read.mockRejectedValueOnce(new ApiFailure(status,status===401?'AUTH_REQUIRED':status===403?'FORBIDDEN':'NOT_FOUND','unsafe'));
  await s.controller.refresh();expect(s.handles[0].destroy).toHaveBeenCalledOnce();expect(s.controller.snapshot()).toMatchObject({phase:'DENIED',reference:null});
  expect(s.onDenied).toHaveBeenCalledOnce();
  old.onReady();old.onStateChange(1);expect(s.controller.snapshot()).toMatchObject({phase:'DENIED',reference:null});
  const calls=s.read.mock.calls.length;await vi.advanceTimersByTimeAsync(60000);expect(s.read).toHaveBeenCalledTimes(calls);
});
test('VP09 the five-second passive recheck has one request in flight',async()=>{
  const s=await setup();await s.controller.refresh();const wait=pending<Playback>();s.read.mockReturnValueOnce(wait.promise);
  await vi.advanceTimersByTimeAsync(5000);expect(s.read).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(5000);expect(s.read).toHaveBeenCalledTimes(2);
  wait.resolve(reference);await vi.advanceTimersByTimeAsync(0);expect(s.handles[0].play).not.toHaveBeenCalled();
});
test.each(['revision','videoId'] as const)('VP10 changed %s invalidates old player before mounting the replacement',async field=>{
  const s=await setup();await s.controller.refresh();const old=s.mounts[0];
  s.read.mockResolvedValueOnce({...reference,[field]:field==='revision'?'2':'test_id0002'});await s.controller.refresh();
  expect(s.handles[0].destroy).toHaveBeenCalledOnce();expect(s.mounts).toHaveLength(2);
  old.onStateChange(1);expect(s.controller.snapshot().phase).not.toBe('PLAYING');
});
test.each(['NOT_CONFIGURED','CLASS_NOT_LIVE'] as const)('VP11 transition to %s removes the reference and old player',async status=>{
  const s=await setup();await s.controller.refresh();s.read.mockResolvedValueOnce({status});await s.controller.refresh();
  expect(s.handles[0].destroy).toHaveBeenCalledOnce();expect(s.controller.snapshot()).toMatchObject({phase:status,reference:null});
});
test('VP12 hide stops polling and destroys player; showing first reauthorizes',async()=>{
  const s=await setup();await s.controller.refresh();s.controller.setVisible(false);
  expect(s.handles[0].destroy).toHaveBeenCalledOnce();expect(s.controller.snapshot()).toMatchObject({phase:'HIDDEN',reference:null});
  const calls=s.read.mock.calls.length;await vi.advanceTimersByTimeAsync(30000);expect(s.read).toHaveBeenCalledTimes(calls);
  s.controller.setVisible(true);await vi.advanceTimersByTimeAsync(0);expect(s.read.mock.calls.length).toBeGreaterThan(calls);
});
test('VP13 logout/disposal aborts authorization, clears reference and ignores late read',async()=>{
  const s=await setup(),wait=pending<Playback>();s.read.mockReturnValueOnce(wait.promise);const refresh=s.controller.refresh();s.controller.dispose();
  expect(s.signals[0].aborted).toBe(true);wait.resolve(reference);await refresh;
  expect(s.controller.snapshot()).toMatchObject({phase:'DISPOSED',reference:null});expect(s.driver.mount).not.toHaveBeenCalled();expect(vi.getTimerCount()).toBe(0);
});
test('VP14 late provider load cannot mount after disposal',async()=>{
  const s=await setup(),wait=pending<void>();s.driver.load.mockReturnValueOnce(wait.promise);const refresh=s.controller.refresh();
  await vi.advanceTimersByTimeAsync(0);expect(s.driver.load).toHaveBeenCalledOnce();s.controller.dispose();wait.resolve();await refresh;expect(s.driver.mount).not.toHaveBeenCalled();
});
test('VP15 loader timeout is recoverable without mounting or retaining a reference',async()=>{
  const s=await setup();s.driver.load.mockRejectedValueOnce(new Error('Provider initialization timeout'));await s.controller.refresh();
  expect(s.controller.snapshot()).toMatchObject({phase:'ERROR',reference:null});expect(s.driver.mount).not.toHaveBeenCalled();
});
test('VP16 late mounted handle is destroyed after disposal rather than retained',async()=>{
  const s=await setup(),wait=pending<Handle>(),late={destroy:vi.fn(),play:vi.fn()};s.driver.mount.mockReturnValueOnce(wait.promise);
  const refresh=s.controller.refresh();await vi.advanceTimersByTimeAsync(0);expect(s.driver.mount).toHaveBeenCalledOnce();s.controller.dispose();wait.resolve(late);await refresh;
  expect(late.destroy).toHaveBeenCalledOnce();expect(late.play).not.toHaveBeenCalled();expect(s.controller.snapshot().reference).toBeNull();
});
test('VP17 temporary failure removes stale player and rate limit delay is respected',async()=>{
  const s=await setup();await s.controller.refresh();s.read.mockRejectedValueOnce(new ApiFailure(429,'RATE_LIMITED','unsafe',30));await s.controller.refresh();
  expect(s.handles[0].destroy).toHaveBeenCalledOnce();expect(s.controller.snapshot()).toMatchObject({phase:'ERROR',reference:null});const calls=s.read.mock.calls.length;
  await vi.advanceTimersByTimeAsync(29000);expect(s.read).toHaveBeenCalledTimes(calls);
});
test('VP18 network failures are recoverable without implying authority or replaying a write',async()=>{
  const s=await setup();await s.controller.refresh();s.read.mockRejectedValueOnce(new Error('Private network data'));await s.controller.refresh();
  expect(s.handles[0].destroy).toHaveBeenCalledOnce();expect(s.controller.snapshot()).toMatchObject({phase:'ERROR',reference:null});
  await s.controller.refresh();expect(s.mounts).toHaveLength(2);expect(s.handles[1].play).not.toHaveBeenCalled();
});
test('VP19 view warns about the shareable external link and never calls a ready player playing',async()=>{
  const s=await setup();await s.controller.refresh();s.mounts[0].onReady();expect(typeof s.View).toBe('function');
  const html=renderToStaticMarkup(createElement(s.View,{controller:s.controller}));
  expect(html).toContain('Video de prueba con YouTube');expect(html).toContain('Su enlace puede compartirse fuera de la plataforma');
  expect(html).not.toContain('Reproduciendo');expect(html).not.toContain('video protegido');
});
test('VP20 authorization timeout removes playback and releases the single-flight slot before a late read',async()=>{
  const s=await setup();await s.controller.refresh();const wait=pending<Playback>();s.read.mockReturnValueOnce(wait.promise);
  const refresh=s.controller.refresh();await vi.advanceTimersByTimeAsync(15000);await refresh;
  expect(s.handles[0].destroy).toHaveBeenCalledOnce();expect(s.controller.snapshot()).toMatchObject({phase:'ERROR',reference:null});
  await s.controller.refresh();expect(s.mounts).toHaveLength(2);wait.resolve(reference);await vi.advanceTimersByTimeAsync(0);expect(s.mounts).toHaveLength(2);
});
test('VP21 mounted handle arriving after timeout is destroyed exactly once',async()=>{
  const s=await setup(),wait=pending<Handle>(),late={destroy:vi.fn(),play:vi.fn()};s.driver.mount.mockReturnValueOnce(wait.promise);
  const refresh=s.controller.refresh();await vi.advanceTimersByTimeAsync(15000);await refresh;expect(s.controller.snapshot().reference).toBeNull();
  wait.resolve(late);await vi.advanceTimersByTimeAsync(0);expect(late.destroy).toHaveBeenCalledOnce();s.controller.dispose();expect(late.destroy).toHaveBeenCalledOnce();
});
test('VP22 Retry-After also prevents an early manual refresh from bypassing the rate limit',async()=>{
  const s=await setup();s.read.mockRejectedValueOnce(new ApiFailure(429,'RATE_LIMITED','unsafe',30));await s.controller.refresh();
  await s.controller.refresh();expect(s.read).toHaveBeenCalledOnce();await vi.advanceTimersByTimeAsync(30000);expect(s.read).toHaveBeenCalledTimes(2);
});
test('VP23 manual recovery after provider failure replaces the instance without autoplay',async()=>{
  const s=await setup();await s.controller.refresh();s.mounts[0].onError(153);await s.controller.refresh();
  expect(s.handles[0].destroy).toHaveBeenCalledOnce();expect(s.mounts).toHaveLength(2);expect(s.handles[1].play).not.toHaveBeenCalled();
});
test('VP24 an iframe that never becomes ready is removed after the bounded readiness wait',async()=>{
  const s=await setup();await s.controller.refresh();await vi.advanceTimersByTimeAsync(10000);
  expect(s.controller.snapshot()).toMatchObject({phase:'ERROR',reference:null});expect(s.handles[0].destroy).toHaveBeenCalledOnce();
  const calls=s.read.mock.calls.length;await vi.advanceTimersByTimeAsync(30000);expect(s.read).toHaveBeenCalledTimes(calls);
  await s.controller.refresh();expect(s.mounts).toHaveLength(2);expect(s.handles[1].play).not.toHaveBeenCalled();
});
test('VP25 visibility changes never automatically reconnect a denied session',async()=>{
  const s=await setup();s.read.mockRejectedValueOnce(new ApiFailure(403,'FORBIDDEN','unsafe'));await s.controller.refresh();
  s.controller.setVisible(false);s.controller.setVisible(true);await vi.advanceTimersByTimeAsync(60000);
  expect(s.read).toHaveBeenCalledOnce();expect(s.controller.snapshot()).toMatchObject({phase:'DENIED',reference:null});
});
test('VP26 visibility resume preserves Retry-After and eventually reauthorizes',async()=>{
  const s=await setup();s.read.mockRejectedValueOnce(new ApiFailure(429,'RATE_LIMITED','unsafe',30));await s.controller.refresh();
  s.controller.setVisible(false);await vi.advanceTimersByTimeAsync(10000);s.controller.setVisible(true);await vi.advanceTimersByTimeAsync(19000);
  expect(s.read).toHaveBeenCalledOnce();await vi.advanceTimersByTimeAsync(1000);expect(s.read).toHaveBeenCalledTimes(2);
});

import { renderToStaticMarkup } from 'react-dom/server';
import { expect,test,vi } from 'vitest';
import { ApiFailure } from '../../shared/api-client';
import type { ApiClient } from '../../shared/api-client';
import { createStudentClassesApi } from './api';
import type { StudentClass } from './api';
import { ClassroomContent,createClassroomController,StudentReadNotice } from './classroom';

const id='11111111-1111-4111-8111-111111111111',groupId='22222222-2222-4222-8222-222222222222',at='2026-11-18T12:00:00.123456Z';
const resource:StudentClass={id,groupId,title:'Clase <script>inert</script>',description:'Texto',state:'LIVE',revision:'2',viewVersion:'2',createdAt:at,updatedAt:at,startedAt:at,finishedAt:null,cancelledAt:null};
function client(request=vi.fn<ApiClient['request']>().mockResolvedValue(resource)) {return createStudentClassesApi({request:request as ApiClient['request']});}
function pending<T>() {let resolve!:(value:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return {promise,resolve};}

test.each([{status:'CONFIGURED',videoId:'abcdefghijk'},{status:'NOT_CONFIGURED',url:'https://example.invalid'},
  {status:'NOT_CONFIGURED',token:'secret'},{status:'CLASS_NOT_LIVE',provider:'YOUTUBE_DEMO'},{status:'UNKNOWN'},null])('rejects unexpected video projection %j',async value=>{
  const fetcher=vi.fn<ApiClient['request']>().mockResolvedValue(value);await expect(client(fetcher).video(id)).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
});
test.each(['createdBy','actions','url','cancelled','wrong-id','bad-time'])('student projection rejects %s',async kind=>{
  const value={...resource,...(kind==='cancelled'?{state:'CANCELLED',startedAt:null,cancelledAt:at}:kind==='wrong-id'?{id:groupId}:kind==='bad-time'?{createdAt:'invalid'}:{[kind]:'extra'})};
  await expect(client(vi.fn<ApiClient['request']>().mockResolvedValue(value)).session(id)).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
});
test('student lists and group context accept only minimal authorized projections',async()=>{
  const group={id:groupId,name:'Grupo',courseName:'Curso'},request=vi.fn<ApiClient['request']>();
  const api=client(request);
  request.mockResolvedValueOnce({items:[group],page:1,pageSize:20,total:1});expect((await api.groups()).items).toEqual([group]);
  request.mockResolvedValueOnce({...group,canPrepare:false});await expect(api.group(groupId)).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
  request.mockResolvedValueOnce({...group,id});await expect(api.group(groupId)).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
  request.mockResolvedValueOnce({items:[{...resource,groupId:id}],page:1,pageSize:20,total:1});await expect(api.sessions(groupId)).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
});
test.each(['PREPARED','LIVE','FINISHED'] as const)('renders %s without implying playback or mounting a provider',state=>{
  const session={...resource,state,startedAt:state==='PREPARED'?null:at,finishedAt:state==='FINISHED'?at:null};
  const html=renderToStaticMarkup(<ClassroomContent session={session} video={{status:state==='LIVE'?'NOT_CONFIGURED':'CLASS_NOT_LIVE'}}/>);
  expect(html).toContain(state==='PREPARED'?'todavía no ha comenzado':state==='LIVE'?'Video aún no habilitado':'ha finalizado');
  expect(html).toContain('&lt;script&gt;');expect(html).not.toMatch(/<iframe|<script|youtube\.com/);expect(html).not.toContain('createdBy');
});
test('a concurrent lifecycle change requests a fresh read rather than claiming a video is ready',()=>{
  expect(renderToStaticMarkup(<ClassroomContent session={resource} video={{status:'CLASS_NOT_LIVE'}}/>)).toContain('estado de la clase cambió');
});
test.each([401,403,404])('video denial %s discards even successfully retrieved metadata',async status=>{
  const request=vi.fn<ApiClient['request']>().mockResolvedValueOnce(resource).mockRejectedValueOnce(new ApiFailure(status,status===401?'AUTH_REQUIRED':status===403?'FORBIDDEN':'NOT_FOUND','unsafe'));
  const controller=createClassroomController(client(request),id);await controller.load();
  expect(controller.snapshot()).toEqual({phase:'DENIED'});
  expect(renderToStaticMarkup(<StudentReadNotice phase="DENIED"/>)).not.toContain('unsafe');
});
test('refresh removes old metadata immediately and ignores older completions',async()=>{
  const first=pending<unknown>(),last=pending<unknown>(),signals:AbortSignal[]=[];
  const request=vi.fn<ApiClient['request']>().mockImplementation(async(_path,options)=>{signals.push(options!.signal!);return first.promise as never;});
  const controller=createClassroomController(client(request),id),one=controller.load();
  request.mockImplementationOnce(async()=>last.promise as never).mockResolvedValue({status:'NOT_CONFIGURED'});
  const two=controller.load();expect(signals[0].aborted).toBe(true);expect(controller.snapshot()).toEqual({phase:'LOADING'});
  last.resolve(resource);await two;expect(controller.snapshot().phase).toBe('READY');
  first.resolve({...resource,title:'Stale'});await one;expect(controller.snapshot().value?.session.title).toBe(resource.title);
});
test('dispose aborts requests and late results cannot restore a previous session',async()=>{
  const wait=pending<unknown>();let signal:AbortSignal|undefined;
  const request=vi.fn<ApiClient['request']>().mockImplementation(async(_path,options)=>{signal=options?.signal;return wait.promise as never;});
  const controller=createClassroomController(client(request),id),load=controller.load();controller.dispose();
  expect(signal?.aborted).toBe(true);wait.resolve(resource);await load;
  expect(controller.snapshot()).toEqual({phase:'DISPOSED'});
});
test('failed refresh removes the prior classroom and can be retried manually',async()=>{
  const request=vi.fn<ApiClient['request']>().mockResolvedValueOnce(resource).mockResolvedValueOnce({status:'NOT_CONFIGURED'});
  const controller=createClassroomController(client(request),id);await controller.load();expect(controller.snapshot().phase).toBe('READY');
  request.mockRejectedValueOnce(new Error('unsafe payload'));await controller.load();expect(controller.snapshot()).toEqual({phase:'ERROR'});
  request.mockResolvedValueOnce(resource).mockResolvedValueOnce({status:'NOT_CONFIGURED'});await controller.load();expect(controller.snapshot().phase).toBe('READY');
});
test('passive player denial clears classroom metadata and prevents a late read or another automatic load',async()=>{
  const wait=pending<unknown>(),request=vi.fn<ApiClient['request']>().mockResolvedValueOnce(resource).mockResolvedValueOnce({status:'NOT_CONFIGURED'});
  const controller=createClassroomController(client(request),id);await controller.load();expect(controller.snapshot().value?.session.id).toBe(id);
  request.mockReturnValueOnce(wait.promise as never);const read=controller.load();controller.deny();wait.resolve(resource);await read;
  expect(controller.snapshot()).toEqual({phase:'DENIED'});const calls=request.mock.calls.length;await controller.load();expect(request).toHaveBeenCalledTimes(calls);
});

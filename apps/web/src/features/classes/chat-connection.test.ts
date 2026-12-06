import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ApiFailure, type ApiClient } from '../../shared/api-client';
import { createChatApi } from './chat-api';
import { createChatConnection, classSocketOptions, type ChatSignalSocket } from './chat-connection';
import { chatClassId } from './chat.test-data';

class SignalSocket implements ChatSignalSocket {
  listeners=new Map<string,Array<(v?:unknown)=>void>>();connect=vi.fn();disconnect=vi.fn();
  on(event:string,listener:(v?:unknown)=>void){this.listeners.set(event,[...(this.listeners.get(event)??[]),listener]);}
  removeAllListeners(){this.listeners.clear();}
  fire(event:string,value?:unknown){for(const f of [...(this.listeners.get(event)??[])])f(value);}
}
const active:Array<ReturnType<typeof createChatConnection>>=[];
beforeEach(()=>vi.useFakeTimers());
afterEach(()=>{for(const c of active.splice(0))c.dispose();vi.useRealTimers();});
const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
function setup(signal?:AbortSignal){
  let visible=true,visibility=()=>{};
  const request=vi.fn<ApiClient['request']>().mockResolvedValue({ticket:'a'.repeat(43),expiresAt:'2027-01-01T00:00:30.000000Z'});
  const snapshot=vi.fn<(signal:AbortSignal)=>Promise<void>>().mockResolvedValue(undefined);
  const delta=vi.fn<(signal:AbortSignal)=>Promise<void>>().mockResolvedValue(undefined),onDenied=vi.fn();
  const sockets:SignalSocket[]=[],factory=vi.fn(()=>{const socket=new SignalSocket();sockets.push(socket);return socket;});
  const c=createChatConnection({api:createChatApi({request:request as ApiClient['request']},'STUDENT'),classId:chatClassId,
    snapshot,delta,onDenied,signal,socket:factory,visible:()=>visible,watchVisibility:f=>{visibility=f;return()=>{visibility=()=>{};};}});
  active.push(c);
  return {c,request,snapshot,delta,onDenied,sockets,factory,visibility(show:boolean){visible=show;visibility();}};
}
test('snapshot precedes namespace ticket; connect and empty notice request passive deltas, never writes',async()=>{
  const f=setup();f.c.start();await flush();expect(f.snapshot).toHaveBeenCalledTimes(1);expect(f.factory).toHaveBeenCalledTimes(1);
  expect(f.request.mock.calls[0]).toMatchObject(['/classes/sessions/'+chatClassId+'/socket-tickets',{method:'POST',body:{}}]);
  f.sockets[0].fire('connect');await flush();expect(f.c.snapshot()).toBe('CONNECTED');
  f.sockets[0].fire('sync.required',{});await flush();expect(f.delta).toHaveBeenCalledTimes(2);
  expect(f.snapshot).toHaveBeenCalledTimes(1);expect(f.request).toHaveBeenCalledTimes(1);
});
test('poll is every five seconds, reads are single flight and notice backlog is one flag',async()=>{
  const f=setup();f.c.start();await flush();await vi.advanceTimersByTimeAsync(4999);expect(f.delta).not.toHaveBeenCalled();
  let done!:()=>void;f.delta.mockImplementationOnce(()=>new Promise(resolve=>{done=resolve;}));
  await vi.advanceTimersByTimeAsync(1);expect(f.delta).toHaveBeenCalledTimes(1);
  for(let i=0;i<100;i++)f.sockets[0].fire('sync.required',{});
  await flush();expect(f.delta).toHaveBeenCalledTimes(1);done();await flush();expect(f.delta).toHaveBeenCalledTimes(2);
});
test('disconnect obtains a new ticket after backoff in the same generation without another snapshot',async()=>{
  const f=setup();f.c.start();await flush();f.sockets[0].fire('connect');await flush();f.sockets[0].fire('disconnect');
  expect(f.c.snapshot()).toBe('DEGRADED');await vi.advanceTimersByTimeAsync(999);expect(f.request).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);expect(f.request).toHaveBeenCalledTimes(2);expect(f.factory).toHaveBeenCalledTimes(2);
  expect(f.snapshot).toHaveBeenCalledTimes(1);expect(f.sockets[0].disconnect).toHaveBeenCalledTimes(1);
});
test('ticket 429 honors Retry-After while HTTP polling continues',async()=>{
  const f=setup();f.request.mockRejectedValueOnce(new ApiFailure(429,'RATE_LIMITED','safe',30));f.c.start();await flush();
  await vi.advanceTimersByTimeAsync(29999);expect(f.request).toHaveBeenCalledTimes(1);expect(f.delta.mock.calls.length).toBeGreaterThan(0);
  await vi.advanceTimersByTimeAsync(1);expect(f.request).toHaveBeenCalledTimes(2);
});
test('delta failures respect Retry-After despite repeated notices and retain the initialized snapshot',async()=>{
  const f=setup();f.c.start();await flush();f.delta.mockRejectedValueOnce(new ApiFailure(429,'RATE_LIMITED','safe',30));
  f.sockets[0].fire('sync.required',{});await flush();for(let i=0;i<10;i++)f.sockets[0].fire('sync.required',{});
  await vi.advanceTimersByTimeAsync(29999);expect(f.delta).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);expect(f.delta).toHaveBeenCalledTimes(2);expect(f.snapshot).toHaveBeenCalledTimes(1);
});
test.each([401,403,404])('denial %i from a delta stops all activity and retires the generation',async status=>{
  const f=setup();f.c.start();await flush();f.delta.mockRejectedValueOnce(new ApiFailure(status,'NOT_FOUND','safe'));
  f.sockets[0].fire('sync.required',{});await flush();expect(f.onDenied).toHaveBeenCalledTimes(1);expect(f.c.snapshot()).toBe('STOPPED');
  await vi.advanceTimersByTimeAsync(120000);expect(f.request).toHaveBeenCalledTimes(1);expect(f.delta).toHaveBeenCalledTimes(1);
});
test('hidden page stops connections/timers and resumes with delta and fresh ticket',async()=>{
  const f=setup();f.c.start();await flush();f.visibility(false);await vi.advanceTimersByTimeAsync(60000);
  expect(f.request).toHaveBeenCalledTimes(1);expect(f.delta).not.toHaveBeenCalled();f.visibility(true);await flush();
  expect(f.delta).toHaveBeenCalledTimes(1);expect(f.request).toHaveBeenCalledTimes(2);expect(f.snapshot).toHaveBeenCalledTimes(1);
});
test('dispose aborts an outstanding ticket; late response and old socket callbacks cannot reconnect',async()=>{
  const f=setup();let resolve!:(value:unknown)=>void;f.request.mockImplementationOnce(()=>new Promise(r=>{resolve=r;}) as never);
  f.c.start();await flush();const signal=f.request.mock.calls[0][1]!.signal!;f.c.dispose();expect(signal.aborted).toBe(true);
  resolve({ticket:'a'.repeat(43),expiresAt:'2027-01-01T00:00:30.000000Z'});await flush();await vi.advanceTimersByTimeAsync(60000);
  expect(f.factory).not.toHaveBeenCalled();expect(f.c.snapshot()).toBe('STOPPED');
});
test.each([{text:'private'},[],null])('socket payload %j cannot apply content and causes safe degradation',async body=>{
  const f=setup();f.c.start();await flush();f.sockets[0].fire('sync.required',body);expect(f.c.snapshot()).toBe('DEGRADED');
  expect(f.delta).not.toHaveBeenCalled();expect(f.sockets[0].disconnect).toHaveBeenCalledTimes(1);
});
test('namespace admission denial stops instead of reconnecting forever',async()=>{
  const f=setup();f.c.start();await flush();f.sockets[0].fire('connect_error',{data:{code:'NOT_FOUND'}});await vi.advanceTimersByTimeAsync(60000);
  expect(f.onDenied).toHaveBeenCalledTimes(1);expect(f.request).toHaveBeenCalledTimes(1);
});
test('a stalled read aborts at fifteen seconds and cannot block polling forever',async()=>{
  const f=setup();f.snapshot.mockImplementationOnce(()=>new Promise(()=>{}));f.c.start();await flush();
  const signal=f.snapshot.mock.calls[0][0];await vi.advanceTimersByTimeAsync(15000);
  expect(signal.aborted).toBe(true);expect(f.c.snapshot()).toBe('DEGRADED');
  await vi.advanceTimersByTimeAsync(5000);expect(f.snapshot).toHaveBeenCalledTimes(2);
});
test('a stalled ticket aborts and reconnects with a fresh request while passive reads continue',async()=>{
  const f=setup();f.request.mockImplementationOnce(()=>new Promise(()=>{}) as never);f.c.start();await flush();
  const signal=f.request.mock.calls[0][1]!.signal!;await vi.advanceTimersByTimeAsync(15000);expect(signal.aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(1000);expect(f.request).toHaveBeenCalledTimes(2);expect(f.factory).toHaveBeenCalledTimes(1);
});
test('transport is same-origin WebSocket only, explicit reconnect and zero retries/offline writes',()=>{
  expect(classSocketOptions).toMatchObject({path:'/api/v1/classes/socket.io',transports:['websocket'],reconnection:false,autoConnect:false,retries:0,upgrade:false,withCredentials:true});
  expect(classSocketOptions).not.toHaveProperty('query');
});
test('session retirement closes immediately and old socket callbacks cannot schedule reads/tickets',async()=>{
  const retirement=new AbortController(),f=setup(retirement.signal);f.c.start();await flush();f.sockets[0].fire('connect');await flush();
  const count=f.delta.mock.calls.length;retirement.abort();expect(f.sockets[0].disconnect).toHaveBeenCalledTimes(1);
  f.sockets[0].fire('sync.required',{});await vi.advanceTimersByTimeAsync(60000);
  expect(f.c.snapshot()).toBe('STOPPED');expect(f.request).toHaveBeenCalledTimes(1);expect(f.delta).toHaveBeenCalledTimes(count);
});
test('an already retired generation never starts a snapshot, ticket or socket',async()=>{
  const retirement=new AbortController();retirement.abort();const f=setup(retirement.signal);f.c.start();await flush();
  expect(f.snapshot).not.toHaveBeenCalled();expect(f.request).not.toHaveBeenCalled();expect(f.factory).not.toHaveBeenCalled();
});
test('with the socket connected the passive poll waits 30 s; after a disconnect it returns to 5 s',async()=>{
  const f=setup();f.c.start();await flush();f.sockets[0].fire('connect');await flush();
  const afterConnect=f.delta.mock.calls.length;
  await vi.advanceTimersByTimeAsync(29999);expect(f.delta).toHaveBeenCalledTimes(afterConnect);
  await vi.advanceTimersByTimeAsync(1);expect(f.delta).toHaveBeenCalledTimes(afterConnect+1);
  f.sockets[0].fire('disconnect');expect(f.c.snapshot()).toBe('DEGRADED');
  const afterDrop=f.delta.mock.calls.length;
  await vi.advanceTimersByTimeAsync(5000);expect(f.delta.mock.calls.length).toBeGreaterThan(afterDrop);
});

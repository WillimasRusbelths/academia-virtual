import { afterAll, beforeAll, expect, test } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import { classesChatFixture, type ClassesChatFixture } from '../support/classes-chat-fixture.js';
import { attachClassSocket, CLASS_NOTICE_WINDOW_MS, type ClassSocketLease } from '../../src/modules/classes/entrypoints/realtime/class-socket.js';
import type { createClassesFoundation } from '../../src/app.module.js';
import { SessionCookie } from '../../src/http/session-cookie.js';
import { PostgresSessionStore } from '../../src/modules/identity/infrastructure/session-store.js';
import type { SessionActor } from '../../src/modules/authorization/public/session.js';

// Explicit isolated attachment to the real API/PG server. This is not main.ts
// wiring or T055 admission limits/sweep. Every positive admission uses the real
// session store, transaction authority and the HTTP-issued ticket hash map.
let f: ClassesChatFixture, gateway: ReturnType<typeof attachClassSocket>;
let root: ReturnType<typeof createClassesFoundation>, releases=0;
let negativeTicket:string;
const sockets: Socket[]=[];
beforeAll(async()=>{
  f=await classesChatFixture('socket',{isolatedAdapter:true});root=f.http.app.get('CLASSES_FOUNDATION');
  const sessions=new PostgresSessionStore(f.http.database.pool),cookie=new SessionCookie(f.f.environment);
  async function authorize(actor:SessionActor,id:string){
    return root.run(actor,actor.role==='ADMIN'?'classes:manage-all':actor.role==='TEACHER'?'classes:manage-own':'classes:participate-enrolled',
      {kind:'CLASS',id},'READ',async c=>{await c.chat.changes(id,{after:'0',limit:1});return c.decision.at;});
  }
  gateway=attachClassSocket(f.http.app.getHttpServer(),f.http.origin,{
    async authenticate(request){const secret=cookie.read(request.headers.cookie);return secret?sessions.lookup(secret):null;},
    async open(actor,id,ticket):Promise<ClassSocketLease>{
      const at=await authorize(actor,id);
      if(!root.socketTickets.consume(ticket,actor,id,at))throw {code:'NOT_FOUND'};
      return {async revalidate(){await authorize(actor,id);},release(){releases++;}};
    },
  });
  negativeTicket=await ticket();
},120000);
afterAll(async()=>{for(const socket of sockets)socket.disconnect();try{await gateway?.close();}finally{await f?.cleanup();}});
async function ticket(secret=f.f.student.secret,id=f.f.live.id){
  const response=await f.request('POST',`/sessions/${id}/socket-tickets`,{},secret);expect(response.status).toBe(200);
  return (await response.json()).data.ticket as string;
}
function client(ticket:string,options:{origin?:string|null;secret?:string;classId?:string;extra?:object;path?:string;transport?:'websocket'|'polling';namespace?:string;query?:Record<string,string>}={}){
  const headers:Record<string,string>={Cookie:`${f.http.cookie.name}=${options.secret??f.f.student.secret}`};
  if(options.origin!==null)headers.Origin=options.origin??f.http.origin;
  const socket=io(f.http.url+(options.namespace??'/classes'),{path:options.path??'/api/v1/classes/socket.io',
    transports:[options.transport??'websocket'],extraHeaders:headers,forceNew:true,reconnection:false,autoConnect:false,timeout:1000,
    auth:{classId:options.classId??f.f.live.id,ticket,...options.extra},query:options.query});sockets.push(socket);return socket;
}
function outcome(socket:Socket):Promise<'CONNECTED'|'DENIED'>{return new Promise(resolve=>{
  const timer=setTimeout(()=>{socket.disconnect();resolve('DENIED');},1800);
  socket.once('connect',()=>{clearTimeout(timer);resolve('CONNECTED');});socket.once('connect_error',()=>{clearTimeout(timer);socket.disconnect();resolve('DENIED');});socket.connect();
});}
function next(socket:Socket,event:string):Promise<unknown>{return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('Expected protocol event did not arrive.')),2500);
  socket.once(event,value=>{clearTimeout(timer);resolve(value);});
});}
test('real Socket.IO connects by WebSocket, sends only empty notices, has no recovery and releases once',async()=>{
  const socket=client(await ticket()),notice=next(socket,'sync.required');let connectKeys:string[]=[];
  socket.io.on('packet',packet=>{if(packet.type===0&&packet.nsp==='/classes'&&packet.data&&typeof packet.data==='object')connectKeys=Object.keys(packet.data).sort();});
  expect(await outcome(socket)).toBe('CONNECTED');
  expect(await notice).toEqual({});expect(socket.io.engine.transport.name).toBe('websocket');
  expect(Boolean(socket.recovered)).toBe(false);expect(connectKeys).toEqual(['sid']);
  const changed=next(socket,'sync.required');gateway.changed(f.f.live.id);expect(await changed).toEqual({});
  const before=releases,closed=next(socket,'disconnect');socket.disconnect();await closed;
  await new Promise(resolve=>setTimeout(resolve,30));expect(releases).toBe(before+1);
});
test.each([null,'https://foreign.example.invalid'])('missing/foreign Origin %j is denied',async origin=>{
  expect(await outcome(client(negativeTicket,{origin}))).toBe('DENIED');
});
test.each(['cookie','auth','class','query','polling','path','root'] as const)('closed protocol rejects %s',async kind=>{
  const options=kind==='cookie'?{secret:''}:kind==='auth'?{extra:{role:'ADMIN'}}:kind==='class'?{classId:f.f.otherLive.id}
    :kind==='query'?{query:{ticket:'forbidden'}}:kind==='polling'?{transport:'polling' as const}:kind==='path'?{path:'/api/v1/classes/else'}:{namespace:'/'};
  expect(await outcome(client(negativeTicket,options))).toBe('DENIED');
});
test('HTTP-issued ticket is uniuso across two concurrent real namespace admissions',async()=>{
  const preserved=client(negativeTicket);expect(await outcome(preserved)).toBe('CONNECTED');preserved.disconnect();
  const secret=await ticket(),one=client(secret),two=client(secret);
  expect((await Promise.all([outcome(one),outcome(two)])).sort()).toEqual(['CONNECTED','DENIED']);one.disconnect();two.disconnect();
});
test('a business event disconnects without writing chat data',async()=>{
  const socket=client(await ticket());expect(await outcome(socket)).toBe('CONNECTED');
  const before=(await f.f.pool.query('SELECT count(*)::int AS n FROM "ClassMessage"')).rows[0].n;
  const closed=next(socket,'disconnect');socket.emit('message.send',{text:'No business write'});await closed;
  expect((await f.f.pool.query('SELECT count(*)::int AS n FROM "ClassMessage"')).rows[0].n).toBe(before);
});
test('revalidation failure closes before delivering any notice',async()=>{
  const socket=client(await ticket()),initial=next(socket,'sync.required');expect(await outcome(socket)).toBe('CONNECTED');await initial;
  const notices:unknown[]=[];socket.on('sync.required',v=>notices.push(v));
  await f.f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[f.f.student.sessionId]);
  const closed=next(socket,'disconnect');gateway.changed(f.f.live.id);await closed;expect(notices).toEqual([]);
});
test('a burst of changes in one class becomes one immediate notice plus one at the end of the window',async()=>{
  const secret=f.f.secondStudent.secret,socket=client(await ticket(secret),{secret}),first=next(socket,'sync.required');
  expect(await outcome(socket)).toBe('CONNECTED');await first;
  // Cierra cualquier ventana abierta por pruebas anteriores de la misma aula.
  await new Promise(resolve=>setTimeout(resolve,CLASS_NOTICE_WINDOW_MS+200));
  const notices:unknown[]=[];socket.on('sync.required',value=>notices.push(value));
  for(let i=0;i<10;i++)gateway.changed(f.f.live.id);
  await new Promise(resolve=>setTimeout(resolve,300));expect(notices).toEqual([{}]);
  await new Promise(resolve=>setTimeout(resolve,CLASS_NOTICE_WINDOW_MS+300));expect(notices).toEqual([{},{}]);
  // Sin cambios nuevos la ventana se cierra y el siguiente cambio vuelve a avisar al instante.
  await new Promise(resolve=>setTimeout(resolve,CLASS_NOTICE_WINDOW_MS+200));expect(notices).toHaveLength(2);
  const immediate=next(socket,'sync.required');gateway.changed(f.f.live.id);expect(await immediate).toEqual({});
  socket.disconnect();
},20000);

import {expect,test,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {ApiFailure} from '../../shared/api-client';
import {createChatApi} from './chat-api';
import type {ApiClient} from '../../shared/api-client';
import {createChatController,ChatView} from './chat';
import {chatSnapshot,chatMessage,chatClassId,chatCommandId,chatAt} from './chat.test-data';
const pending=<T,>()=>{let resolve!:(v:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return {promise,resolve};};
test('a late explicit refresh cannot replace an acknowledged moderation tombstone or restriction',async()=>{
  const {request,controller}=setup();await controller.refresh();const wait=pending<unknown>();request.mockImplementationOnce(()=>wait.promise as never);const read=controller.refresh();
  const {text:_,...message}=chatMessage();void _;controller.applyModeration({resource:{...message,hidden:true,viewVersion:'2'},command:{id:chatCommandId,replayed:false,result:'APPLIED',appliedRevision:null,appliedEventSeq:'2'}});
  wait.resolve({items:[],nextCursor:'1',highWatermark:'1',hasMore:false});await read;
  expect(controller.snapshot().data.messages[0]).not.toHaveProperty('text');expect(controller.snapshot().data.cursor).toBe('1');controller.dispose();
});
const result=()=>({resource:chatMessage(),command:{id:chatCommandId,replayed:false,result:'APPLIED',appliedRevision:null,appliedEventSeq:'1'}});
const emptyChanges={items:[],nextCursor:'1',highWatermark:'1',hasMore:false};
test('passive deltas keep draft and uncertain command while applying confirmed messages',async()=>{
  const {request,controller}=setup();await controller.synchronize(new AbortController().signal,true);controller.draft('Privado');
  request.mockRejectedValueOnce(new ApiFailure(503,'TEMPORARILY_UNAVAILABLE','lost'));await controller.send();
  request.mockResolvedValueOnce({...emptyChanges,items:[{type:'MESSAGE_SENT',eventSeq:'2',occurredAt:chatAt,message:chatMessage('2')}],nextCursor:'2',highWatermark:'2'});
  await controller.synchronize(new AbortController().signal);
  expect(controller.snapshot()).toMatchObject({draft:'Privado',delivery:'UNCERTAIN',commandId:chatCommandId,data:{cursor:'2'}});
  expect(controller.snapshot().data.messages).toHaveLength(2);expect(request.mock.calls.filter(c=>c[1]?.method==='POST')).toHaveLength(1);controller.dispose();
});
test('typing during a delta remains enabled and its late completion preserves the current draft',async()=>{
  const {request,controller}=setup();await controller.refresh();const wait=pending<unknown>();request.mockImplementationOnce(()=>wait.promise as never);
  const read=controller.synchronize(new AbortController().signal);controller.draft('Borrador nuevo');expect(controller.snapshot().busy).toBe(false);
  wait.resolve(emptyChanges);await read;expect(controller.snapshot().draft).toBe('Borrador nuevo');controller.dispose();
});
test('generation abort prevents a late snapshot from adopting text',async()=>{
  const retirement=new AbortController(),wait=pending<unknown>();const request=vi.fn<ApiClient['request']>().mockImplementation(()=>wait.promise as never);
  const controller=createChatController(createChatApi({request:request as ApiClient['request']},'STUDENT',retirement.signal),chatClassId);
  const read=controller.synchronize(new AbortController().signal,true),cancelled=expect(read).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
  retirement.abort();wait.resolve(chatSnapshot());await cancelled;expect(controller.snapshot().data.messages).toEqual([]);controller.dispose();
});
test('retiring a mounted generation immediately clears confirmed content and draft before React unmount',async()=>{
  const retirement=new AbortController(),request=vi.fn<ApiClient['request']>().mockResolvedValue(chatSnapshot());
  const controller=createChatController(createChatApi({request:request as ApiClient['request']},'STUDENT',retirement.signal),chatClassId);
  await controller.refresh();controller.draft('Borrador privado');retirement.abort();
  expect(controller.snapshot()).toMatchObject({phase:'DISPOSED',draft:'',data:{messages:[]}});
});
function setup(){const request=vi.fn<ApiClient['request']>().mockResolvedValue(chatSnapshot());const controller=createChatController(createChatApi({request:request as ApiClient['request']},'STUDENT'),chatClassId,{commandId:()=>chatCommandId});return {request,controller};}
test('pending draft is never rendered as a delivered message; confirmed result keeps cursor',async()=>{
  const {request,controller}=setup();request.mockResolvedValueOnce(chatSnapshot({items:[],highWatermark:'0'}));await controller.refresh();controller.draft('Mi borrador');
  const wait=pending<unknown>();request.mockImplementationOnce(()=>wait.promise as never);const send=controller.send();
  expect(controller.snapshot().data.messages).toEqual([]);expect(controller.snapshot().delivery).toBe('PENDING');
  wait.resolve(result());await send;expect(controller.snapshot().delivery).toBe('CONFIRMED');expect(controller.snapshot().draft).toBe('');expect(controller.snapshot().data.cursor).toBe('0');controller.dispose();
});
test('uncertain outcome only permits lookup, then an explicit retry with the identical key and text',async()=>{
  const {request,controller}=setup();await controller.refresh();controller.draft('Pregunta');request.mockRejectedValueOnce(new ApiFailure(503,'TEMPORARILY_UNAVAILABLE','unsafe'));await controller.send();
  expect(controller.snapshot().delivery).toBe('UNCERTAIN');const calls=request.mock.calls.length;await controller.send();controller.draft('Otro');expect(request).toHaveBeenCalledTimes(calls);
  request.mockResolvedValueOnce({result:'NOT_CONFIRMED'});await controller.recover();expect(controller.snapshot().commandId).toBe(chatCommandId);expect(request).toHaveBeenCalledTimes(calls+1);
  request.mockResolvedValueOnce(result());await controller.retry();const post=request.mock.calls.filter(c=>c[1]?.method==='POST');expect(post.map(c=>c[1]?.body)).toEqual([{commandId:chatCommandId,text:'Pregunta'},{commandId:chatCommandId,text:'Pregunta'}]);controller.dispose();
});
test('lookup of a confirmed hidden result never restores the original or posts again',async()=>{
  const {request,controller}=setup();await controller.refresh();controller.draft('Pregunta');request.mockRejectedValueOnce(new Error('lost'));await controller.send();
  const {text:_,...message}=chatMessage();void _;
  request.mockResolvedValueOnce({result:'APPLIED',response:{...result(),resource:{...message,hidden:true,viewVersion:'2'}}});await controller.recover();
  expect(controller.snapshot().data.messages[0]).not.toHaveProperty('text');expect(request.mock.calls.filter(c=>c[1]?.method==='POST')).toHaveLength(1);controller.dispose();
});
test.each([401,403,404])('denial %i clears messages, draft, intention and cursor',async status=>{
  const {request,controller}=setup();await controller.refresh();controller.draft('privado');request.mockRejectedValueOnce(new ApiFailure(status,'NOT_FOUND','unsafe'));await controller.refresh();
  expect(controller.snapshot()).toMatchObject({phase:'DENIED',draft:'',data:{messages:[]}});expect(controller.snapshot().commandId).toBeUndefined();expect(controller.snapshot().data.cursor).toBeUndefined();controller.dispose();
});
test('dispose aborts the current read and ignores a response from an old context',async()=>{
  const {request,controller}=setup(),wait=pending<unknown>();request.mockImplementationOnce(()=>wait.promise as never);const read=controller.refresh();const signal=request.mock.calls[0][1]!.signal!;
  controller.dispose();expect(signal.aborted).toBe(true);wait.resolve(chatSnapshot());await read;expect(controller.snapshot()).toMatchObject({phase:'DISPOSED',draft:'',data:{messages:[]}});
});
test.each(['FINISHED','MUTED'] as const)('%s cannot send and keeps an explanatory read-only composer',async mode=>{
  const {request,controller}=setup(),s=chatSnapshot();request.mockResolvedValueOnce(mode==='FINISHED'?{...s,session:{...s.session,state:'FINISHED',finishedAt:s.session.startedAt}}:{...s,ownRestriction:{studentId:chatMessage().author.id,muted:true,revision:'1',viewVersion:'1'}});
  await controller.refresh();controller.draft('Pregunta');await controller.send();expect(request).toHaveBeenCalledTimes(1);
  const html=renderToStaticMarkup(<ChatView controller={controller}/>);expect(html).toContain('disabled');expect(html).toContain(mode==='FINISHED'?'solo lectura':'silenciado');controller.dispose();
});
test('inert text, named controls and bounded scroll region render without executable markup',async()=>{
  const {controller}=setup();await controller.refresh();const html=renderToStaticMarkup(<ChatView controller={controller}/>);
  expect(html).toContain('&lt;script&gt;');expect(html).not.toContain('<script>');expect(html).toContain('Mensajes confirmados');expect(html).toContain('aria-describedby');controller.dispose();
});
test('deadline turns a stuck write uncertain without automatically retrying it',async()=>{
  vi.useFakeTimers();try{const {request,controller}=setup();await controller.refresh();controller.draft('Pregunta');request.mockImplementationOnce(()=>new Promise(()=>{}));const send=controller.send();await vi.advanceTimersByTimeAsync(15001);await send;
    expect(controller.snapshot().delivery).toBe('UNCERTAIN');expect(request.mock.calls.filter(c=>c[1]?.method==='POST')).toHaveLength(1);controller.dispose();
  }finally{vi.useRealTimers();}
});
test('refresh drains complete delta pages and retains the old cursor when a later page fails',async()=>{
  const {request,controller}=setup();await controller.refresh();
  const change=(seq:string)=>({type:'MESSAGE_SENT',eventSeq:seq,occurredAt:chatAt,message:chatMessage(seq)});
  request.mockResolvedValueOnce({items:[change('2')],nextCursor:'2',highWatermark:'3',hasMore:true}).mockRejectedValueOnce(new Error('failure'));
  await controller.refresh();expect(controller.snapshot().data.cursor).toBe('1');expect(controller.snapshot().data.messages).toHaveLength(1);
  request.mockResolvedValueOnce(chatSnapshot());await controller.refresh();
  request.mockResolvedValueOnce({items:[change('2')],nextCursor:'2',highWatermark:'3',hasMore:true}).mockResolvedValueOnce({items:[change('3')],nextCursor:'3',highWatermark:'3',hasMore:false});
  await controller.refresh();expect(controller.snapshot().data.cursor).toBe('3');expect(controller.snapshot().data.messages).toHaveLength(3);controller.dispose();
});
test('sync-required resets by an authorized snapshot without sending a draft',async()=>{
  const {request,controller}=setup();await controller.refresh();controller.draft('Borrador');request.mockRejectedValueOnce(new ApiFailure(409,'CHAT_SYNC_REQUIRED','unsafe')).mockResolvedValueOnce(chatSnapshot({highWatermark:'5'}));
  await controller.refresh();expect(controller.snapshot().data.cursor).toBe('5');expect(controller.snapshot().draft).toBe('Borrador');expect(request.mock.calls.every(c=>c[1]?.method!=='POST')).toBe(true);controller.dispose();
});
test('429 retains the draft and honors Retry-After without scheduling a POST',async()=>{
  vi.useFakeTimers();try{const {request,controller}=setup();await controller.refresh();controller.draft('Pregunta');request.mockRejectedValueOnce(new ApiFailure(429,'RATE_LIMITED','unsafe',10));await controller.send();
    expect(controller.snapshot().draft).toBe('Pregunta');expect(controller.snapshot().delivery).toBe('REJECTED');await controller.send();expect(request.mock.calls.filter(c=>c[1]?.method==='POST')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(11000);expect(request.mock.calls.filter(c=>c[1]?.method==='POST')).toHaveLength(1);controller.dispose();
  }finally{vi.useRealTimers();}
});

const hiddenChange=()=>{const {text:_,...base}=chatMessage();void _;return {items:[{type:'MESSAGE_HIDDEN',eventSeq:'2',occurredAt:chatAt,
  message:{...base,hidden:true,viewVersion:'2'}}],nextCursor:'2',highWatermark:'2',hasMore:false};};

test.each(['CURSOR','ERROR'] as const)('explicit snapshot recovery after %s never reveals text already hidden by an applied delta',async mode=>{
  const {request,controller}=setup();await controller.refresh();request.mockResolvedValueOnce(hiddenChange());await controller.synchronize(new AbortController().signal);
  if(mode==='ERROR'){request.mockRejectedValueOnce(new Error('temporary'));await controller.refresh();request.mockResolvedValueOnce(chatSnapshot());}
  else request.mockRejectedValueOnce(new ApiFailure(409,'CHAT_SYNC_REQUIRED','resync')).mockResolvedValueOnce(chatSnapshot());
  await controller.refresh();expect(controller.snapshot().data.messages[0]).not.toHaveProperty('text');
  expect(controller.snapshot().data.cursor).toBe('2');controller.dispose();
});

test('an old SEND acknowledgement confirms the intention without restoring text hidden while it was in flight',async()=>{
  const {request,controller}=setup();await controller.refresh();
  const delta=pending<unknown>();request.mockImplementationOnce(()=>delta.promise as never);const sync=controller.synchronize(new AbortController().signal);
  controller.draft('Pregunta');const ack=pending<unknown>();request.mockImplementationOnce(()=>ack.promise as never);const send=controller.send();
  delta.resolve(hiddenChange());await sync;ack.resolve(result());await send;
  expect(controller.snapshot().delivery).toBe('CONFIRMED');expect(controller.snapshot().data.messages[0]).not.toHaveProperty('text');controller.dispose();
});

test('late history of a retired account cannot populate either its disposed controller or the next account',async()=>{
  const generation=new AbortController(),request=vi.fn<ApiClient['request']>().mockResolvedValue(chatSnapshot({items:[chatMessage('3')],highWatermark:'3',hasOlder:true,nextBeforeSeq:'3'}));
  const old=createChatController(createChatApi({request:request as ApiClient['request']},'STUDENT',generation.signal),chatClassId);
  await old.refresh();old.draft('Cuenta anterior');const wait=pending<unknown>();
  request.mockImplementationOnce(()=>wait.promise as never);const previous=old.refresh(true);generation.abort();
  const current=setup();await current.controller.refresh();current.controller.draft('Cuenta actual');
  wait.resolve(chatSnapshot({items:[chatMessage('1',{text:'Texto de la cuenta anterior'})],highWatermark:'3'}));await previous;
  expect(old.snapshot()).toMatchObject({phase:'DISPOSED',draft:'',data:{messages:[]}});
  expect(current.controller.snapshot().draft).toBe('Cuenta actual');expect(current.controller.snapshot().data.messages.map(m=>m.messageSeq)).toEqual(['1']);
  current.controller.dispose();
});

test('denial while a POST is pending discards its late acknowledgement, draft and command identity',async()=>{
  const {request,controller}=setup();await controller.refresh();controller.draft('No restaurar');
  const wait=pending<unknown>();request.mockImplementationOnce(()=>wait.promise as never);const send=controller.send();controller.invalidate();
  wait.resolve(result());await send;
  expect(controller.snapshot()).toMatchObject({phase:'DENIED',draft:'',delivery:'IDLE',data:{messages:[]}});
  expect(controller.snapshot().commandId).toBeUndefined();controller.dispose();
});

test('a passive response cancelled by explicit refresh cannot overwrite the newer tombstone',async()=>{
  const {request,controller}=setup();await controller.refresh();const wait=pending<unknown>();request.mockImplementationOnce(()=>wait.promise as never);
  const sync=controller.synchronize(new AbortController().signal),cancelled=expect(sync).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
  request.mockResolvedValueOnce(hiddenChange());await controller.refresh();wait.resolve(emptyChanges);await cancelled;
  expect(controller.snapshot().data.cursor).toBe('2');expect(controller.snapshot().data.messages[0]).not.toHaveProperty('text');controller.dispose();
});

test('a new class controller starts empty after leaving a class with an uncertain message',async()=>{
  const previous=setup();await previous.controller.refresh();previous.controller.draft('Intención anterior');
  previous.request.mockRejectedValueOnce(new Error('lost'));await previous.controller.send();previous.controller.dispose();
  const next=setup();await next.controller.refresh();expect(next.controller.snapshot()).toMatchObject({draft:'',delivery:'IDLE'});
  expect(next.controller.snapshot().commandId).toBeUndefined();expect(next.request.mock.calls.every(c=>c[1]?.method!=='POST')).toBe(true);next.controller.dispose();
});

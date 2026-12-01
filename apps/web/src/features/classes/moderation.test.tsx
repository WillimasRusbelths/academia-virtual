import {createElement,type ComponentType} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {afterEach,expect,test,vi} from 'vitest';
import {ApiFailure} from '../../shared/api-client';
import type {ChatMessage,ChatRestriction} from './chat-api';
import {chatAt,chatAuthorId,chatClassId,chatCommandId,chatMessage} from './chat.test-data';

// T064 contract first: an empty glob remains a deliberate behavior failure,
// not an unresolved import. Real DOM focus/keyboard coverage belongs to T072.
const modules=import.meta.glob<Record<string,unknown>>('./moderation.tsx');
type Operation='HIDE'|'MUTE'|'UNMUTE';
interface Intent {operation:Operation;messageId?:string;studentId?:string}
interface State {phase:'READY'|'CONFIRMING'|'PENDING'|'CONFIRMED'|'UNCERTAIN'|'RETRY_READY'|'CONFLICT'|'DENIED'|'DISPOSED';intent?:Intent;messages:readonly ChatMessage[];restrictions:readonly ChatRestriction[]}
interface Controller {snapshot():State;subscribe(listener:()=>void):()=>void;choose(intent:Intent):void;cancel():void;confirm():Promise<void>;recover():Promise<void>;retry():Promise<void>;dispose():void}
interface Api {
  generationSignal?:AbortSignal;
  hide(classId:string,messageId:string,input:{commandId:string}):Promise<unknown>;
  mute(classId:string,studentId:string,input:{commandId:string;expectedRevision:string}):Promise<unknown>;
  unmute(classId:string,studentId:string,input:{commandId:string;expectedRevision:string}):Promise<unknown>;
  command(commandId:string):Promise<unknown>;
}
interface Options {classId:string;role:'STUDENT'|'TEACHER'|'ADMIN';state:'LIVE'|'FINISHED';messages:readonly ChatMessage[];restrictions:readonly ChatRestriction[];ownRestriction:ChatRestriction|null;commandId:()=>string;restoreFocus:()=>void}
type Factory=(api:Api,options:Options)=>Controller;
const active:Controller[]=[];
afterEach(()=>{for(const c of active.splice(0))c.dispose();});
const receipt=(resource:unknown,result='APPLIED')=>({resource,command:{id:chatCommandId,replayed:false,result,appliedRevision:null,appliedEventSeq:'2'}});
const hidden=()=>{const {text:_,...m}=chatMessage();void _;return {...m,hidden:true,viewVersion:'2'};};
async function setup(extra:Partial<Options>={},generationSignal?:AbortSignal){
  expect(modules['./moderation.tsx'],'T070 pending: moderation controller/view must exist').toBeDefined();
  const module=await modules['./moderation.tsx']();expect(typeof module.createModerationController).toBe('function');expect(typeof module.ModerationView).toBe('function');
  const api={generationSignal,hide:vi.fn<Api['hide']>().mockResolvedValue(receipt(hidden())),mute:vi.fn<Api['mute']>().mockResolvedValue({...receipt({studentId:chatAuthorId,muted:true,revision:'1',viewVersion:'2'}),command:{...receipt(null).command,appliedRevision:'1'}}),unmute:vi.fn<Api['unmute']>(),command:vi.fn<Api['command']>()};
  const restoreFocus=vi.fn(),options:Options={classId:chatClassId,role:'TEACHER',state:'LIVE',messages:[chatMessage()],restrictions:[],ownRestriction:null,commandId:()=>chatCommandId,restoreFocus,...extra};
  const controller=(module.createModerationController as Factory)(api,options);active.push(controller);
  const View=module.ModerationView as ComponentType<{controller:Controller}>;
  return {controller,api,restoreFocus,html:()=>renderToStaticMarkup(createElement(View,{controller}))};
}
test('MU01 choosing HIDE opens a named irreversible confirmation without a write; cancel restores the focus port',async()=>{
  const s=await setup();s.controller.choose({operation:'HIDE',messageId:chatMessage().id});
  expect(s.controller.snapshot().phase).toBe('CONFIRMING');expect(s.api.hide).not.toHaveBeenCalled();
  const html=s.html();expect(html).toContain('role="dialog"');expect(html).toMatch(/aria-label(?:ledby)?=/);expect(html).toMatch(/irreversible|no se puede deshacer/i);
  s.controller.cancel();expect(s.api.hide).not.toHaveBeenCalled();expect(s.restoreFocus).toHaveBeenCalledOnce();expect(s.controller.snapshot().phase).toBe('READY');
});
test('MU02 explicit HIDE confirmation submits once and replaces the message by a tombstone with no restore control',async()=>{
  const s=await setup();s.controller.choose({operation:'HIDE',messageId:chatMessage().id});await s.controller.confirm();
  expect(s.api.hide).toHaveBeenCalledExactlyOnceWith(chatClassId,chatMessage().id,{commandId:chatCommandId});
  expect(s.controller.snapshot().messages[0]).toMatchObject({hidden:true});expect(s.controller.snapshot().messages[0]).not.toHaveProperty('text');
  const html=s.html();expect(html).not.toContain('literal');expect(html).not.toMatch(/Restaurar mensaje|Mostrar original/i);expect(s.restoreFocus).toHaveBeenCalledOnce();
});
test.each(['MUTE','UNMUTE'] as const)('MU03 %s requires explicit confirmation and uses the restriction revision, never class revision',async operation=>{
  const restriction={studentId:chatAuthorId,muted:true,revision:'9007199254741001',viewVersion:'1'};
  const s=await setup({restrictions:operation==='UNMUTE'?[restriction]:[]});
  s.api.unmute.mockResolvedValue({resource:{...restriction,muted:false,revision:'9007199254741002',viewVersion:'2'},command:{...receipt(null).command,appliedRevision:'9007199254741002'}});
  s.controller.choose({operation,studentId:chatAuthorId});expect(s.api.mute).not.toHaveBeenCalled();expect(s.api.unmute).not.toHaveBeenCalled();
  expect(s.html()).toContain('role="dialog"');await s.controller.confirm();
  expect(operation==='MUTE'?s.api.mute:s.api.unmute).toHaveBeenCalledExactlyOnceWith(chatClassId,chatAuthorId,{commandId:chatCommandId,expectedRevision:operation==='MUTE'?'0':restriction.revision});
});
test('MU04 no global roster or private causes; target references come only from authorized conversation',async()=>{
  const s=await setup();s.controller.choose({operation:'MUTE',studentId:'99999999-9999-4999-8999-999999999999'});await s.controller.confirm();
  expect(s.api.mute).not.toHaveBeenCalled();expect(s.html()).not.toMatch(/motivo privado|correo|todos los alumnos/i);
});
test.each(['TEACHER','ADMIN'] as const)('MU05 responsible %s messages never offer a student restriction',async role=>{
  const s=await setup({messages:[chatMessage('1',{author:{id:chatAuthorId,name:'Responsable',role}})]});
  s.controller.choose({operation:'MUTE',studentId:chatAuthorId});await s.controller.confirm();expect(s.api.mute).not.toHaveBeenCalled();expect(s.html()).not.toMatch(/>Silenciar</);
});
test('MU06 student sees readable own silence, with no moderator commands or private causes',async()=>{
  const s=await setup({role:'STUDENT',ownRestriction:{studentId:chatAuthorId,muted:true,revision:'1',viewVersion:'1'}});
  const html=s.html();expect(html).toMatch(/silenciado.*esta clase/i);expect(html).not.toMatch(/Ocultar mensaje|Rehabilitar alumno|motivo/i);
  for(const operation of ['HIDE','MUTE','UNMUTE'] as const){s.controller.choose({operation,messageId:chatMessage().id,studentId:chatAuthorId});await s.controller.confirm();}
  expect(s.api.hide).not.toHaveBeenCalled();expect(s.api.mute).not.toHaveBeenCalled();expect(s.api.unmute).not.toHaveBeenCalled();
});
test('MU07 FINISHED permits HIDE but never a mute or unmute command',async()=>{
  const s=await setup({state:'FINISHED'});for(const operation of ['MUTE','UNMUTE'] as const){s.controller.choose({operation,studentId:chatAuthorId});await s.controller.confirm();}
  expect(s.api.mute).not.toHaveBeenCalled();expect(s.api.unmute).not.toHaveBeenCalled();
  s.controller.choose({operation:'HIDE',messageId:chatMessage().id});await s.controller.confirm();expect(s.api.hide).toHaveBeenCalledOnce();
});
test('MU08 uncertain outcome requires lookup before an explicit identical retry; no automatic write',async()=>{
  const s=await setup();s.api.hide.mockRejectedValueOnce(new Error('lost'));s.controller.choose({operation:'HIDE',messageId:chatMessage().id});await s.controller.confirm();
  expect(s.controller.snapshot().phase).toBe('UNCERTAIN');await s.controller.confirm();await s.controller.retry();expect(s.api.hide).toHaveBeenCalledOnce();
  s.api.command.mockResolvedValue({result:'NOT_CONFIRMED'});await s.controller.recover();expect(s.api.command).toHaveBeenCalledWith(chatCommandId);
  await s.controller.retry();expect(s.api.hide.mock.calls).toEqual([[chatClassId,chatMessage().id,{commandId:chatCommandId}],[chatClassId,chatMessage().id,{commandId:chatCommandId}]]);
});
test('MU09 confirmed lookup adopts a hidden result without repeating or showing the original',async()=>{
  const s=await setup();s.api.hide.mockRejectedValueOnce(new Error('lost'));s.controller.choose({operation:'HIDE',messageId:chatMessage().id});await s.controller.confirm();
  s.api.command.mockResolvedValue({result:'APPLIED',response:receipt(hidden())});await s.controller.recover();expect(s.api.hide).toHaveBeenCalledOnce();expect(s.controller.snapshot().messages[0]).not.toHaveProperty('text');
});
test('MU10 revision conflict does not silently adopt a newer revision and resubmit',async()=>{
  const s=await setup();s.api.mute.mockRejectedValueOnce(new ApiFailure(409,'CLASS_VERSION_CONFLICT','private cause'));
  s.controller.choose({operation:'MUTE',studentId:chatAuthorId});await s.controller.confirm();await s.controller.confirm();await s.controller.retry();
  expect(s.controller.snapshot().phase).toBe('CONFLICT');expect(s.api.mute).toHaveBeenCalledOnce();expect(s.html()).not.toContain('private cause');
});
test.each([401,403,404])('MU11 denial %i clears conversation, local intent and private error details',async status=>{
  const s=await setup();s.api.hide.mockRejectedValueOnce(new ApiFailure(status,'NOT_FOUND','private cause'));
  s.controller.choose({operation:'HIDE',messageId:chatMessage().id});await s.controller.confirm();expect(s.controller.snapshot()).toMatchObject({phase:'DENIED',messages:[],restrictions:[]});expect(s.controller.snapshot().intent).toBeUndefined();expect(s.html()).not.toContain('private cause');
});
test('MU12 retiring the identity generation ignores a late moderation response and does not refocus the old page',async()=>{
  const generation=new AbortController(),s=await setup({},generation.signal);let resolve!:(value:unknown)=>void;
  s.api.hide.mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));s.controller.choose({operation:'HIDE',messageId:chatMessage().id});const write=s.controller.confirm();
  generation.abort();resolve(receipt(hidden()));await write;expect(s.controller.snapshot()).toMatchObject({phase:'DISPOSED',messages:[],restrictions:[]});expect(s.restoreFocus).not.toHaveBeenCalled();
});
// Fixed synthetic instant remains six-digit precision, never a live provider fact.
test('MU13 conversation author names remain inert in confirmation',async()=>{
  const s=await setup({messages:[chatMessage('1',{acceptedAt:chatAt,author:{id:chatAuthorId,name:'<script>private()</script>',role:'STUDENT'}})]});
  s.controller.choose({operation:'MUTE',studentId:chatAuthorId});expect(s.html()).not.toContain('<script>');expect(s.html()).toContain('&lt;script&gt;');
});
test('MU14 passive restriction updates do not silently adopt a new revision in an open confirmation',async()=>{
  const s=await setup();s.controller.choose({operation:'MUTE',studentId:chatAuthorId});
  (s.controller as Controller&{update(value:Pick<Options,'messages'|'restrictions'|'ownRestriction'|'state'>):void}).update({messages:[chatMessage()],restrictions:[{studentId:chatAuthorId,muted:true,revision:'1',viewVersion:'2'}],ownRestriction:null,state:'LIVE'});
  s.api.mute.mockRejectedValueOnce(new ApiFailure(409,'CLASS_VERSION_CONFLICT','private'));await s.controller.confirm();
  expect(s.api.mute).toHaveBeenCalledWith(chatClassId,chatAuthorId,{commandId:chatCommandId,expectedRevision:'0'});expect(s.controller.snapshot().phase).toBe('CONFLICT');
});

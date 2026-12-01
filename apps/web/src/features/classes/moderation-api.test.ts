import {expect,test,vi} from 'vitest';
import {createModerationApi} from './chat-api';
import type {ApiClient} from '../../shared/api-client';
import {chatMessage,chatClassId,chatCommandId,chatAuthorId} from './chat.test-data';
const hidden=()=>{const {text:_,...m}=chatMessage();void _;return {...m,hidden:true,viewVersion:'2'};};
const receipt=(resource:unknown,change:Record<string,unknown>={})=>({resource,command:{id:chatCommandId,replayed:false,result:'APPLIED',appliedRevision:null,appliedEventSeq:'2',...change}});
function setup(value:unknown,audience:'STUDENT'|'MANAGER'='MANAGER'){const request=vi.fn<ApiClient['request']>().mockResolvedValue(value);return {request,api:createModerationApi({request:request as ApiClient['request']},audience)};}
test('MA01 HIDE has exact destination/body and accepts a closed tombstone receipt',async()=>{
  const s=setup(receipt(hidden()));await s.api.hide(chatClassId,chatMessage().id,{commandId:chatCommandId});
  expect(s.request).toHaveBeenCalledExactlyOnceWith(`/classes/sessions/${chatClassId}/messages/${chatMessage().id}/hide`,{method:'POST',body:{commandId:chatCommandId},signal:undefined});
});
test.each(['mute','unmute'] as const)('MA02 %s uses the restriction revision and generation signal',async action=>{
  const resource={studentId:chatAuthorId,muted:action==='mute',revision:'2',viewVersion:'2'},s=setup(receipt(resource,{appliedRevision:'2'})),abort=new AbortController();
  await s.api.scope(abort.signal)[action](chatClassId,chatAuthorId,{commandId:chatCommandId,expectedRevision:'1'});
  expect(s.request).toHaveBeenCalledExactlyOnceWith(`/classes/sessions/${chatClassId}/students/${chatAuthorId}/${action}`,{method:'POST',body:{commandId:chatCommandId,expectedRevision:'1'},signal:abort.signal});
});
test('MA03 absent UNMUTE accepts virtual zero and null applied references',async()=>{
  const resource={studentId:chatAuthorId,muted:false,revision:'0',viewVersion:'0'},s=setup(receipt(resource,{result:'NO_CHANGE',appliedEventSeq:null}));
  expect((await s.api.unmute(chatClassId,chatAuthorId,{commandId:chatCommandId,expectedRevision:'0'})).resource).toEqual(resource);
});
test.each(['text','actor','wrong-command','wrong-target','visible','bad-receipt','zero-muted'])('MA04 malformed or private response %s fails closed',async kind=>{
  const raw=kind==='text'?receipt({...hidden(),text:'Private original'}):kind==='actor'?{...receipt(hidden()),actor:{email:'private'}}:kind==='wrong-command'?receipt(hidden(),{id:chatAuthorId}):kind==='wrong-target'?receipt({...hidden(),id:chatClassId}):kind==='visible'?receipt(chatMessage()):kind==='bad-receipt'?receipt(hidden(),{result:'NO_CHANGE'}):receipt({studentId:chatAuthorId,muted:true,revision:'0',viewVersion:'0'},{result:'NO_CHANGE',appliedEventSeq:null});
  await expect(setup(raw).api.hide(chatClassId,chatMessage().id,{commandId:chatCommandId})).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
});
test('MA05 a student cannot initiate or recover moderator commands through this client',async()=>{
  const s=setup(receipt(hidden()),'STUDENT');await expect(s.api.hide(chatClassId,chatMessage().id,{commandId:chatCommandId})).rejects.toBeDefined();
  await expect(s.api.command(chatCommandId)).rejects.toBeDefined();expect(s.request).not.toHaveBeenCalled();
});
test('MA06 lookup returns a current restriction with an older receipt, without resending',async()=>{
  const resource={studentId:chatAuthorId,muted:false,revision:'3',viewVersion:'4'},s=setup({result:'APPLIED',response:receipt(resource,{appliedRevision:'1'})});
  expect((await s.api.command(chatCommandId))).toMatchObject({result:'APPLIED',response:{resource}});expect(s.request.mock.calls.every(c=>c[1]?.method!=='POST')).toBe(true);
});
test.each(['00','1\n',' 1'])('MA07 expected revision %j is not coerced',async expectedRevision=>{
  const s=setup({});await expect(s.api.mute(chatClassId,chatAuthorId,{commandId:chatCommandId,expectedRevision})).rejects.toBeDefined();expect(s.request).not.toHaveBeenCalled();
});

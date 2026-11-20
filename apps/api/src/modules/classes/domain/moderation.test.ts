import {beforeEach,expect,test} from 'vitest';
import * as contract from '../public/classes.js';

// T063 contract first. Missing exports fail the positive gate, never count
// as successful permission/state/validation rejections.
interface Message {id:string;classId:string;authorId:string;messageSeq:string;text:string;acceptedAt:bigint;hiddenAt:bigint|null;hiddenBy:string|null;hiddenEventSeq:string|null}
interface Restriction {classId:string;studentId:string;muted:boolean;revision:string;updatedBy:string;updatedAt:bigint;lastEventSeq:string}
interface Context {classId:string;studentId:string;targetRole:'STUDENT'|'TEACHER'|'ADMIN';state:'PREPARED'|'LIVE'|'FINISHED'|'CANCELLED';actorId:string;at:bigint;eventSeq:string}
interface Command {operation:'MUTE'|'UNMUTE';expectedRevision:string}
type Outcome<T>={resource:T;result:'APPLIED'|'NO_CHANGE'};
function implementation<T>(name:string):T {
  const value:unknown=Reflect.get(contract,name);
  if(typeof value!=='function')throw new Error(`T065 pending: ${name} is not implemented.`);
  return value as T;
}
beforeEach(()=>{implementation('hideClassMessage');implementation('transitionClassRestriction');});
const at=9007199254741001000n;
const context:Context=Object.freeze({classId:'class',studentId:'student',targetRole:'STUDENT',state:'LIVE',actorId:'teacher',at,eventSeq:'9007199254741003'});
const message:Message=Object.freeze({id:'message',classId:'class',authorId:'student',messageSeq:'1',text:'Original interno inmutable',acceptedAt:at-1n,hiddenAt:null,hiddenBy:null,hiddenEventSeq:null});
const restriction:Restriction=Object.freeze({classId:'class',studentId:'student',muted:true,revision:'9007199254741001',updatedBy:'previous',updatedAt:at-1n,lastEventSeq:'9007199254741002'});
const hide=(m=message,c=context)=>implementation<(m:Message,c:Context)=>Outcome<Message>>('hideClassMessage')(m,c);
const transition=(r:Restriction|null,command:Command,c=context)=>implementation<(r:Restriction|null,k:Command,c:Context)=>Outcome<Restriction|null>>('transitionClassRestriction')(r,command,c);

test.each(['LIVE','FINISHED'] as const)('MD01 HIDE in %s stamps the complete triple without changing the immutable original',state=>{
  const r=hide(message,{...context,state});expect(r.result).toBe('APPLIED');
  expect(r.resource).toEqual({...message,hiddenAt:at,hiddenBy:'teacher',hiddenEventSeq:context.eventSeq});
  expect(Object.isFrozen(r.resource)).toBe(true);expect(message.hiddenAt).toBeNull();
});
test('MD02 already hidden is irreversible NO_CHANGE preserving the first attribution and time',()=>{
  const first=hide().resource;const r=hide(first,{...context,actorId:'admin',at:at+1n,eventSeq:'9007199254741004'});
  expect(r).toEqual({resource:first,result:'NO_CHANGE'});expect(r.resource).toBe(first);
});
test.each(['PREPARED','CANCELLED'] as const)('MD03 HIDE rejects %s',state=>{
  expect(()=>hide(message,{...context,state})).toThrow(expect.objectContaining({code:'CLASS_STATE_CONFLICT'}));
});
test('MD04 HIDE rejects a decision clock behind the message',()=>{
  expect(()=>hide(message,{...context,at:message.acceptedAt-1n})).toThrow(expect.objectContaining({code:'TEMPORARILY_UNAVAILABLE'}));
});
test('MD05 initial mute creates revision one and exact microseconds for this class/student only',()=>{
  const r=transition(null,{operation:'MUTE',expectedRevision:'0'});
  expect(r).toEqual({result:'APPLIED',resource:{classId:'class',studentId:'student',muted:true,revision:'1',updatedBy:'teacher',updatedAt:at,lastEventSeq:context.eventSeq}});
  expect(Object.isFrozen(r.resource)).toBe(true);
});
test('MD06 absent unmute is virtual zero with no persisted restriction',()=>{
  expect(transition(null,{operation:'UNMUTE',expectedRevision:'0'})).toEqual({resource:null,result:'NO_CHANGE'});
});
test('MD07 rehabilitate and mute increment the restriction revision without numeric rounding',()=>{
  const unmuted=transition(restriction,{operation:'UNMUTE',expectedRevision:restriction.revision});
  expect(unmuted).toEqual({result:'APPLIED',resource:{...restriction,muted:false,revision:'9007199254741002',updatedBy:'teacher',updatedAt:at,lastEventSeq:context.eventSeq}});
  const restored=transition(unmuted.resource,{operation:'MUTE',expectedRevision:'9007199254741002'},{...context,at:at+1n,eventSeq:'9007199254741004'});
  expect(restored.resource).toMatchObject({muted:true,revision:'9007199254741003'});expect(restriction.updatedBy).toBe('previous');
});
test('MD08 same desired state with current revision preserves attribution and produces NO_CHANGE',()=>{
  const r=transition(restriction,{operation:'MUTE',expectedRevision:restriction.revision});
  expect(r).toEqual({resource:restriction,result:'NO_CHANGE'});expect(r.resource).toBe(restriction);
});
test.each(['MUTE','UNMUTE'] as const)('MD09 stale revision rejects %s even if desired state already matches',operation=>{
  expect(()=>transition(restriction,{operation,expectedRevision:'1'})).toThrow(expect.objectContaining({code:'CLASS_VERSION_CONFLICT'}));
});
test.each(['PREPARED','FINISHED','CANCELLED'] as const)('MD10 restriction commands reject %s, including apparent NO_CHANGE',state=>{
  for(const operation of ['MUTE','UNMUTE'] as const)expect(()=>transition(null,{operation,expectedRevision:'0'},{...context,state})).toThrow(expect.objectContaining({code:'CLASS_STATE_CONFLICT'}));
});
test.each(['ADMIN','TEACHER'] as const)('MD11 never restricts a responsible %s',targetRole=>{
  expect(()=>transition(null,{operation:'MUTE',expectedRevision:'0'},{...context,targetRole})).toThrow(expect.objectContaining({code:'NOT_FOUND'}));
});
test.each(['00','-1','1.0','9223372036854775808','1\n',' 1','1 ','0\n'])('MD12 rejects malformed expected revision %s',expectedRevision=>{
  expect(()=>transition(null,{operation:'MUTE',expectedRevision})).toThrow(expect.objectContaining({code:'VALIDATION_ERROR'}));
});
test('MD13 revision exhaustion cannot wrap or mutate an existing restriction',()=>{
  expect(()=>transition({...restriction,revision:'9223372036854775807'},{operation:'UNMUTE',expectedRevision:'9223372036854775807'})).toThrow(expect.objectContaining({code:'CLASS_STATE_CONFLICT'}));
});
test('MD14 a clock behind the restriction fails safely',()=>{
  expect(()=>transition(restriction,{operation:'UNMUTE',expectedRevision:restriction.revision},{...context,at:restriction.updatedAt-1n})).toThrow(expect.objectContaining({code:'TEMPORARILY_UNAVAILABLE'}));
});
test('MD15 cross-class messages and restrictions, or another target student, cannot be changed',()=>{
  expect(()=>hide(message,{...context,classId:'other'})).toThrow(expect.objectContaining({code:'NOT_FOUND'}));
  for(const c of [{...context,classId:'other'},{...context,studentId:'other'}])expect(()=>transition(restriction,{operation:'UNMUTE',expectedRevision:restriction.revision},c)).toThrow(expect.objectContaining({code:'NOT_FOUND'}));
});
test.each([{hiddenAt:at,hiddenBy:null,hiddenEventSeq:null},{hiddenAt:null,hiddenBy:'teacher',hiddenEventSeq:'2'}])('MD16 an incomplete hidden triple is not a valid NO_CHANGE: %#',fields=>{
  expect(()=>hide({...message,...fields})).toThrow(expect.objectContaining({code:'TEMPORARILY_UNAVAILABLE'}));
});
test('MD17 hidden and restriction NO_CHANGE reject a regressive clock without changing attribution',()=>{
  const hidden=hide().resource;expect(()=>hide(hidden,{...context,at:at-1n})).toThrow(expect.objectContaining({code:'TEMPORARILY_UNAVAILABLE'}));
  expect(()=>transition(restriction,{operation:'MUTE',expectedRevision:restriction.revision},{...context,at:restriction.updatedAt-1n})).toThrow(expect.objectContaining({code:'TEMPORARILY_UNAVAILABLE'}));
});
test('MD18 new effects require a sequence newer than their resource; NO_CHANGE needs no free sequence',()=>{
  expect(()=>hide(message,{...context,eventSeq:'1'})).toThrow(expect.objectContaining({code:'CLASS_STATE_CONFLICT'}));
  expect(()=>transition(restriction,{operation:'UNMUTE',expectedRevision:restriction.revision},{...context,eventSeq:restriction.lastEventSeq})).toThrow(expect.objectContaining({code:'CLASS_STATE_CONFLICT'}));
  const maximum={...restriction,revision:'9223372036854775807',lastEventSeq:'9223372036854775807'};
  expect(transition(maximum,{operation:'MUTE',expectedRevision:maximum.revision},{...context,eventSeq:maximum.lastEventSeq})).toEqual({result:'NO_CHANGE',resource:maximum});
});

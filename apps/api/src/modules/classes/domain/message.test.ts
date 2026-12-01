import { beforeEach,expect,test } from 'vitest';
import * as contract from '../public/classes.js';

// T041: contract first. Resolve outside negative assertions so an absent
// implementation cannot masquerade as a successful validation rejection.
interface Message {
  readonly id:string;readonly classId:string;readonly authorId:string;readonly messageSeq:string;
  readonly text:string;readonly acceptedAt:bigint;readonly hiddenAt:bigint|null;
  readonly hiddenBy:string|null;readonly hiddenEventSeq:string|null;
}
interface Context {readonly id:string;readonly classId:string;readonly authorId:string;readonly messageSeq:string;readonly at:bigint}
interface Admission {readonly id:string;readonly classId:string;readonly authorId:string;readonly acceptedAt:bigint;readonly hiddenAt:bigint|null}
interface QuotaContext {readonly classId:string;readonly authorId:string;readonly at:bigint;readonly confirmedReplay?:boolean}
function implementation<T>(name:string):T {
  const value:unknown=Reflect.get(contract,name);
  if(typeof value!=='function')throw new Error(`T045 pending: ${name} is not implemented.`);
  return value as T;
}
beforeEach(()=>{for(const name of ['normalizeClassMessageText','prepareClassMessage','checkClassMessageQuota'])implementation(name);});
const text=(input:unknown)=>implementation<(v:unknown)=>string>('normalizeClassMessageText')(input);
const prepare=(value:string,context:Context)=>implementation<(v:string,c:Context)=>Message>('prepareClassMessage')(value,context);
const quota=(history:readonly Admission[],context:QuotaContext)=>implementation<(h:readonly Admission[],c:QuotaContext)=>void>('checkClassMessageQuota')(history,context);
const classId='10000000-0000-4000-8000-000000000001',authorId='10000000-0000-4000-8000-000000000002';
const at=9007199254741001000n,windowUs=10000000n;
const context:Context=Object.freeze({id:'10000000-0000-4000-8000-000000000003',classId,authorId,messageSeq:'9007199254741003',at});
function history(count:number,acceptedAt=at-1n):readonly Admission[] {
  return Object.freeze(Array.from({length:count},(_,i)=>Object.freeze({id:`message-${i}`,classId,authorId,acceptedAt,hiddenAt:null})));
}
const decision=(time=at,extra:Partial<QuotaContext>={}):QuotaContext=>Object.freeze({classId,authorId,at:time,...extra});

test('MT01 uniform Unicode trim preserves interior line breaks, tabs and inert literal text',()=>{
  expect(text('\u00a0\ufeff <script>demo()</script>\n\ttexto & https://example.invalid/ \u3000')).toBe('<script>demo()</script>\n\ttexto & https://example.invalid/');
});
test.each([1,1000])('MT02 accepts %i Unicode code points, including supplementary characters',length=>{
  expect(text('🎓'.repeat(length))).toBe('🎓'.repeat(length));
});
test('MT03 counts after trim without silently normalizing or truncating the original',()=>{
  expect(text(' \t'+'x'.repeat(1000)+'\n ')).toBe('x'.repeat(1000));
  expect(text(' e\u0301 ')).toBe('e\u0301');expect(text('é')).not.toBe(text('e\u0301'));
});
test.each(['',' \t\n','\u00a0\ufeff\u3000','x'.repeat(1001),'🎓'.repeat(1001),'a\0b','\ud800','\udc00','a\ud800b'])('MT04 rejects invalid message %#',value=>{
  expect(()=>text(value)).toThrow(expect.objectContaining({code:'VALIDATION_ERROR',fields:['text']}));
});
test.each([undefined,null,0,false,{},[],['hello'],{text:'hello'}])('MT05 never coerces a non-string %#',value=>{
  expect(()=>text(value)).toThrow(expect.objectContaining({code:'VALIDATION_ERROR',fields:['text']}));
});
test('MT06 records the exact original and microseconds, with immutable identity and no invented hidden state',()=>{
  const input=Object.freeze({...context}),message=prepare('  Pregunta 🎓\nsegunda línea  ',input);
  expect(message).toEqual({id:context.id,classId,authorId,messageSeq:context.messageSeq,text:'Pregunta 🎓\nsegunda línea',acceptedAt:at,hiddenAt:null,hiddenBy:null,hiddenEventSeq:null});
  expect(input).toEqual(context);expect(Object.isFrozen(message)).toBe(true);
});
test.each([0,1,9])('MQ01 %i previously accepted messages allow one new intention',count=>{
  expect(quota(history(count),decision())).toBeUndefined();
});
test('MQ02 ten accepted messages reject the eleventh with a whole-second retry delay',()=>{
  expect(()=>quota(history(10),decision())).toThrow(expect.objectContaining({code:'RATE_LIMITED',retryAfterSeconds:10}));
});
test.each([-1n,0n,1n])('MQ03 the lower window boundary is open at %+s microseconds',offset=>{
  const work=()=>quota(history(10,at-windowUs+offset),decision());
  if(offset>0n)expect(work).toThrow(expect.objectContaining({code:'RATE_LIMITED',retryAfterSeconds:1}));else expect(work()).toBeUndefined();
});
test('MQ04 accepted at the decision instant counts; precision never passes through Number/Date',()=>{
  expect(()=>quota(history(10,at),decision())).toThrow(expect.objectContaining({code:'RATE_LIMITED',retryAfterSeconds:10}));
});
test('MQ05 hidden messages still consume the same admission quota',()=>{
  const hidden=history(10,at-100n).map(row=>Object.freeze({...row,hiddenAt:at-1n}));
  expect(()=>quota(Object.freeze(hidden),decision())).toThrow(expect.objectContaining({code:'RATE_LIMITED'}));
});
test('MQ06 the budget is per author and class, never per connection',()=>{
  const same=history(10),irrelevant=history(20).map((r,i)=>Object.freeze({...r,classId:i%2?'other-class':classId,authorId:i%2?authorId:'other-author'}));
  expect(quota(irrelevant,decision())).toBeUndefined();
  // Two callers backed by the same confirmed facts cannot obtain extra slots.
  for(let connection=0;connection<2;connection++)expect(()=>quota([...irrelevant,...same],decision())).toThrow(expect.objectContaining({code:'RATE_LIMITED'}));
});
test('MQ07 rejection and decision-only checks do not mutate or consume persisted admissions',()=>{
  const facts=history(9),before=facts.map(r=>({...r}));quota(facts,decision());quota(facts,decision());expect(facts).toEqual(before);
});
test('MQ08 a ledger-confirmed replay consumes no new admission even when quota is full',()=>{
  const facts=history(10);expect(quota(facts,decision(at,{confirmedReplay:true}))).toBeUndefined();expect(facts).toHaveLength(10);
});
test('MQ09 a clock behind a known accepted fact fails safely rather than granting a slot',()=>{
  expect(()=>quota(history(1,at+1n),decision())).toThrow(expect.objectContaining({code:'TEMPORARILY_UNAVAILABLE'}));
});
test('MQ10 retry is the earliest release among unordered facts, rounded up from microseconds',()=>{
  const facts=history(10,at-2000000n).map((r,i)=>Object.freeze({...r,acceptedAt:i===7?at-8999999n:r.acceptedAt}));
  expect(()=>quota(Object.freeze(facts),decision())).toThrow(expect.objectContaining({code:'RATE_LIMITED',retryAfterSeconds:2}));
});

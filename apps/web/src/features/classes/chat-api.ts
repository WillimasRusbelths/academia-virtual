import { ApiFailure } from '../../shared/api-client';
import type { ApiClient } from '../../shared/api-client';
import { readSession,readStudentClass } from './api';
import type { ManagedClass,StudentClass } from './api';

export interface ChatMessage {readonly id:string;readonly messageSeq:string;readonly author:{readonly id:string;readonly name:string;readonly role:'STUDENT'|'TEACHER'|'ADMIN'};readonly acceptedAt:string;readonly viewVersion:string;readonly hidden:boolean;readonly text?:string}
export interface ChatRestriction {readonly studentId:string;readonly muted:boolean;readonly revision:string;readonly viewVersion:string}
export interface ChatSnapshot {readonly items:readonly ChatMessage[];readonly highWatermark:string;readonly nextBeforeSeq:string|null;readonly hasOlder:boolean;readonly session:StudentClass|ManagedClass;readonly ownRestriction:ChatRestriction|null;readonly restrictions?:readonly ChatRestriction[]}
export interface ChatChange {readonly eventSeq:string;readonly occurredAt:string;readonly type:string;readonly message?:ChatMessage;readonly session?:StudentClass|ManagedClass;readonly restriction?:ChatRestriction;readonly revision?:string}
export interface ChatChanges {readonly items:readonly ChatChange[];readonly nextCursor:string;readonly highWatermark:string;readonly hasMore:boolean}
export interface ChatResult {readonly resource:ChatMessage;readonly command:{readonly id:string;readonly replayed:boolean;readonly result:'APPLIED';readonly appliedRevision:null;readonly appliedEventSeq:string}}
export type ChatLookup={readonly result:'NOT_CONFIRMED'}|{readonly result:'APPLIED';readonly response:ChatResult};
export const chatUnavailable=():never=>{throw new ApiFailure(503,'TEMPORARILY_UNAVAILABLE','No se pudo confirmar el chat. Vuelve a consultar.');};
export function chatRecord(value:unknown,keys:readonly string[]):Record<string,unknown> {
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||keys.some(k=>!Object.hasOwn(value,k)))return chatUnavailable();
  return value as Record<string,unknown>;
}
export const chatUuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
export const chatSeq=(value:unknown,zero=false):value is string=>typeof value==='string'&&(zero?/^(0|[1-9]\d{0,18})$/:/^[1-9]\d{0,18}$/).test(value)&&BigInt(value)<=9223372036854775807n;
const time=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,23)===v.slice(0,23);
export function readChatMessage(value:unknown):ChatMessage {
  const hidden=!!value&&typeof value==='object'&&'hidden'in value&&value.hidden===true;
  const r=chatRecord(value,['id','messageSeq','author','acceptedAt','viewVersion','hidden',...(hidden?[]:['text'])]),a=chatRecord(r.author,['id','name','role']);
  if(!chatUuid(r.id)||!chatUuid(a.id)||typeof a.name!=='string'||!a.name.trim()||a.name.length>1000||!['STUDENT','TEACHER','ADMIN'].includes(String(a.role))
    ||!chatSeq(r.messageSeq)||!chatSeq(r.viewVersion)||BigInt(r.viewVersion)<BigInt(r.messageSeq)||!time(r.acceptedAt)||typeof r.hidden!=='boolean'
    ||hidden&&r.viewVersion===r.messageSeq||!hidden&&r.viewVersion!==r.messageSeq
    ||!hidden&&(typeof r.text!=='string'||!r.text.trim()||r.text.trim()!==r.text||[...r.text].length>1000||/[\0\p{Surrogate}]/u.test(r.text)))return chatUnavailable();
  return Object.freeze({...r,author:Object.freeze({...a})}) as unknown as ChatMessage;
}
function restriction(value:unknown):ChatRestriction {
  const r=chatRecord(value,['studentId','muted','revision','viewVersion']);
  if(!chatUuid(r.studentId)||typeof r.muted!=='boolean'||!chatSeq(r.revision)||!chatSeq(r.viewVersion))return chatUnavailable();
  return Object.freeze({...r}) as unknown as ChatRestriction;
}
function list<T>(value:unknown,parse:(v:unknown)=>T,max=100):readonly T[] {
  if(!Array.isArray(value)||value.length>max)return chatUnavailable();return Object.freeze(value.map(parse));
}
function ordered(items:readonly {messageSeq:string;id:string}[]) {
  const seen=new Set<string>();for(let i=0;i<items.length;i++){if(seen.has(items[i].id)||i>0&&BigInt(items[i-1].messageSeq)>=BigInt(items[i].messageSeq))return chatUnavailable();seen.add(items[i].id);}
}
export function createChatApi(client:ApiClient,audience:'STUDENT'|'MANAGER',signal?:AbortSignal) {
  const id=(v:string)=>chatUuid(v)?v:chatUnavailable();
  const session=(v:unknown,classId:string)=>{const r=audience==='STUDENT'?readStudentClass(v):readSession(v);if(r.id!==classId||!['LIVE','FINISHED'].includes(r.state))return chatUnavailable();return r;};
  function result(raw:unknown,commandId:string):ChatResult {
    const r=chatRecord(raw,['resource','command']),c=chatRecord(r.command,['id','replayed','result','appliedRevision','appliedEventSeq']),m=readChatMessage(r.resource);
    if(c.id!==commandId||typeof c.replayed!=='boolean'||c.result!=='APPLIED'||c.appliedRevision!==null||!chatSeq(c.appliedEventSeq)||c.appliedEventSeq!==m.messageSeq)return chatUnavailable();
    return Object.freeze({resource:m,command:Object.freeze({...c})}) as unknown as ChatResult;
  }
  return {
    generationSignal:signal,
    scope:(next:AbortSignal)=>createChatApi(client,audience,signal?AbortSignal.any([signal,next]):next),
    async ticket(classId:string):Promise<{readonly ticket:string;readonly expiresAt:string}> {
      const r=chatRecord(await client.request('/classes/sessions/'+id(classId)+'/socket-tickets',{method:'POST',body:{},signal}),['ticket','expiresAt']);
      if(typeof r.ticket!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(r.ticket)||!time(r.expiresAt))return chatUnavailable();
      return Object.freeze({ticket:r.ticket,expiresAt:r.expiresAt as string});
    },
    async history(classId:string,beforeSeq?:string):Promise<ChatSnapshot> {
      if(beforeSeq!==undefined&&!chatSeq(beforeSeq))return chatUnavailable();
      const r=chatRecord(await client.request('/classes/sessions/'+id(classId)+'/messages',{query:{limit:50,beforeSeq},signal}),
        ['items','highWatermark','nextBeforeSeq','hasOlder','session','ownRestriction',...(audience==='MANAGER'?['restrictions']:[])]);
      if(!chatSeq(r.highWatermark,true)||typeof r.hasOlder!=='boolean'||!(r.nextBeforeSeq===null||chatSeq(r.nextBeforeSeq))||r.hasOlder!==(r.nextBeforeSeq!==null))return chatUnavailable();
      const items=list(r.items,readChatMessage);ordered(items);
      if(items.some(m=>BigInt(m.viewVersion)>BigInt(r.highWatermark as string)||beforeSeq!==undefined&&BigInt(m.messageSeq)>=BigInt(beforeSeq))||r.hasOlder&&r.nextBeforeSeq!==items[0]?.messageSeq)return chatUnavailable();
      const view=session(r.session,classId),own=r.ownRestriction===null?null:restriction(r.ownRestriction);
      const restrictions=audience==='MANAGER'?list(r.restrictions,restriction,15000):undefined;
      if(BigInt(view.viewVersion)>BigInt(r.highWatermark)||own&&BigInt(own.viewVersion)>BigInt(r.highWatermark)||restrictions?.some(v=>BigInt(v.viewVersion)>BigInt(r.highWatermark as string)))return chatUnavailable();
      return Object.freeze({...r,items,session:view,ownRestriction:own,...(restrictions?{restrictions}:{})}) as unknown as ChatSnapshot;
    },
    async changes(classId:string,after:string):Promise<ChatChanges> {
      if(!chatSeq(after,true))return chatUnavailable();
      const r=chatRecord(await client.request('/classes/sessions/'+id(classId)+'/changes',{query:{after,limit:50},signal}),['items','nextCursor','highWatermark','hasMore']);
      if(!chatSeq(r.nextCursor,true)||!chatSeq(r.highWatermark,true)||typeof r.hasMore!=='boolean'||BigInt(r.nextCursor)<BigInt(after)||BigInt(r.nextCursor)>BigInt(r.highWatermark)
        ||r.hasMore&&(BigInt(r.nextCursor)<=BigInt(after)||r.nextCursor===r.highWatermark)||!r.hasMore&&r.nextCursor!==r.highWatermark)return chatUnavailable();
      let previous=BigInt(after);
      const items=list(r.items,value=>{
        if(!value||typeof value!=='object'||!('type'in value))return chatUnavailable();
        const type=value.type,payload=typeof type==='string'&&['MESSAGE_SENT','MESSAGE_HIDDEN'].includes(type)?'message':typeof type==='string'&&['STUDENT_MUTED','STUDENT_UNMUTED'].includes(type)?'restriction':type==='VIDEO_REFERENCE_CHANGED'?'revision':typeof type==='string'&&['CREATED','EDITED','STARTED','FINISHED','CANCELLED'].includes(type)?'session':chatUnavailable();
        const row=chatRecord(value,['type','eventSeq','occurredAt',payload]);
        if(!chatSeq(row.eventSeq)||BigInt(row.eventSeq)<=previous||BigInt(row.eventSeq)>BigInt(r.nextCursor as string)||!time(row.occurredAt))return chatUnavailable();previous=BigInt(row.eventSeq);
        const projection=payload==='message'?readChatMessage(row.message):payload==='restriction'?restriction(row.restriction):payload==='session'?session(row.session,classId):chatSeq(row.revision)?row.revision:chatUnavailable();
        if(type==='MESSAGE_HIDDEN'&&typeof projection!=='string'&&'hidden'in projection&&!projection.hidden)return chatUnavailable();
        if(typeof projection!=='string'&&BigInt(projection.viewVersion)>BigInt(r.highWatermark as string))return chatUnavailable();
        return Object.freeze({...row,[payload]:projection}) as unknown as ChatChange;
      });
      return Object.freeze({...r,items}) as unknown as ChatChanges;
    },
    async send(classId:string,commandId:string,text:string) {return result(await client.request('/classes/sessions/'+id(classId)+'/messages',{method:'POST',body:{commandId:id(commandId),text},signal}),commandId);},
    async command(commandId:string):Promise<ChatLookup> {
      const raw=await client.request('/classes/commands/'+id(commandId),{signal}),applied=!!raw&&typeof raw==='object'&&'result'in raw&&raw.result==='APPLIED';
      const r=chatRecord(raw,applied?['result','response']:['result']);if(r.result==='NOT_CONFIRMED')return {result:'NOT_CONFIRMED'};
      if(r.result!=='APPLIED')return chatUnavailable();return {result:'APPLIED',response:result(r.response,commandId)};
    },
  };
}
export type ChatApi=ReturnType<typeof createChatApi>;

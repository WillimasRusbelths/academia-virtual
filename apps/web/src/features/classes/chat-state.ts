import type { ChatMessage,ChatSnapshot,ChatChanges,ChatRestriction } from './chat-api';
import { chatUnavailable } from './chat-api';
export interface ChatData {readonly messages:readonly ChatMessage[];readonly session?:ChatSnapshot['session'];readonly cursor?:string;readonly nextBeforeSeq:string|null;readonly hasOlder:boolean;readonly hasMoreChanges:boolean;readonly ownRestriction:ChatRestriction|null;readonly restrictions:readonly ChatRestriction[]}
export const emptyChat=():ChatData=>Object.freeze({messages:Object.freeze([]),nextBeforeSeq:null,hasOlder:false,hasMoreChanges:false,ownRestriction:null,restrictions:Object.freeze([])});
export function mergeChatMessages(current:readonly ChatMessage[],incoming:readonly ChatMessage[]):readonly ChatMessage[] {
  const byId=new Map(current.map(m=>[m.id,m]));
  for(const row of incoming){
    const old=byId.get(row.id);
    if(old&&(old.messageSeq!==row.messageSeq||old.author.id!==row.author.id||old.acceptedAt!==row.acceptedAt))return chatUnavailable();
    if(old?.hidden&&!row.hidden)continue;
    if(old&&!row.hidden&&BigInt(old.viewVersion)>BigInt(row.viewVersion))continue;
    if(old?.hidden&&row.hidden&&BigInt(old.viewVersion)>BigInt(row.viewVersion))continue;
    byId.set(row.id,row);
  }
  const rows=[...byId.values()].sort((a,b)=>BigInt(a.messageSeq)<BigInt(b.messageSeq)?-1:BigInt(a.messageSeq)>BigInt(b.messageSeq)?1:0);
  if(rows.some((m,i)=>i>0&&rows[i-1].messageSeq===m.messageSeq))return chatUnavailable();return Object.freeze(rows);
}
const newer=<T extends {readonly viewVersion:string}>(old:T|null|undefined,next:T)=>old&&BigInt(old.viewVersion)>BigInt(next.viewVersion)?old:next;
export function mergeChatRestrictions(current:readonly ChatRestriction[],incoming:readonly ChatRestriction[]):readonly ChatRestriction[] {
  const rows=new Map(current.map(r=>[r.studentId,r]));for(const r of incoming)rows.set(r.studentId,newer(rows.get(r.studentId),r));return Object.freeze([...rows.values()]);
}
export function applyChatSnapshot(state:ChatData,page:ChatSnapshot,older=false):ChatData {
  const keepCursor=older||(state.cursor!==undefined&&BigInt(page.highWatermark)<BigInt(state.cursor));
  return Object.freeze({...state,messages:mergeChatMessages(state.messages,page.items),session:newer(state.session,page.session),
    cursor:keepCursor?state.cursor:page.highWatermark,nextBeforeSeq:page.nextBeforeSeq,hasOlder:page.hasOlder,hasMoreChanges:keepCursor?state.hasMoreChanges:false,
    restrictions:mergeChatRestrictions(state.restrictions,page.restrictions??[]),ownRestriction:page.ownRestriction?newer(state.ownRestriction,page.ownRestriction):state.ownRestriction});
}
export function applyChatChanges(state:ChatData,page:ChatChanges):ChatData {
  if(state.cursor===undefined||BigInt(page.nextCursor)<BigInt(state.cursor)||BigInt(page.nextCursor)>BigInt(page.highWatermark))return chatUnavailable();
  let messages=state.messages,session=state.session,ownRestriction=state.ownRestriction,restrictions=state.restrictions;
  for(const event of page.items){
    if(event.message)messages=mergeChatMessages(messages,[event.message]);
    if(event.session)session=newer(session,event.session);
    // For students the server exposes only their own restriction. Managers
    // receive referenced restrictions but these never disable their composer.
    if(event.restriction&&session&&!('actions'in session))ownRestriction=newer(ownRestriction,event.restriction);
    if(event.restriction&&session&&'actions'in session)restrictions=mergeChatRestrictions(restrictions,[event.restriction]);
  }
  return Object.freeze({...state,messages,session,ownRestriction,restrictions,cursor:page.nextCursor,hasMoreChanges:page.hasMore});
}

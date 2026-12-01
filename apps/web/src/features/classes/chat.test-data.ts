import type { ChatSnapshot,ChatMessage } from './chat-api';
export const chatClassId='11111111-1111-4111-8111-111111111111',chatAuthorId='22222222-2222-4222-8222-222222222222',chatCommandId='33333333-3333-4333-8333-333333333333';
export const chatAt='2026-11-20T12:00:00.000001Z';
export const chatMessage=(seq='1',extra:Partial<ChatMessage>={}):ChatMessage=>({id:'44444444-4444-4444-8444-'+seq.padStart(12,'0').slice(-12),messageSeq:seq,author:{id:chatAuthorId,name:'Alumno ficticio',role:'STUDENT'},acceptedAt:chatAt,viewVersion:seq,hidden:false,text:'Pregunta <script>literal</script>',...extra});
export const chatSnapshot=(extra:Partial<ChatSnapshot>={}):ChatSnapshot=>({items:[chatMessage()],highWatermark:'1',nextBeforeSeq:null,hasOlder:false,ownRestriction:null,session:{id:chatClassId,groupId:chatAuthorId,title:'Clase ficticia',description:null,state:'LIVE',revision:'2',viewVersion:'0',createdAt:chatAt,updatedAt:chatAt,startedAt:chatAt,finishedAt:null,cancelledAt:null},...extra});

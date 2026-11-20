import {expect,test,vi} from 'vitest';
import {createChatApi} from './chat-api';
import type {ApiClient} from '../../shared/api-client';
import {chatSnapshot,chatMessage,chatClassId,chatCommandId,chatAuthorId,chatAt} from './chat.test-data';
const request=()=>vi.fn<ApiClient['request']>();
test.each([{ticket:'short',expiresAt:'2027-01-01T00:00:30.000000Z'},
  {ticket:'a'.repeat(43),expiresAt:'invalid'},
  {ticket:'a'.repeat(43),expiresAt:'2027-01-01T00:00:30.000000Z',secret:'extra'}])('ticket response is closed and validated',async value=>{
  const api=createChatApi({request:request().mockResolvedValue(value) as ApiClient['request']},'STUDENT');
  await expect(api.ticket(chatClassId)).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
});
test('snapshot and older history use a scoped GET without advancing a command',async()=>{
  const fn=request().mockResolvedValue(chatSnapshot()),abort=new AbortController(),api=createChatApi({request:fn as ApiClient['request']},'STUDENT').scope(abort.signal);
  expect((await api.history(chatClassId)).items).toHaveLength(1);await api.history(chatClassId,'2');
  expect(fn.mock.calls[1]).toEqual(['/classes/sessions/'+chatClassId+'/messages',{query:{limit:50,beforeSeq:'2'},signal:abort.signal}]);
});
test.each(['secret','text','createdBy'])('closed snapshot rejects extra field %s',async field=>{
  const fn=request().mockResolvedValue({...chatSnapshot(),[field]:'private'});await expect(createChatApi({request:fn as ApiClient['request']},'STUDENT').history(chatClassId)).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
});
test.each(['hidden-text','duplicate','descending','future-version','foreign-session','numeric-seq','author-email'])('snapshot rejects %s atomically',async kind=>{
  const s=chatSnapshot(),m=chatMessage();
  const raw=kind==='hidden-text'?{...s,items:[{...m,hidden:true}]}:kind==='duplicate'?{...s,items:[m,m]}:kind==='descending'?{...s,highWatermark:'2',items:[chatMessage('2'),m]}:kind==='future-version'?{...s,items:[{...m,viewVersion:'2'}]}:kind==='foreign-session'?{...s,session:{...s.session,id:chatCommandId}}:kind==='numeric-seq'?{...s,items:[{...m,messageSeq:1}]}:{...s,items:[{...m,author:{...m.author,email:'private@example.test'}}]};
  await expect(createChatApi({request:request().mockResolvedValue(raw) as ApiClient['request']},'STUDENT').history(chatClassId)).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
});
test('delta permits filtered empty intervals and rejects backward, future and unprocessed cursors',async()=>{
  const fn=request(),api=createChatApi({request:fn as ApiClient['request']},'STUDENT');
  fn.mockResolvedValue({items:[],nextCursor:'2',highWatermark:'3',hasMore:true});expect((await api.changes(chatClassId,'1')).nextCursor).toBe('2');
  for(const raw of [{items:[],nextCursor:'0',highWatermark:'3',hasMore:true},{items:[],nextCursor:'4',highWatermark:'3',hasMore:false},{items:[],nextCursor:'2',highWatermark:'3',hasMore:false}]){
    fn.mockResolvedValue(raw);await expect(api.changes(chatClassId,'1')).rejects.toBeDefined();
  }
});
test('old SEND may project a current tombstone without historical text',async()=>{
  const {text:_,...m}=chatMessage();void _;
  const fn=request().mockResolvedValue({items:[{type:'MESSAGE_SENT',eventSeq:'1',occurredAt:chatAt,message:{...m,hidden:true,viewVersion:'2'}}],nextCursor:'1',highWatermark:'2',hasMore:true});
  expect((await createChatApi({request:fn as ApiClient['request']},'STUDENT').changes(chatClassId,'0')).items[0].message).not.toHaveProperty('text');
});
test('confirmed SEND receipt is tied to command and message; NOT_CONFIRMED never sends',async()=>{
  const fn=request().mockResolvedValueOnce({resource:chatMessage(),command:{id:chatCommandId,replayed:false,result:'APPLIED',appliedRevision:null,appliedEventSeq:'1'}}).mockResolvedValueOnce({result:'NOT_CONFIRMED'});
  const api=createChatApi({request:fn as ApiClient['request']},'STUDENT');await api.send(chatClassId,chatCommandId,'Pregunta');expect(await api.command(chatCommandId)).toEqual({result:'NOT_CONFIRMED'});
  expect(fn.mock.calls.map(c=>c[1]?.method??'GET')).toEqual(['POST','GET']);
  fn.mockResolvedValue({resource:chatMessage(),command:{id:chatCommandId,replayed:true,result:'APPLIED',appliedRevision:'2',appliedEventSeq:'1'}});await expect(api.send(chatClassId,chatCommandId,'Pregunta')).rejects.toBeDefined();
});
test('manager snapshot accepts only management metadata and referenced restrictions',async()=>{
  const s=chatSnapshot(),managed={...s,session:{...s.session,createdBy:chatAuthorId,updatedBy:chatAuthorId,actions:{edit:true,start:false,finish:true,cancel:false}},restrictions:[{studentId:chatAuthorId,muted:true,revision:'1',viewVersion:'1'}]};
  const fn=request().mockResolvedValue(managed);expect((await createChatApi({request:fn as ApiClient['request']},'MANAGER').history(chatClassId)).restrictions).toHaveLength(1);
  await expect(createChatApi({request:fn as ApiClient['request']},'STUDENT').history(chatClassId)).rejects.toBeDefined();
});

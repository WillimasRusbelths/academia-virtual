import {expect,test} from 'vitest';
import {emptyChat,applyChatSnapshot,applyChatChanges,mergeChatMessages} from './chat-state';
import {chatMessage,chatSnapshot,chatAt} from './chat.test-data';

test('numeric ordering and deduplication preserve exact large sequences',()=>{
  const a=chatMessage('9007199254741001'),b=chatMessage('9007199254741002');
  expect(mergeChatMessages([b],[a,b]).map(m=>m.messageSeq)).toEqual([a.messageSeq,b.messageSeq]);
});
test('hidden tombstone dominates an older visible page, including equal versions',()=>{
  const original=chatMessage(),{text:_,...base}=original;void _;
  const hidden={...base,hidden:true,viewVersion:'2'};
  for(const visible of [original,{...original,viewVersion:'2'}])expect(mergeChatMessages([hidden],[visible])[0]).not.toHaveProperty('text');
});
test('duplicate sequence or mutable identity rejects the whole merge without mutating input',()=>{
  const original=Object.freeze([chatMessage()]);
  expect(()=>mergeChatMessages(original,[chatMessage('1',{id:chatMessage('2').id})])).toThrow();
  expect(()=>mergeChatMessages(original,[chatMessage('2',{id:chatMessage().id})])).toThrow();expect(original).toHaveLength(1);
});
test('older history never changes the global cursor and retains new tombstones',()=>{
  const state=applyChatSnapshot(emptyChat(),chatSnapshot({items:[chatMessage('3')],highWatermark:'3',hasOlder:true,nextBeforeSeq:'3'}));
  const older=applyChatSnapshot(state,chatSnapshot({items:[chatMessage('1')],highWatermark:'5'}),true);
  expect(older.cursor).toBe('3');expect(older.messages.map(m=>m.messageSeq)).toEqual(['1','3']);
});
test('filtered delta advances cursor only after an entire valid page is applied',()=>{
  const state=applyChatSnapshot(emptyChat(),chatSnapshot());
  expect(applyChatChanges(state,{items:[],nextCursor:'2',highWatermark:'3',hasMore:true}).cursor).toBe('2');
  expect(()=>applyChatChanges(state,{items:[{type:'MESSAGE_SENT',eventSeq:'2',occurredAt:chatAt,message:chatMessage('1',{id:chatMessage('2').id})}],nextCursor:'2',highWatermark:'2',hasMore:false})).toThrow();
  expect(state.cursor).toBe('1');expect(state.messages).toHaveLength(1);
});
test('SEND confirmation merges without skipping changes between snapshot and response',()=>{
  const state=applyChatSnapshot(emptyChat(),chatSnapshot());
  const messages=mergeChatMessages(state.messages,[chatMessage('3')]);expect(messages).toHaveLength(2);expect(state.cursor).toBe('1');
});
test('state and own restriction use their resource versions independently of event position',()=>{
  const state=applyChatSnapshot(emptyChat(),chatSnapshot());
  const next=applyChatChanges(state,{items:[{type:'STUDENT_UNMUTED',eventSeq:'2',occurredAt:chatAt,restriction:{studentId:chatMessage().author.id,muted:false,revision:'2',viewVersion:'4'}}],nextCursor:'2',highWatermark:'4',hasMore:true});
  expect(next.ownRestriction?.viewVersion).toBe('4');expect(next.cursor).toBe('2');
});

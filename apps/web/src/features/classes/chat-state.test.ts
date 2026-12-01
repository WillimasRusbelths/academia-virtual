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

test('a stale snapshot cannot rewind the cursor, reopen a finished class or reveal an already hidden message',()=>{
  const initial=applyChatSnapshot(emptyChat(),chatSnapshot()),original=chatMessage(),{text:_,...base}=original;void _;
  const finished={...chatSnapshot().session,state:'FINISHED' as const,revision:'3',viewVersion:'5',finishedAt:chatAt};
  const current=applyChatChanges(initial,{items:[{type:'MESSAGE_HIDDEN',eventSeq:'4',occurredAt:chatAt,message:{...base,hidden:true,viewVersion:'4'}},
    {type:'FINISHED',eventSeq:'5',occurredAt:chatAt,session:finished}],nextCursor:'5',highWatermark:'5',hasMore:false});
  const late=applyChatSnapshot(current,chatSnapshot());
  expect(late.cursor).toBe('5');expect(late.session?.state).toBe('FINISHED');expect(late.messages[0]).not.toHaveProperty('text');
});

test('a hidden message stays hidden after repeated older history and visible projections with larger versions',()=>{
  const {text:_,...base}=chatMessage();void _;
  let state=applyChatSnapshot(emptyChat(),chatSnapshot({items:[{...base,hidden:true,viewVersion:'4'}],highWatermark:'4'}));
  for(const viewVersion of ['1','4','99'])state=applyChatSnapshot(state,chatSnapshot({items:[chatMessage('1',{viewVersion})],highWatermark:'99'}),true);
  expect(state.messages).toHaveLength(1);expect(state.messages[0]).not.toHaveProperty('text');expect(state.cursor).toBe('4');
});

test('a malformed later projection rejects the entire delta without partially applying its tombstone',()=>{
  const state=applyChatSnapshot(emptyChat(),chatSnapshot()),{text:_,...base}=chatMessage();void _;
  expect(()=>applyChatChanges(state,{items:[{type:'MESSAGE_HIDDEN',eventSeq:'2',occurredAt:chatAt,message:{...base,hidden:true,viewVersion:'2'}},
    {type:'MESSAGE_SENT',eventSeq:'3',occurredAt:chatAt,message:chatMessage('2',{id:base.id})}],nextCursor:'3',highWatermark:'3',hasMore:false})).toThrow();
  expect(state.cursor).toBe('1');expect(state.messages[0].hidden).toBe(false);expect(state.messages[0]).toHaveProperty('text');
});

test('an old snapshot and an old unmute projection cannot remove a newer restriction',()=>{
  const muted={studentId:chatMessage().author.id,muted:true,revision:'3',viewVersion:'6'};
  const state=applyChatSnapshot(emptyChat(),chatSnapshot({ownRestriction:muted,highWatermark:'6'}));
  const snapshot=applyChatSnapshot(state,chatSnapshot({ownRestriction:{...muted,muted:false,revision:'2',viewVersion:'4'}}));
  const next=applyChatChanges(snapshot,{items:[{type:'STUDENT_UNMUTED',eventSeq:'7',occurredAt:chatAt,
    restriction:{...muted,muted:false,revision:'2',viewVersion:'4'}}],nextCursor:'7',highWatermark:'7',hasMore:false});
  expect(next.ownRestriction).toEqual(muted);
});

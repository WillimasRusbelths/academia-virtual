import { expect,test,vi } from 'vitest';
import { ApiFailure } from '../../shared/api-client';
import { createVideoManagementController } from './video-management';
import type { ClassVideoApi, VideoReference, VideoResult } from './api';
const classId='11111111-1111-4111-8111-111111111111',commandId='22222222-2222-4222-8222-222222222222';
const reference:VideoReference={classId,provider:'YOUTUBE_DEMO',videoId:null,revision:'0',updatedAt:null};
const configured:VideoReference={...reference,videoId:'test_id0001',revision:'1',updatedAt:'2026-11-19T12:00:00.000001Z'};
const result:VideoResult={resource:configured,command:{id:commandId,replayed:false,result:'APPLIED',appliedRevision:'1',appliedEventSeq:'1'}};
function setup() {
  const referenceRead=vi.fn().mockResolvedValue(reference),setReference=vi.fn().mockResolvedValue(result),command=vi.fn();let signal:AbortSignal|undefined;
  const api={reference:referenceRead,setReference,command,scope:vi.fn((s:AbortSignal)=>{signal=s;return api;})} as unknown as ClassVideoApi;
  const controller=createVideoManagementController(api,classId,()=>commandId);
  return {controller,referenceRead,setReference,command,signal:()=>signal};
}
test('VM01 saving uses independent reference revision and canonical command, not class metadata',async()=>{
  const s=setup();await s.controller.load();s.controller.draft('test_id0001');await s.controller.save();
  expect(s.setReference).toHaveBeenCalledExactlyOnceWith(classId,{commandId,expectedRevision:'0',videoId:'test_id0001'});
  expect(s.controller.snapshot()).toMatchObject({phase:'READY',reference:configured});s.controller.dispose();
});
test.each(['https://www.youtube.com/watch?v=test_id0001',' test_id0001','test_id0001 ','<iframe>','short','áest_id0001'])('VM02 rejects noncanonical input %s without sending',async value=>{
  const s=setup();await s.controller.load();s.controller.draft(value);await s.controller.save();expect(s.setReference).not.toHaveBeenCalled();s.controller.dispose();
});
test('VM03 empty draft removes reference as null',async()=>{
  const s=setup();s.referenceRead.mockResolvedValue(configured);await s.controller.load();s.controller.draft('');await s.controller.save();
  expect(s.setReference).toHaveBeenCalledWith(classId,{commandId,expectedRevision:'1',videoId:null});s.controller.dispose();
});
test('VM04 uncertain receipt freezes intent, recovers before manual identical retry',async()=>{
  const s=setup();await s.controller.load();s.controller.draft('test_id0001');s.setReference.mockRejectedValueOnce(new Error('network'));
  await s.controller.save();expect(s.controller.snapshot().phase).toBe('UNCERTAIN');s.controller.draft('test_id0002');await s.controller.save();
  expect(s.setReference).toHaveBeenCalledOnce();s.command.mockResolvedValue({result:'NOT_CONFIRMED'});await s.controller.recover();expect(s.controller.snapshot().phase).toBe('RETRY_READY');
  await s.controller.retry();expect(s.setReference.mock.calls[0]).toEqual(s.setReference.mock.calls[1]);s.controller.dispose();
});
test('VM05 confirmed command recovery never repeats mutation',async()=>{
  const s=setup();await s.controller.load();s.controller.draft('test_id0001');s.setReference.mockRejectedValueOnce(new Error());await s.controller.save();
  s.command.mockResolvedValue({result:'APPLIED',response:{...result,command:{...result.command,replayed:true}}});await s.controller.recover();
  expect(s.setReference).toHaveBeenCalledOnce();expect(s.controller.snapshot().reference).toEqual(configured);s.controller.dispose();
});
test('VM06 conflict requires comparison and explicit revision adoption preserving draft',async()=>{
  const s=setup();await s.controller.load();s.controller.draft('test_id0002');s.setReference.mockRejectedValueOnce(new ApiFailure(409,'CLASS_VERSION_CONFLICT','private'));
  await s.controller.save();await s.controller.save();expect(s.setReference).toHaveBeenCalledOnce();
  s.referenceRead.mockResolvedValue(configured);await s.controller.compare();expect(s.controller.snapshot().comparison).toEqual(configured);
  s.controller.adopt();expect(s.controller.snapshot()).toMatchObject({phase:'READY',draft:'test_id0002',reference:configured});
  await s.controller.save();expect(s.setReference.mock.calls[1][1]).toMatchObject({expectedRevision:'1',videoId:'test_id0002'});s.controller.dispose();
});
test.each([401,403,404])('VM07 authority denial %s erases draft and aborts scope',async status=>{
  const s=setup();await s.controller.load();s.controller.draft('test_id0001');s.setReference.mockRejectedValueOnce(new ApiFailure(status,'NOT_FOUND','private'));await s.controller.save();
  expect(s.controller.snapshot()).toMatchObject({phase:'DENIED',reference:null,draft:'',comparison:null});expect(s.signal()?.aborted).toBe(true);s.controller.dispose();
});
test('VM08 route/session disposal ignores a late configuration read',async()=>{
  const s=setup();let resolve!:(r:VideoReference)=>void;s.referenceRead.mockReturnValue(new Promise<VideoReference>(r=>{resolve=r;}));
  const read=s.controller.load();s.controller.dispose();resolve(configured);await read;
  expect(s.controller.snapshot()).toMatchObject({phase:'DISPOSED',reference:null,draft:''});expect(s.signal()?.aborted).toBe(true);
});
test('VM09 passive preview denial clears configuration and a late read cannot revive it',async()=>{
  const s=setup();await s.controller.load();s.controller.draft('test_id0001');
  let resolve!:(r:VideoReference)=>void;s.referenceRead.mockReturnValueOnce(new Promise<VideoReference>(r=>{resolve=r;}));
  const read=s.controller.load();s.controller.deny();resolve(configured);await read;
  expect(s.controller.snapshot()).toMatchObject({phase:'DENIED',reference:null,draft:''});expect(s.signal()?.aborted).toBe(true);
  await s.controller.load();expect(s.referenceRead).toHaveBeenCalledTimes(2);s.controller.dispose();
});

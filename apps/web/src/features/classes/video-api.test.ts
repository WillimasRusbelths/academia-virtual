import { expect,test,vi } from 'vitest';
import { createClassVideoApi,createStudentClassesApi } from './api';
import type { ApiClient } from '../../shared/api-client';
const classId='11111111-1111-4111-8111-111111111111',commandId='22222222-2222-4222-8222-222222222222';
const reference={classId,provider:'YOUTUBE_DEMO',videoId:null,revision:'0',updatedAt:null};
const configured={status:'CONFIGURED',provider:'YOUTUBE_DEMO',videoId:'test_id0001',revision:'1',checkedAt:'2026-11-19T12:00:00.000001Z',externalAccessLimited:true};
test('VA01 configured playback accepts only its closed projection for student and manager',async()=>{
  const request=vi.fn().mockResolvedValue(configured),client={request};
  expect(await createStudentClassesApi(client).video(classId)).toEqual(configured);expect(await createClassVideoApi(client).video(classId)).toEqual(configured);
  expect(request.mock.calls.every(c=>c[1].method===undefined&&c[1].body===undefined)).toBe(true);
});
test.each([{...reference,videoId:'test_id0001'},{...reference,updatedAt:'2026-11-19T12:00:00.000001Z'},{...reference,revision:'01'},
  {...reference,url:'https://example.invalid'},{...reference,classId:commandId},{...reference,provider:'OTHER'}])('VA02 rejects malformed reference %j',async value=>{
  const api=createClassVideoApi({request:vi.fn().mockResolvedValue(value)} as ApiClient);await expect(api.reference(classId)).rejects.toBeDefined();
});
test('VA03 absent-reference NO_CHANGE receipt supports null applied revision',async()=>{
  const response={resource:reference,command:{id:commandId,replayed:false,result:'NO_CHANGE',appliedRevision:null,appliedEventSeq:null}};
  const request=vi.fn().mockResolvedValue(response),api=createClassVideoApi({request});
  expect(await api.setReference(classId,{commandId,expectedRevision:'0',videoId:null})).toEqual(response);
  expect(request.mock.calls[0]).toEqual(['/classes/sessions/'+classId+'/video-reference',{method:'PUT',body:{commandId,expectedRevision:'0',videoId:null},signal:undefined}]);
});
test('VA04 video command lookup accepts current reference but not metadata or wrong command',async()=>{
  const command={id:commandId,replayed:true,result:'NO_CHANGE',appliedRevision:null,appliedEventSeq:null};
  const request=vi.fn().mockResolvedValue({result:'APPLIED',response:{resource:reference,command}}),api=createClassVideoApi({request});
  expect((await api.command(classId,commandId)).result).toBe('APPLIED');
  request.mockResolvedValue({result:'APPLIED',response:{resource:reference,command:{...command,id:classId}}});await expect(api.command(classId,commandId)).rejects.toBeDefined();
});

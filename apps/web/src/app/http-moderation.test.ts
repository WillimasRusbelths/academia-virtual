import {expect,test,vi} from 'vitest';
import {createApiClient} from './http';
import {createModerationApi} from '../features/classes/chat-api';
import {chatMessage,chatClassId,chatCommandId,chatAuthorId} from '../features/classes/chat.test-data';

test.each(['hide','mute','unmute'] as const)('moderation %s crosses the real web transport contract once with CSRF',async action=>{
  const {text:_,...message}=chatMessage();void _;
  const resource=action==='hide'?{...message,hidden:true,viewVersion:'2'}:{studentId:chatAuthorId,muted:action==='mute',revision:'1',viewVersion:'2'};
  const receipt={resource,command:{id:chatCommandId,replayed:false,result:'APPLIED',appliedRevision:action==='hide'?null:'1',appliedEventSeq:'2'}};
  const transport=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({data:receipt}),{status:200}));
  const api=createModerationApi(createApiClient(vi.fn(),transport),'MANAGER');
  const response=action==='hide'?await api.hide(chatClassId,chatMessage().id,{commandId:chatCommandId}):await api[action](chatClassId,chatAuthorId,{commandId:chatCommandId,expectedRevision:'0'});
  expect(response.resource).toEqual(resource);expect(transport).toHaveBeenCalledTimes(1);
  expect(transport.mock.calls[0][0]).toBe(`/api/v1/classes/sessions/${chatClassId}/${action==='hide'?`messages/${chatMessage().id}/hide`:`students/${chatAuthorId}/${action}`}`);
  const request=transport.mock.calls[0][1];expect(request?.method).toBe('POST');expect(new Headers(request?.headers).get('X-CSRF-Protection')).toBe('1');
});

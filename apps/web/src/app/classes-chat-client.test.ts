import {expect,test,vi} from 'vitest';
import {createApiClient,classChatApi} from './http';
import {chatClassId,chatCommandId,chatSnapshot,chatMessage} from '../features/classes/chat.test-data';

test('chat transport keeps JSON, CSRF, no-store, same-origin and closed request fields',async()=>{
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify({data:chatSnapshot()}))).mockResolvedValueOnce(new Response(JSON.stringify({data:{resource:chatMessage(),command:{id:chatCommandId,replayed:false,result:'APPLIED',appliedRevision:null,appliedEventSeq:'1'}}}),{status:201}));
  const client=createApiClient(vi.fn(),fetcher),api=classChatApi(client,'STUDENT');await api.history(chatClassId);await api.send(chatClassId,chatCommandId,'Pregunta');
  expect(fetcher.mock.calls[0][0]).toContain('/messages?limit=50');expect(fetcher.mock.calls[1][1]).toMatchObject({method:'POST',credentials:'same-origin',cache:'no-store',headers:{'X-CSRF-Protection':'1'}});
  expect(JSON.parse(fetcher.mock.calls[1][1]!.body as string)).toEqual({commandId:chatCommandId,text:'Pregunta'});
  const n=fetcher.mock.calls.length;await expect(client.request('/classes/sessions/'+chatClassId+'/messages',{query:{authorId:chatCommandId}})).rejects.toBeDefined();expect(fetcher).toHaveBeenCalledTimes(n);
});
test.each([['CHAT_MUTED','messages','POST'],['CHAT_SYNC_REQUIRED','changes','GET']] as const)('%s is accepted only on its chat route without trusting server text',async(code,suffix,method)=>{
  const fetcher=vi.fn<typeof fetch>().mockImplementation(async()=>new Response(JSON.stringify({error:{code,message:'unsafe private text'}}),{status:409}));
  const client=createApiClient(vi.fn(),fetcher);await expect(client.request('/classes/sessions/'+chatClassId+'/'+suffix,{method})).rejects.toMatchObject({code,status:409});
  await expect(client.request('/classes/sessions/'+chatClassId,{method:'GET'})).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
});
test.each(['/materials/sessions/'])('chat fields never enable routes in %s',async prefix=>{
  const fetcher=vi.fn<typeof fetch>();await expect(createApiClient(vi.fn(),fetcher).request(prefix+chatClassId+'/messages')).rejects.toBeDefined();expect(fetcher).not.toHaveBeenCalled();
});
test('chat conflict codes remain unavailable on enrollment routes',async()=>{
  const fetcher=vi.fn<typeof fetch>().mockImplementation(async()=>new Response(JSON.stringify({error:{code:'CHAT_MUTED',message:'unsafe'}}),{status:409}));
  await expect(createApiClient(vi.fn(),fetcher).request('/enrollment/orders')).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});
});

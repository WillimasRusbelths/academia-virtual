import {afterEach,expect,test,vi} from 'vitest';
import {createClassSocketLifecycle,CLASS_SOCKET_LIMITS,CLASS_REVALIDATION_BATCH} from './socket-lifecycle.js';
import type {SessionActor} from '../../authorization/public/session.js';
const actor:SessionActor={userId:'actor',sessionId:'session',authVersion:1n,role:'STUDENT'};
const active:Array<ReturnType<typeof createClassSocketLifecycle>>=[];
afterEach(async()=>{for(const x of active.splice(0))await x.close();vi.useRealTimers();});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup(limits=CLASS_SOCKET_LIMITS){
  const authorize=vi.fn<(a:SessionActor,id:string)=>Promise<bigint>>().mockResolvedValue(1000000n);
  const authorizeMany=vi.fn<(id:string,actors:readonly SessionActor[])=>Promise<readonly boolean[]>>()
    .mockImplementation(async(_id,actors)=>actors.map(()=>true));
  const consume=vi.fn(()=>true),authenticate=vi.fn().mockResolvedValue(actor);
  const x=createClassSocketLifecycle({authorize,authorizeMany,consume,authenticate},limits);active.push(x);return {x,authorize,authorizeMany,consume};
}
test('four actor slots include sibling sessions; release is idempotent and frees exactly one slot',async()=>{
  const {x}=setup(),leases=[];
  for(let i=0;i<4;i++)leases.push(await x.admission.open({...actor,sessionId:String(i)},'class','ticket'));
  await expect(x.admission.open({...actor,sessionId:'sibling'},'class','ticket')).rejects.toMatchObject({code:'RATE_LIMITED'});
  leases[0].release();leases[0].release();await x.admission.open(actor,'class','ticket');
  await expect(x.admission.open(actor,'class','ticket')).rejects.toMatchObject({code:'RATE_LIMITED'});
});
test('3000 Upgrade reservations is a hard process limit, released only once per transport',()=>{
  const {x}=setup(),release=[];for(let i=0;i<3000;i++)release.push(x.admission.reserveUpgrade!());
  expect(()=>x.admission.reserveUpgrade!()).toThrow(expect.objectContaining({code:'RATE_LIMITED'}));
  release[0]();release[0]();x.admission.reserveUpgrade!();
  expect(()=>x.admission.reserveUpgrade!()).toThrow(expect.objectContaining({code:'RATE_LIMITED'}));for(const f of release)f();
});
test('pending authorizations already reserve actor and process slots; errors free them',async()=>{
  const {x,authorize}=setup({socketLimit:1,actorSocketLimit:1,sweepMs:5000});
  let reject!:(e:unknown)=>void;authorize.mockImplementationOnce(()=>new Promise((_,r)=>{reject=r;}));
  const pending=x.admission.open(actor,'class','ticket');const rejected=expect(pending).rejects.toMatchObject({code:'NOT_FOUND'});
  await expect(x.admission.open({...actor,userId:'other'},'class','ticket')).rejects.toMatchObject({code:'RATE_LIMITED'});
  reject({code:'NOT_FOUND'});await rejected;await expect(x.admission.open(actor,'class','ticket')).resolves.toBeDefined();
});
test('a failed ticket consumes no lasting slot',async()=>{
  const {x,consume}=setup({socketLimit:1,actorSocketLimit:1,sweepMs:5000});consume.mockReturnValueOnce(false);
  await expect(x.admission.open(actor,'class','ticket')).rejects.toMatchObject({code:'NOT_FOUND'});
  await expect(x.admission.open(actor,'class','fresh')).resolves.toBeDefined();
});
test('sweep revalidates current authority and closes on denial/DB failure without notifications',async()=>{
  vi.useFakeTimers({toFake:['setInterval','clearInterval']});const {x,authorize,authorizeMany}=setup();const lease=await x.admission.open(actor,'class','ticket'),close=vi.fn();
  // Lote y respaldo individual fallan: el socket se cierra.
  lease.bindClose!(close);x.start();authorizeMany.mockRejectedValueOnce({code:'TEMPORARILY_UNAVAILABLE'});authorize.mockRejectedValueOnce({code:'TEMPORARILY_UNAVAILABLE'});
  await vi.advanceTimersByTimeAsync(5000);await tick();await tick();expect(close).toHaveBeenCalledTimes(1);
  await expect(lease.revalidate()).rejects.toMatchObject({code:'AUTH_REQUIRED'});
  await vi.advanceTimersByTimeAsync(5000);await tick();expect(close).toHaveBeenCalledTimes(1);
});
test('one class notice revalidates all its sockets in one batch; denial closes only that socket',async()=>{
  const {x,authorizeMany}=setup(),closes=[vi.fn(),vi.fn(),vi.fn()];
  const leases=await Promise.all([0,1,2].map(i=>x.admission.open({...actor,userId:'u'+i,sessionId:'s'+i},'class','ticket')));
  leases.forEach((lease,i)=>lease.bindClose!(closes[i]));
  authorizeMany.mockImplementationOnce(async(_id,actors)=>actors.map(a=>a.userId!=='u1'));
  const results=await Promise.allSettled(leases.map(lease=>lease.revalidate()));
  expect(authorizeMany).toHaveBeenCalledTimes(1);expect(authorizeMany.mock.calls[0][0]).toBe('class');
  expect(authorizeMany.mock.calls[0][1].map(a=>a.userId)).toEqual(['u0','u1','u2']);
  expect(results.map(r=>r.status)).toEqual(['fulfilled','rejected','fulfilled']);
  expect(closes.map(c=>c.mock.calls.length)).toEqual([0,1,0]);
});
test('different classes never share a batch; a DB failure only affects sockets of its batch',async()=>{
  const {x,authorize,authorizeMany}=setup(),a=vi.fn(),b=vi.fn();
  const first=await x.admission.open({...actor,userId:'a'},'one','ticket'),second=await x.admission.open({...actor,userId:'b'},'two','ticket');
  first.bindClose!(a);second.bindClose!(b);
  authorizeMany.mockImplementation(async(id,actors)=>{if(id==='one')throw {code:'TEMPORARILY_UNAVAILABLE'};return actors.map(()=>true);});
  authorize.mockImplementation(async(_a,id)=>{if(id==='one')throw {code:'TEMPORARILY_UNAVAILABLE'};return 1n;});
  const results=await Promise.allSettled([first.revalidate(),second.revalidate()]);
  expect(authorizeMany.mock.calls.map(c=>c[0]).sort()).toEqual(['one','two']);
  expect(results.map(r=>r.status)).toEqual(['rejected','fulfilled']);expect(a).toHaveBeenCalledTimes(1);expect(b).not.toHaveBeenCalled();
});
test('large classes are split into bounded batches',async()=>{
  const {x,authorizeMany}=setup(),count=CLASS_REVALIDATION_BATCH+6;
  const leases=await Promise.all(Array.from({length:count},(_,i)=>x.admission.open({...actor,userId:'u'+i},'class','ticket')));
  await Promise.all(leases.map(lease=>lease.revalidate()));
  expect(authorizeMany.mock.calls.map(c=>c[1].length)).toEqual([CLASS_REVALIDATION_BATCH,6]);
});
test('a result list of the wrong size falls back to the individual check, which still fails closed',async()=>{
  const {x,authorize,authorizeMany}=setup(),lease=await x.admission.open(actor,'class','ticket'),close=vi.fn();lease.bindClose!(close);
  authorizeMany.mockResolvedValueOnce([]);await expect(lease.revalidate()).resolves.toBeUndefined();expect(close).not.toHaveBeenCalled();
  authorizeMany.mockResolvedValueOnce([]);authorize.mockRejectedValueOnce({code:'TEMPORARILY_UNAVAILABLE'});
  await expect(lease.revalidate()).rejects.toMatchObject({code:'TEMPORARILY_UNAVAILABLE'});expect(close).toHaveBeenCalledTimes(1);
});
test('a failed class batch never closes the whole class: each socket falls back and only the denied one closes',async()=>{
  const {x,authorize,authorizeMany}=setup(),closes=[vi.fn(),vi.fn(),vi.fn()];
  const leases=await Promise.all([0,1,2].map(i=>x.admission.open({...actor,userId:'u'+i,sessionId:'s'+i},'class','ticket')));
  leases.forEach((lease,i)=>lease.bindClose!(closes[i]));authorize.mockClear();
  authorizeMany.mockRejectedValueOnce({code:'TEMPORARILY_UNAVAILABLE'});
  authorize.mockImplementation(async a=>{if(a.userId==='u1')throw {code:'NOT_FOUND'};return 1n;});
  const results=await Promise.allSettled(leases.map(lease=>lease.revalidate()));
  expect(authorizeMany).toHaveBeenCalledTimes(1);expect(authorize.mock.calls.map(c=>c[0].userId).sort()).toEqual(['u0','u1','u2']);
  expect(results.map(r=>r.status)).toEqual(['fulfilled','rejected','fulfilled']);
  expect(results[1]).toMatchObject({reason:{code:'NOT_FOUND'}});expect(closes.map(c=>c.mock.calls.length)).toEqual([0,1,0]);
});
test('a batch that fails during shutdown denies without individual checks',async()=>{
  const {x,authorize,authorizeMany}=setup(),lease=await x.admission.open(actor,'class','ticket');authorize.mockClear();
  let fail!:(e:unknown)=>void;authorizeMany.mockImplementationOnce(()=>new Promise((_,r)=>{fail=r;}));
  const checking=lease.revalidate(),denied=expect(checking).rejects.toMatchObject({code:'AUTH_REQUIRED'});await tick();
  const stopping=x.close();fail({code:'TEMPORARILY_UNAVAILABLE'});await denied;await stopping;expect(authorize).not.toHaveBeenCalled();
});
test('concurrent notice and sweep share one in-flight authorization per lease',async()=>{
  vi.useFakeTimers({toFake:['setInterval','clearInterval']});const {x,authorizeMany}=setup(),lease=await x.admission.open(actor,'class','ticket');
  let done!:(r:readonly boolean[])=>void;authorizeMany.mockImplementationOnce(()=>new Promise(r=>{done=r;}));
  const one=lease.revalidate(),two=lease.revalidate();await tick();x.start();
  await vi.advanceTimersByTimeAsync(5000);await tick();expect(authorizeMany).toHaveBeenCalledTimes(1);
  done([true]);await Promise.all([one,two]);
});
test('shutdown refuses admission, closes leases, and awaits an unfinished authority check',async()=>{
  const {x,authorizeMany}=setup(),lease=await x.admission.open(actor,'class','ticket'),close=vi.fn();lease.bindClose!(close);
  let done!:(r:readonly boolean[])=>void;authorizeMany.mockImplementationOnce(()=>new Promise(r=>{done=r;}));
  const checking=lease.revalidate(),denied=expect(checking).rejects.toMatchObject({code:'AUTH_REQUIRED'});await tick();
  expect(authorizeMany).toHaveBeenCalledTimes(1);
  let closed=false;const stopping=x.close().then(()=>{closed=true;});await Promise.resolve();expect(closed).toBe(false);expect(close).toHaveBeenCalledTimes(1);
  await expect(x.admission.open(actor,'class','ticket')).rejects.toMatchObject({code:'AUTH_REQUIRED'});
  done([true]);await denied;await stopping;expect(closed).toBe(true);
});
test('checks still queued at shutdown are denied without querying',async()=>{
  const {x,authorizeMany}=setup(),lease=await x.admission.open(actor,'class','ticket');
  const checking=lease.revalidate();await x.close();
  await expect(checking).rejects.toMatchObject({code:'AUTH_REQUIRED'});expect(authorizeMany).not.toHaveBeenCalled();
});

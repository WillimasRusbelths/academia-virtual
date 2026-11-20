import {afterEach,expect,test,vi} from 'vitest';
import {createClassSocketLifecycle,CLASS_SOCKET_LIMITS} from './socket-lifecycle.js';
import type {SessionActor} from '../../authorization/public/session.js';
const actor:SessionActor={userId:'actor',sessionId:'session',authVersion:1n,role:'STUDENT'};
const active:Array<ReturnType<typeof createClassSocketLifecycle>>=[];
afterEach(async()=>{for(const x of active.splice(0))await x.close();vi.useRealTimers();});
function setup(limits=CLASS_SOCKET_LIMITS){
  const authorize=vi.fn<(a:SessionActor,id:string)=>Promise<bigint>>().mockResolvedValue(1000000n);
  const consume=vi.fn(()=>true),authenticate=vi.fn().mockResolvedValue(actor);
  const x=createClassSocketLifecycle({authorize,consume,authenticate},limits);active.push(x);return {x,authorize,consume};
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
  vi.useFakeTimers();const {x,authorize}=setup();const lease=await x.admission.open(actor,'class','ticket'),close=vi.fn();
  lease.bindClose!(close);x.start();authorize.mockRejectedValueOnce({code:'TEMPORARILY_UNAVAILABLE'});
  await vi.advanceTimersByTimeAsync(5000);expect(close).toHaveBeenCalledTimes(1);
  await expect(lease.revalidate()).rejects.toMatchObject({code:'AUTH_REQUIRED'});
  await vi.advanceTimersByTimeAsync(5000);expect(close).toHaveBeenCalledTimes(1);
});
test('concurrent notice and sweep share one in-flight authorization per lease',async()=>{
  vi.useFakeTimers();const {x,authorize}=setup(),lease=await x.admission.open(actor,'class','ticket');
  let done!:(n:bigint)=>void;authorize.mockImplementationOnce(()=>new Promise(r=>{done=r;}));
  const one=lease.revalidate(),two=lease.revalidate();await Promise.resolve();x.start();
  await vi.advanceTimersByTimeAsync(5000);expect(authorize).toHaveBeenCalledTimes(2);
  done(1000001n);await Promise.all([one,two]);
});
test('shutdown refuses admission, closes leases, and awaits an unfinished authority check',async()=>{
  const {x,authorize}=setup(),lease=await x.admission.open(actor,'class','ticket'),close=vi.fn();lease.bindClose!(close);
  let done!:(n:bigint)=>void;authorize.mockImplementationOnce(()=>new Promise(r=>{done=r;}));
  const checking=lease.revalidate(),denied=expect(checking).rejects.toMatchObject({code:'AUTH_REQUIRED'});await Promise.resolve();
  let closed=false;const stopping=x.close().then(()=>{closed=true;});await Promise.resolve();expect(closed).toBe(false);expect(close).toHaveBeenCalledTimes(1);
  await expect(x.admission.open(actor,'class','ticket')).rejects.toMatchObject({code:'AUTH_REQUIRED'});
  done(1000001n);await denied;await stopping;expect(closed).toBe(true);
});

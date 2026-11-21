import {expect,test,vi} from 'vitest';
import {SessionLookup} from './session-lookup.js';
import {AuthorizationFailure,CLASSES_MANAGEMENT_POLICY,CLASSES_PARTICIPATION_POLICY} from '../public/session.js';
import type {SessionActor,SessionRepository} from '../public/session.js';
const actor:SessionActor={userId:'10000000-0000-4000-8000-000000000001',sessionId:'20000000-0000-4000-8000-000000000001',role:'STUDENT',authVersion:0n};
function setup(current:SessionActor|null=actor){const repository:SessionRepository={lookup:vi.fn(async()=>current),accept:vi.fn(async()=>true),revoke:vi.fn(async()=>{})};return {repository,lookup:new SessionLookup(repository)};}

test('verified role denial retains only private actor attribution, without accepting or serializing the session',async()=>{
  const s=setup();let failure:unknown;try{await s.lookup.authorize('synthetic-secret',CLASSES_MANAGEMENT_POLICY);}catch(e){failure=e;}
  expect(failure).toBeInstanceOf(AuthorizationFailure);expect(failure).toMatchObject({code:'FORBIDDEN',deniedActorId:actor.userId});
  expect(JSON.stringify(failure)).not.toContain(actor.userId);expect(JSON.stringify(failure)).not.toContain(actor.sessionId);expect(JSON.stringify(failure)).not.toContain('synthetic-secret');
  expect(s.repository.accept).not.toHaveBeenCalled();
});
test('missing identity and arbitrary error metadata cannot manufacture a verified denial actor',async()=>{
  const s=setup(null);await expect(s.lookup.authorize('invalid-synthetic-secret',CLASSES_MANAGEMENT_POLICY)).rejects.toMatchObject({code:'AUTH_REQUIRED',deniedActorId:undefined});
  expect(new AuthorizationFailure('AUTH_REQUIRED',actor.userId).deniedActorId).toBeUndefined();expect(new AuthorizationFailure('FORBIDDEN','untrusted-input').deniedActorId).toBeUndefined();expect(s.repository.accept).not.toHaveBeenCalled();
});
test('permitted access returns the same actor and still does not renew activity on authorization alone',async()=>{
  const s=setup();expect(await s.lookup.authorize('synthetic-secret',CLASSES_PARTICIPATION_POLICY)).toBe(actor);expect(s.repository.accept).not.toHaveBeenCalled();
});

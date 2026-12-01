import { AuthorizationFailure } from '../../authorization/public/session.js';
import type { SessionActor } from '../../authorization/public/session.js';
import { isAccountId } from '../../users/public/account.js';
import { ClassError } from '../public/errors.js';
import { videoInput } from '../domain/video-reference.js';
import type { ClassesVideoManagementStore } from './ports.js';

export const CLASSES_VIDEO = Symbol('ClassesVideo');
export function createClassesVideo(store: ClassesVideoManagementStore) {
  function target(actor:SessionActor,id:string) {
    if(actor.role!=='TEACHER'&&actor.role!=='ADMIN')throw new AuthorizationFailure('FORBIDDEN');
    if(!isAccountId(id))throw new ClassError('NOT_FOUND');return id.toLowerCase();
  }
  return {
    reference:(actor:SessionActor,id:string)=>store.reference(actor,target(actor,id)),
    setReference:(actor:SessionActor,id:string,input:unknown)=>store.setReference(actor,target(actor,id),videoInput(input)),
  };
}
export type ClassesVideoManagement=ReturnType<typeof createClassesVideo>;

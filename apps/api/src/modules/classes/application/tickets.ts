import type { SessionActor } from '../../authorization/public/session.js';
import { isAccountId } from '../../users/public/account.js';
import { ClassError } from '../public/errors.js';
import type { ClassesCoordinator, ClassesPermission } from './ports.js';
import type { ClassSocketTicket } from '../public/classes.js';

export const CLASSES_TICKETS = Symbol('ClassesTickets');
export function createClassesTickets(coordinator: ClassesCoordinator,
  store: { issue(actor: SessionActor, classId: string, at: bigint): ClassSocketTicket }) {
  return Object.freeze({
    async issue(actor: SessionActor, classId: string, input: unknown) {
      if (!isAccountId(classId)) throw new ClassError('NOT_FOUND');
      if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length)
        throw new ClassError('VALIDATION_ERROR');
      const id = classId.toLowerCase(), permission: ClassesPermission = actor.role === 'ADMIN' ? 'classes:manage-all'
        : actor.role === 'TEACHER' ? 'classes:manage-own' : 'classes:participate-enrolled';
      const at = await coordinator.run(actor, permission, { kind: 'CLASS', id }, 'READ', async c => {
        const view = await c.queries.session(id), group = await c.queries.group(view.groupId);
        if ('state' in group && group.state === 'CANCELLED' || !['LIVE', 'FINISHED'].includes(view.state))
          throw new ClassError('NOT_FOUND');
        return c.decision.at;
      });
      // Publish only after successful authority revalidation and transaction commit.
      return store.issue(actor, id, at);
    },
  });
}
export type ClassesTicketsApplication = ReturnType<typeof createClassesTickets>;

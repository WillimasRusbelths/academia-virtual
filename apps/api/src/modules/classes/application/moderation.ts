import { AuthorizationFailure } from '../../authorization/public/session.js';
import type { SessionActor } from '../../authorization/public/session.js';
import { isAccountId } from '../../users/public/account.js';
import { ClassError } from '../public/errors.js';
import { classRestrictionRevision } from '../domain/moderation.js';
import type { ClassesCoordinator } from './ports.js';

export const CLASSES_MODERATION = Symbol('ClassesModeration');
export function createClassesModeration(coordinator: ClassesCoordinator) {
  function target(actor: SessionActor, classId: string, resourceId: string) {
    if (!['ADMIN', 'TEACHER'].includes(actor.role)) throw new AuthorizationFailure('FORBIDDEN');
    if (!isAccountId(classId) || !isAccountId(resourceId)) throw new ClassError('NOT_FOUND');
    return { id: classId.toLowerCase(), resourceId: resourceId.toLowerCase(), permission: actor.role === 'ADMIN' ? 'classes:manage-all' as const : 'classes:manage-own' as const };
  }
  function command(input: unknown, restriction: boolean) {
    if (!input || typeof input !== 'object' || Array.isArray(input)
      || Object.keys(input).some(k => !(restriction ? ['commandId', 'expectedRevision'] : ['commandId']).includes(k))) throw new ClassError('VALIDATION_ERROR');
    const value = input as Record<string, unknown>;
    if (!isAccountId(value.commandId)) throw new ClassError('VALIDATION_ERROR', ['commandId']);
    return { commandId: value.commandId.toLowerCase(), ...(restriction ? { expectedRevision: classRestrictionRevision(value.expectedRevision) } : {}) };
  }
  const restriction = (operation: 'mute' | 'unmute') => async (actor: SessionActor, classId: string, studentId: string, input: unknown) => {
    const { id, resourceId, permission } = target(actor, classId, studentId), value = command(input, true);
    return coordinator.run(actor, permission, { kind: 'STUDENT', classId: id, studentId: resourceId }, 'CLASS_WRITE',
      c => c.moderation[operation](id, resourceId, { commandId: value.commandId, expectedRevision: value.expectedRevision! }));
  };
  return Object.freeze({
    async hide(actor: SessionActor, classId: string, messageId: string, input: unknown) {
      const { id, resourceId, permission } = target(actor, classId, messageId), value = command(input, false);
      return coordinator.run(actor, permission, { kind: 'CLASS', id }, 'CLASS_WRITE', c => c.moderation.hide(id, resourceId, value));
    }, mute: restriction('mute'), unmute: restriction('unmute'),
  });
}
export type ClassesModerationApplication = ReturnType<typeof createClassesModeration>;

import type { SessionActor } from '../../authorization/public/session.js';
import { isAccountId } from '../../users/public/account.js';
import { ClassError } from '../public/errors.js';
import { normalizeClassMessageText } from '../domain/message.js';
import type { ClassesCoordinator, ClassesPermission } from './ports.js';

export const CLASSES_CHAT = Symbol('ClassesChat');
function record(input: unknown, allowed: readonly string[]) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || Object.keys(input).some(key => !allowed.includes(key))) throw new ClassError('VALIDATION_ERROR');
  return input as Record<string, unknown>;
}
export function chatSequence(input: unknown, field: 'beforeSeq' | 'after'): string {
  if (typeof input !== 'string' || !/^(0|[1-9]\d{0,18})$/.test(input)
    || BigInt(input) > 9223372036854775807n || field === 'beforeSeq' && input === '0')
    throw new ClassError('VALIDATION_ERROR', [field]);
  return input;
}
function limit(input: unknown): number {
  if (input === undefined) return 50;
  if (typeof input !== 'string' || !/^[1-9]\d{0,2}$/.test(input) || Number(input) > 100)
    throw new ClassError('VALIDATION_ERROR', ['limit']);
  return Number(input);
}
export function createClassesChat(coordinator: ClassesCoordinator) {
  function target(actor: SessionActor, id: string) {
    if (!isAccountId(id)) throw new ClassError('NOT_FOUND');
    const permission: ClassesPermission = actor.role === 'ADMIN' ? 'classes:manage-all'
      : actor.role === 'TEACHER' ? 'classes:manage-own' : 'classes:participate-enrolled';
    return { id: id.toLowerCase(), permission };
  }
  return Object.freeze({
    async send(actor: SessionActor, classId: string, input: unknown) {
      const { id, permission } = target(actor, classId), value = record(input, ['commandId', 'text']);
      if (!isAccountId(value.commandId)) throw new ClassError('VALIDATION_ERROR', ['commandId']);
      const command = Object.freeze({ commandId: value.commandId.toLowerCase(), text: normalizeClassMessageText(value.text) });
      return coordinator.run(actor, permission, { kind: 'CLASS', id }, 'CLASS_WRITE', c => c.chat.send(id, command));
    },
    async history(actor: SessionActor, classId: string, input: unknown) {
      const { id, permission } = target(actor, classId), value = record(input, ['beforeSeq', 'limit']);
      const query = { limit: limit(value.limit), ...(Object.hasOwn(value, 'beforeSeq') ? { beforeSeq: chatSequence(value.beforeSeq, 'beforeSeq') } : {}) };
      return coordinator.run(actor, permission, { kind: 'CLASS', id }, 'READ', c => c.chat.history(id, query));
    },
    async changes(actor: SessionActor, classId: string, input: unknown) {
      const { id, permission } = target(actor, classId), value = record(input, ['after', 'limit']);
      const query = { after: chatSequence(value.after, 'after'), limit: limit(value.limit) };
      return coordinator.run(actor, permission, { kind: 'CLASS', id }, 'READ', c => c.chat.changes(id, query));
    },
  });
}
export type ClassesChatApplication = ReturnType<typeof createClassesChat>;

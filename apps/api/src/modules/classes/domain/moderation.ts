import { ClassError } from '../public/errors.js';
import type { ClassState } from './class-session.js';

export interface ModeratedClassMessage {
  readonly id: string; readonly classId: string; readonly messageSeq: string; readonly acceptedAt: bigint;
  readonly hiddenAt: bigint | null; readonly hiddenBy: string | null; readonly hiddenEventSeq: string | null;
}
export interface ClassRestrictionSnapshot {
  readonly classId: string; readonly studentId: string; readonly muted: boolean; readonly revision: string;
  readonly updatedBy: string; readonly updatedAt: bigint; readonly lastEventSeq: string;
}
export interface ClassModerationContext {
  readonly classId: string; readonly state: ClassState; readonly actorId: string; readonly at: bigint; readonly eventSeq: string;
}
export interface ClassRestrictionContext extends ClassModerationContext {
  readonly studentId: string; readonly targetRole: 'ADMIN' | 'TEACHER' | 'STUDENT';
}
export interface ClassRestrictionCommand { readonly operation: 'MUTE' | 'UNMUTE'; readonly expectedRevision: string }
function decimal(value: string, zero = false): bigint {
  if (typeof value !== 'string' || !(zero ? /^(0|[1-9]\d{0,18})$/ : /^[1-9]\d{0,18}$/).test(value)
    || BigInt(value) > 9223372036854775807n || BigInt(value).toString() !== value) throw new ClassError('VALIDATION_ERROR', ['expectedRevision']);
  return BigInt(value);
}
export function classRestrictionRevision(value: unknown): string {
  if (typeof value !== 'string') throw new ClassError('VALIDATION_ERROR', ['expectedRevision']);
  decimal(value, true); return value;
}
/** Pure transitions over internal facts. The coordinator owns current authority,
 * enrollment and locks; the store owns sequence allocation and atomic persistence. */
export function hideClassMessage<T extends ModeratedClassMessage>(current: T, context: ClassModerationContext): {
  readonly resource: T; readonly result: 'APPLIED' | 'NO_CHANGE';
} {
  if (current.classId !== context.classId) throw new ClassError('NOT_FOUND');
  if (!['LIVE', 'FINISHED'].includes(context.state)) throw new ClassError('CLASS_STATE_CONFLICT');
  const triple = [current.hiddenAt, current.hiddenBy, current.hiddenEventSeq].filter(v => v !== null).length;
  if (triple !== 0 && triple !== 3 || current.acceptedAt > context.at
    || current.hiddenAt !== null && (current.hiddenAt > context.at || current.hiddenAt < current.acceptedAt))
    throw new ClassError('TEMPORARILY_UNAVAILABLE');
  if (current.hiddenAt !== null) return Object.freeze({ resource: current, result: 'NO_CHANGE' });
  if (decimal(context.eventSeq) <= decimal(current.messageSeq)) throw new ClassError('CLASS_STATE_CONFLICT');
  return Object.freeze({ result: 'APPLIED', resource: Object.freeze({ ...current,
    hiddenAt: context.at, hiddenBy: context.actorId, hiddenEventSeq: context.eventSeq }) });
}
export function transitionClassRestriction(current: ClassRestrictionSnapshot | null, command: ClassRestrictionCommand,
  context: ClassRestrictionContext): { readonly resource: ClassRestrictionSnapshot | null; readonly result: 'APPLIED' | 'NO_CHANGE' } {
  if (context.targetRole !== 'STUDENT' || current && (current.classId !== context.classId || current.studentId !== context.studentId))
    throw new ClassError('NOT_FOUND');
  if (context.state !== 'LIVE') throw new ClassError('CLASS_STATE_CONFLICT');
  if (!['MUTE', 'UNMUTE'].includes(command.operation)) throw new ClassError('VALIDATION_ERROR');
  decimal(command.expectedRevision, true);
  if (command.expectedRevision !== (current?.revision ?? '0')) throw new ClassError('CLASS_VERSION_CONFLICT');
  if (current && current.updatedAt > context.at) throw new ClassError('TEMPORARILY_UNAVAILABLE');
  const muted = command.operation === 'MUTE';
  if (muted === (current?.muted ?? false)) return Object.freeze({ resource: current, result: 'NO_CHANGE' });
  const revision = current ? decimal(current.revision) : 0n;
  if (revision === 9223372036854775807n || decimal(context.eventSeq) <= (current ? decimal(current.lastEventSeq) : 0n))
    throw new ClassError('CLASS_STATE_CONFLICT');
  return Object.freeze({ result: 'APPLIED', resource: Object.freeze({ classId: context.classId, studentId: context.studentId,
    muted, revision: (revision + 1n).toString(), updatedBy: context.actorId, updatedAt: context.at, lastEventSeq: context.eventSeq }) });
}

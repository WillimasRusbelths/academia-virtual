import { ClassError } from '../public/errors.js';
import { isAccountId } from '../../users/public/account.js';
import type { ClassVideoInput } from '../public/classes.js';

export function videoInput(value: unknown): ClassVideoInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).some(k => !['commandId', 'expectedRevision', 'videoId'].includes(k))) throw new ClassError('VALIDATION_ERROR');
  const v = value as Record<string, unknown>;
  if (!isAccountId(v.commandId)) throw new ClassError('VALIDATION_ERROR', ['commandId']);
  if (typeof v.expectedRevision !== 'string' || !/^(0|[1-9]\d{0,18})$/.test(v.expectedRevision)
    || BigInt(v.expectedRevision).toString() !== v.expectedRevision || BigInt(v.expectedRevision) > 9223372036854775807n) throw new ClassError('VALIDATION_ERROR', ['expectedRevision']);
  if (v.videoId !== null && (typeof v.videoId !== 'string' || v.videoId.length !== 11 || !/^[A-Za-z0-9_-]{11}$/.test(v.videoId))) throw new ClassError('VALIDATION_ERROR', ['videoId']);
  return Object.freeze({commandId:v.commandId.toLowerCase(), expectedRevision:v.expectedRevision, videoId:v.videoId as string|null});
}

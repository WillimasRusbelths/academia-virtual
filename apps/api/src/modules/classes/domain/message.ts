import { ClassError } from '../public/errors.js';

export function normalizeClassMessageText(input: unknown): string {
  if (typeof input !== 'string') throw new ClassError('VALIDATION_ERROR', ['text']);
  const text = input.trim(), points = Array.from(text);
  if (!points.length || points.length > 1000 || points.some(point => {
    const code = point.codePointAt(0)!;
    return code === 0 || code >= 0xd800 && code <= 0xdfff;
  })) throw new ClassError('VALIDATION_ERROR', ['text']);
  return text;
}

export function prepareClassMessage(text: string, context: {
  readonly id: string; readonly classId: string; readonly authorId: string;
  readonly messageSeq: string; readonly at: bigint;
}) {
  return Object.freeze({ id: context.id, classId: context.classId, authorId: context.authorId,
    messageSeq: context.messageSeq, text: normalizeClassMessageText(text), acceptedAt: context.at,
    hiddenAt: null, hiddenBy: null, hiddenEventSeq: null });
}

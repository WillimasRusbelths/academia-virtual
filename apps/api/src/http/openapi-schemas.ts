import type { SchemaObject } from '@nestjs/swagger';

export const string: SchemaObject = { type: 'string' };
export const uuid: SchemaObject = { type: 'string', format: 'uuid' };
export const revision: SchemaObject = { type: 'string', pattern: '^[1-9][0-9]{0,18}$', example: '1', description: 'Revisión decimal int64; se transmite como texto.' };
export const sequence: SchemaObject = { ...revision, pattern: '^(0|[1-9][0-9]{0,18})$', example: '0' };
export const dateTime: SchemaObject = { type: 'string', format: 'date-time' };
export const boolean: SchemaObject = { type: 'boolean' };
export const integer: SchemaObject = { type: 'integer', minimum: 0 };
export const email: SchemaObject = { type: 'string', format: 'email', example: 'alumno@example.test' };
export const password: SchemaObject = { type: 'string', writeOnly: true, description: 'Contraseña propia que cumple las reglas de la cuenta. No usar credenciales reales en ejemplos.' };
export const enumeration = (...values: string[]): SchemaObject => ({ type: 'string', enum: values });
export const nullable = (schema: SchemaObject): SchemaObject => '$ref' in schema
  ? { oneOf: [schema, { type: 'object', nullable: true, enum: [null] }] }
  : { ...schema, nullable: true };
export const array = (items: SchemaObject): SchemaObject => ({ type: 'array', items });
export const object = (properties: Record<string, SchemaObject>, required = Object.keys(properties)): SchemaObject =>
  ({ type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: false });
export const ref = (name: string): SchemaObject & { $ref: string } => ({ $ref: `#/components/schemas/${name}` });
export const envelope = (data: SchemaObject): SchemaObject => object({ data });
export const page = (items: SchemaObject): SchemaObject => object({ items: array(items), page: { type: 'integer', minimum: 1 },
  pageSize: { type: 'integer', minimum: 1, maximum: 50 }, total: integer });
export const commandInput = (properties: Record<string, SchemaObject> = {}, editing = false, required = Object.keys(properties)): SchemaObject =>
  object({ commandId: uuid, ...(editing ? { expectedRevision: revision } : {}), ...properties },
    ['commandId', ...(editing ? ['expectedRevision'] : []), ...required]);

const description = nullable(string);
const slot = object({ dayOfWeek: { type: 'integer', minimum: 1, maximum: 7 },
  startTime: { type: 'string', pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' }, endTime: { type: 'string', pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' } });
const course = { id: uuid, name: string, description };
const group = { id: uuid, courseId: uuid, name: string, description,
  periodStart: nullable({ type: 'string', format: 'date' }), periodEnd: nullable({ type: 'string', format: 'date' }),
  timeZone: enumeration('America/Lima'), schedule: array(slot), capacity: nullable({ type: 'integer', minimum: 1, maximum: 50 }) };
const material = { id: uuid, groupId: uuid, title: string, description, mediaType: string,
  byteSize: integer, downloadName: string, publishedAt: nullable(dateTime) };
const classSession = { id: uuid, groupId: uuid, title: string, description,
  state: enumeration('PREPARED', 'LIVE', 'FINISHED', 'CANCELLED') };
// Response projections vary with current authority. Optional manager fields never
// imply that a student receives them; the SQL projection and guards remain decisive.
const projection = (properties: Record<string, SchemaObject>, note: string): SchemaObject =>
  ({ type: 'object', properties, description: note, additionalProperties: true });

export const schemas: Record<string, SchemaObject> = {
  Error: object({ error: object({ code: string, message: string, requestId: uuid,
    fields: array(object({ field: string, message: string })), conflictingGroupIds: array(uuid) }, ['code', 'message', 'requestId']) }),
  Health: object({ status: enumeration('ok') }),
  Message: object({ message: string }),
  User: object({ id: uuid, name: string, email, role: enumeration('STUDENT', 'TEACHER', 'ADMIN'),
    status: enumeration('ACTIVE', 'DISABLED'), emailVerified: boolean, mustSetPassword: boolean, createdAt: dateTime }),
  Slot: slot,
  PublicCourse: object({ id: uuid, name: string, description: string, groups: array(object({ id: uuid, name: string,
    periodStart: { type: 'string', format: 'date' }, periodEnd: { type: 'string', format: 'date' }, schedule: array(slot) })) }),
  Course: projection({ ...course, state: enumeration('DRAFT', 'PUBLISHED', 'WITHDRAWN'), revision,
    createdAt: dateTime, updatedAt: dateTime }, 'Catálogo: solo oferta visible. Administración añade estado y revisión.'),
  Group: projection({ ...group, course: ref('Course'), teacher: nullable(object({ id: uuid, name: string, eligible: boolean }, ['name'])),
    state: enumeration('DRAFT', 'PUBLISHED', 'WITHDRAWN', 'CANCELLED'), revision }, 'Vista filtrada por catálogo, docente o administrador. La disponibilidad real se consulta en enrollment/offerings.'),
  Teacher: projection({ id: uuid, name: string }, 'Referencia mínima del docente habilitado.'),
  Command: projection({ id: uuid, replayed: boolean, result: string, appliedRevision: nullable(revision),
    appliedEventSeq: nullable(sequence), outcomeCode: string, resultingRevision: revision, appliedAt: dateTime }, 'Recibo idempotente. Oferta/materiales/clases usan result/appliedRevision; matrícula/precio/seguimiento usan outcomeCode/resultingRevision/appliedAt. No representa necesariamente la revisión actual.'),
  GroupContext: projection({ id: uuid, name: string, courseName: string, state: string }, 'Contexto autorizado de materiales/clases. Estado y acciones adicionales solo para gestores.'),
  InventoryItem: projection({ groupId: uuid, courseId: uuid, courseName: string, groupName: string,
    teacherName: nullable(string), periodStart: nullable(string), periodEnd: nullable(string), timeZone: enumeration('America/Lima'),
    schedule: array(slot), capacity: integer, reserved: integer, occupied: integer, available: integer,
    priceMinor: nullable(string), currency: enumeration('PEN') }, 'Inventario evaluado en el servidor, no una promesa de reserva.'),
  Order: projection({ id: uuid, revision, state: enumeration('RESERVED', 'ENROLLED', 'EXPIRED'), totalMinor: string, currency: enumeration('PEN'),
    confirmedAt: dateTime, expiresAt: dateTime, serverNow: dateTime, items: array(ref('OrderItem')),
    paymentAllowed: boolean, paymentMessage: nullable(string), paymentState: enumeration('NOT_PAID', 'PENDING', 'APPLIED', 'INCIDENT'),
    incidentSummary: nullable(string) }, 'Orden propia; el plazo original es de 86400 segundos. Administración añade referencias autorizadas.'),
  OrderItem: projection({ courseId: uuid, groupId: uuid, courseName: string, groupName: string, priceMinor: string,
    schedule: array(slot), groupStartAt: dateTime, enrollmentValidUntil: dateTime }, 'Snapshot histórico de la selección confirmada.'),
  ReservationRequest: projection({ id: uuid, intentionId: uuid, admittedAt: dateTime, state: enumeration('ADMITTED', 'CONFIRMED', 'REJECTED'), orderId: uuid, decisionCode: string }, 'Resultado de admisión/despacho persistido. orderId solo al confirmar; decisionCode solo al rechazar. Consultar antes de reintentar una respuesta incierta.'),
  Enrollment: projection({ id: uuid, orderId: uuid, courseId: uuid, groupId: uuid, courseName: string, groupName: string,
    state: enumeration('ENROLLED', 'HISTORICAL'), periodStart: string, periodEnd: string, timeZone: enumeration('America/Lima'),
    schedule: array(slot), confirmedAt: dateTime, validUntil: dateTime }, 'Matrícula propia vigente o histórica.'),
  Price: projection({ courseId: uuid, defined: boolean, amountMinor: nullable(string), currency: nullable(enumeration('PEN')), revision: nullable(revision) }, 'Precio en céntimos como texto; revisión y moneda nulas cuando no existe precio.'),
  Incident: projection({ id: uuid, orderId: nullable(uuid), reason: string, openedAt: dateTime, affectedGroupIds: array(uuid), followUps: array(ref('FollowUp')),
    payment: object({ amountUnits: string, amountScale: integer, currency: string, verifiedAt: dateTime }) }, 'Incidencia financiera autorizada; el seguimiento no resuelve ni devuelve dinero.'),
  FollowUp: projection({ id: uuid, incidentId: uuid, adminUserId: uuid, commandId: uuid, content: string, recordedAt: dateTime }, 'Nota administrativa persistida, sin resolución económica.'),
  Material: projection({ ...material, state: enumeration('PREPARED', 'PUBLISHED', 'WITHDRAWN'), revision,
    createdAt: dateTime, updatedAt: dateTime, withdrawnAt: nullable(dateTime) }, 'Alumno recibe solo el material publicado. Gestor añade estado, revisión y trazabilidad; los bytes se descargan por separado.'),
  Upload: projection({ uploadId: uuid, state: enumeration('PENDING', 'COMPLETED'), materialId: nullable(uuid),
    command: object({ replayed: boolean }) }, 'Intención de subida propia. El archivo no se publica al completar la subida.'),
  ClassSession: projection({ ...classSession, revision, viewVersion: revision, createdAt: dateTime, updatedAt: dateTime,
    startedAt: nullable(dateTime), finishedAt: nullable(dateTime), cancelledAt: nullable(dateTime) }, 'Clase accesible por matrícula vigente o autoridad actual del gestor. No implica emisión externa activa.'),
  ClassVideo: projection({ status: enumeration('NOT_CONFIGURED', 'CLASS_NOT_LIVE', 'CONFIGURED'), provider: enumeration('YOUTUBE_DEMO'),
    videoId: string, revision, checkedAt: dateTime, externalAccessLimited: { type: 'boolean', enum: [true] } }, 'Acceso propio a la referencia. No garantiza señal ni protección del contenido externo de YouTube.'),
  VideoReference: projection({ classId: uuid, provider: enumeration('YOUTUBE_DEMO'), videoId: nullable(string), revision: sequence, updatedAt: nullable(dateTime) }, 'Referencia versionada; revisión 0 para configuración ausente.'),
  ChatMessage: projection({ id: uuid, messageSeq: revision, text: string, hidden: boolean, acceptedAt: dateTime, viewVersion: revision,
    author: projection({ id: uuid, name: string, role: string }, 'Proyección mínima del autor.') }, 'Un mensaje ocultado no vuelve a entregar el texto.'),
  ChatHistory: projection({ items: array(ref('ChatMessage')), highWatermark: sequence, nextBeforeSeq: nullable(sequence), hasOlder: boolean,
    session: ref('ClassSession'), ownRestriction: nullable(ref('Moderation')), restrictions: array(ref('Moderation')) }, 'Snapshot de historial autorizado con paginación por secuencia.'),
  ChatChanges: projection({ items: array(projection({ eventSeq: revision, type: string, occurredAt: dateTime,
    session: ref('ClassSession'), message: ref('ChatMessage'), restriction: ref('Moderation'), revision }, 'La variante depende de type.')),
    nextCursor: sequence, highWatermark: sequence, hasMore: boolean }, 'Delta desde after. No es paginación por número de página.'),
  SocketTicket: projection({ ticket: { ...string, writeOnly: false }, expiresAt: dateTime }, 'Ticket efímero para Socket.IO WebSocket; no incluirlo en URL ni compartirlo.'),
  Moderation: projection({ studentId: uuid, revision: sequence, muted: boolean }, 'Restricción por alumno y clase; revisión inicial 0.'),
};

import type { SchemaObject, ParameterObject } from '@nestjs/swagger';
import { array, boolean, commandInput, email, enumeration, nullable, object, page, password, ref, revision, sequence, string, uuid } from './openapi-schemas.js';

export interface EndpointDocumentation {
  summary: string;
  tag: string;
  response: SchemaObject;
  body?: SchemaObject;
  query?: ParameterObject[];
  statuses?: number[];
  description?: string;
  binary?: 'upload' | 'download' | 'head';
}
const parameter = (name: string, schema: SchemaObject, required = false, description?: string): ParameterObject =>
  ({ name, in: 'query', required, schema, description });
const pagination = [parameter('page', { type: 'integer', minimum: 1, default: 1 }),
  parameter('pageSize', { type: 'integer', minimum: 1, maximum: 50, default: 20 })];
const search = parameter('q', string);
const revisionCommand = commandInput({}, true);
const fields = { title: { type: 'string' as const, minLength: 1, maxLength: 200 }, description: nullable({ type: 'string' as const, maxLength: 2000 }) };
const commandResponse = (resource: string) => object({ resource: ref(resource), command: ref('Command') });
const resultPage = (resource: string) => page(ref(resource));
const catalogue: Record<string, EndpointDocumentation> = {};
function add(method: string, path: string, summary: string, tag: string, response: SchemaObject,
  options: Partial<EndpointDocumentation> = {}) {
  catalogue[`${method.toLowerCase()} ${path}`] = { summary, tag, response, ...options };
}
const identity = 'Identidad y sesiones', users = 'Administración de usuarios';
add('GET', '/health/live', 'Comprobar proceso HTTP', 'Salud', ref('Health'));
add('GET', '/health/ready', 'Comprobar disponibilidad de PostgreSQL', 'Salud', ref('Health'));
add('POST', '/api/v1/auth/login', 'Iniciar sesión', identity, ref('User'), {
  body: object({ email, password }), description: 'Crea una cookie HttpOnly. Las credenciales incorrectas no revelan si existe la cuenta.' });
add('POST', '/api/v1/auth/logout', 'Cerrar sesión actual', identity, object({}), { body: object({}) });
add('POST', '/api/v1/auth/register', 'Registrar alumno y solicitar verificación', identity, ref('Message'), { body: object({ name: string, email, password }) });
add('POST', '/api/v1/auth/verification/request', 'Solicitar nuevo correo de verificación', identity, ref('Message'), { body: object({ email }) });
add('POST', '/api/v1/auth/verification/confirm', 'Confirmar correo con enlace de un solo uso', identity, object({}), { body: object({ token: { ...string, writeOnly: true } }) });
add('POST', '/api/v1/auth/password/forgot', 'Solicitar recuperación de contraseña', identity, ref('Message'), { body: object({ email }) });
add('POST', '/api/v1/auth/password/reset', 'Restablecer contraseña y revocar sesiones', identity, object({}), { body: object({ token: { ...string, writeOnly: true }, newPassword: password }) });
add('POST', '/api/v1/auth/password/initial', 'Establecer contraseña propia inicial', identity, object({}), {
  body: object({ email, provisionalPassword: password, newPassword: password }) });
add('GET', '/api/v1/me', 'Consultar perfil de la sesión actual', identity, ref('User'));
add('GET', '/api/v1/admin/users', 'Buscar cuentas', users, resultPage('User'), { query: [...pagination, search,
  parameter('role', enumeration('STUDENT', 'TEACHER', 'ADMIN')), parameter('status', enumeration('ACTIVE', 'DISABLED'))] });
add('GET', '/api/v1/admin/users/{id}', 'Consultar cuenta', users, ref('User'));
add('POST', '/api/v1/admin/users', 'Crear cuenta con contraseña provisional', users, ref('User'), {
  body: object({ name: string, email, role: enumeration('STUDENT', 'TEACHER', 'ADMIN'), provisionalPassword: password }) });
add('PATCH', '/api/v1/admin/users/{id}/name', 'Corregir nombre de cuenta', users, ref('User'), { body: object({ name: string }) });
add('PUT', '/api/v1/admin/users/{id}/role', 'Cambiar rol y revocar accesos anteriores', users, ref('User'), { body: object({ role: enumeration('STUDENT', 'TEACHER', 'ADMIN') }) });
add('PUT', '/api/v1/admin/users/{id}/status', 'Activar o desactivar cuenta', users, ref('User'), { body: object({ status: enumeration('ACTIVE', 'DISABLED') }) });

const adminAcademic = '/api/v1/admin/academic', academic = 'Oferta académica · administración';
const courseFields = { name: string, description: nullable(string) };
const groupFields: Record<string, SchemaObject> = { ...courseFields, periodStart: { type: 'string', format: 'date' }, periodEnd: { type: 'string', format: 'date' },
  timeZone: enumeration('America/Lima'), capacity: { type: 'integer', minimum: 1, maximum: 50 }, teacherUserId: nullable(uuid) };
for (const [path, entity] of [['courses', 'Course'], ['groups', 'Group']] as const) {
  add('GET', `${adminAcademic}/${path}/{id}`, `Consultar ${path === 'courses' ? 'curso' : 'grupo'} administrativo`, academic, ref(entity));
  add('PATCH', `${adminAcademic}/${path}/{id}`, `Editar ${path === 'courses' ? 'curso' : 'grupo'}`, academic, commandResponse(entity), {
    body: commandInput(path === 'courses' ? courseFields : groupFields, true, []), description: 'Enviar al menos un atributo modificable. No aceptar state/revision del cliente.' });
  for (const action of ['publish', 'withdraw']) add('POST', `${adminAcademic}/${path}/{id}/${action}`,
    `${action === 'publish' ? 'Publicar' : 'Retirar'} ${path === 'courses' ? 'curso' : 'grupo'}`, academic, commandResponse(entity), { body: revisionCommand });
}
add('GET', `${adminAcademic}/courses`, 'Buscar cursos administrativos', academic, resultPage('Course'), { query: [...pagination, search, parameter('state', enumeration('DRAFT', 'PUBLISHED', 'WITHDRAWN'))] });
add('GET', `${adminAcademic}/courses/{courseId}/groups`, 'Buscar grupos de un curso', academic, resultPage('Group'), { query: [...pagination, search, parameter('state', enumeration('DRAFT', 'PUBLISHED', 'WITHDRAWN', 'CANCELLED'))] });
add('GET', `${adminAcademic}/teachers`, 'Buscar docentes candidatos', academic, resultPage('Teacher'), { query: [...pagination, search] });
add('POST', `${adminAcademic}/courses`, 'Preparar curso en borrador', academic, commandResponse('Course'), { body: commandInput(courseFields, false, ['name']) });
add('POST', `${adminAcademic}/courses/{courseId}/groups`, 'Preparar grupo en borrador', academic, commandResponse('Group'), { body: commandInput(groupFields, false, ['name']) });
add('PUT', `${adminAcademic}/groups/{id}/schedule`, 'Sustituir horario del grupo', academic, commandResponse('Group'), { body: commandInput({ schedule: array(ref('Slot')) }, true) });
add('POST', `${adminAcademic}/groups/{id}/cancel`, 'Cancelar grupo', academic, commandResponse('Group'), { body: commandInput({ cancellationReason: { ...string, minLength: 1 } }, true) });
const courses = '/api/v1/academic/courses', catalog = 'Catálogo académico';
add('GET', courses, 'Buscar cursos publicados visibles', catalog, resultPage('Course'), { query: [...pagination, search] });
add('GET', `${courses}/{id}`, 'Consultar curso visible', catalog, ref('Course'));
add('GET', `${courses}/{courseId}/groups`, 'Listar grupos visibles del curso', catalog, resultPage('Group'), { query: pagination });
add('GET', `${courses}/{courseId}/groups/{id}`, 'Consultar grupo visible', catalog, ref('Group'));
add('GET', '/api/v1/public/courses', 'Consultar oferta pública de la portada', catalog, object({ items: array(ref('PublicCourse')) }), {
  description: 'Sin sesión. Solo cursos y grupos visibles que no terminaron, sin cupos, precios, docentes ni datos de cuentas. Puede tener unos segundos de antigüedad.' });
add('GET', '/api/v1/teaching/groups', 'Listar grupos asignados al docente', 'Docencia', resultPage('Group'), { query: pagination });
add('GET', '/api/v1/teaching/groups/{id}', 'Consultar grupo propio del docente', 'Docencia', ref('Group'));

const enrollment = '/api/v1/enrollment', reservations = 'Reservas, órdenes y matrículas';
const ids: SchemaObject = { type: 'array', items: uuid, minItems: 1, uniqueItems: true };
const inventory = object({ items: array(ref('InventoryItem')), evaluatedAt: { type: 'string', format: 'date-time' }, totalMinor: string }, ['items', 'evaluatedAt']);
add('GET', `${enrollment}/offerings`, 'Consultar oferta con cupos y precios reales', reservations,
  { ...resultPage('InventoryItem'), properties: { ...resultPage('InventoryItem').properties, evaluatedAt: { type: 'string', format: 'date-time' } } }, { query: [...pagination, search] });
add('POST', `${enrollment}/selection-preview`, 'Previsualizar selección sin reservar', reservations, inventory, { body: object({ groupIds: ids }) });
add('POST', `${enrollment}/reservation-requests`, 'Admitir intención de reserva conjunta', reservations, ref('ReservationRequest'), { body: object({ intentionId: uuid, groupIds: ids }),
  description: 'No renovar intentionId al recuperar un resultado incierto. Admisión persistida, selección atómica y plazo de 24 horas desde confirmación del servidor.' });
add('GET', `${enrollment}/reservation-requests`, 'Listar solicitudes propias', reservations, resultPage('ReservationRequest'), { query: pagination });
add('GET', `${enrollment}/reservation-requests/{intentionId}`, 'Recuperar resultado de una intención', reservations, ref('ReservationRequest'));
for (const [path, entity, label, id] of [['orders', 'Order', 'órdenes', 'orderId'], ['enrollments', 'Enrollment', 'matrículas', 'enrollmentId']]) {
  add('GET', `${enrollment}/${path}`, `Listar ${label} propias`, reservations, resultPage(entity), { query: pagination });
  add('GET', `${enrollment}/${path}/{${id}}`, `Consultar ${label} propias por identificador`, reservations, ref(entity));
}
add('GET', `${enrollment}/orders/current`, 'Consultar orden actual o null', reservations, nullable(ref('Order')));
add('POST', `${enrollment}/orders/{orderId}/payment-attempts`, 'Iniciar intento de pago', reservations,
  object({ id: uuid, state: string,checkoutUrl:{type:'string',format:'uri',description:'Enlace opcional a Checkout Pro de prueba; nunca acredita pago.'} },['id','state']), {
  body: object({ initiationId: uuid }), description: 'Sujeto a vigencia y elegibilidad. Checkout Pro Orders solo sandbox y configuración explícita. La matrícula exige verificación en servidor.' });
add('POST', `${enrollment}/mercadopago/webhook`, 'Recibir señal firmada de Mercado Pago sandbox', reservations,object({state:enumeration('ACCEPTED')}),{
  body:{type:'object',additionalProperties:true,description:'Notificación de tipo order y live_mode=false. Solo se conserva el identificador del recurso tras validar HMAC.'},
  query:[parameter('data.id',string,true),{name:'x-signature',in:'header',required:true,schema:string},{name:'x-request-id',in:'header',required:true,schema:string}],
  description:'Entrada técnica sin cookie. Excepción CSRF limitada a esta ruta y a configuración sandbox con secreto de webhook. Firma/timestamp obligatorios; la respuesta confirma solo recepción durable, no matrícula.'});
const adminEnrollment = '/api/v1/admin/enrollment', administration = 'Administración de matrícula';
for (const [path, entity, id] of [['orders', 'Order', 'orderId'], ['incidents', 'Incident', 'incidentId']]) {
  add('GET', `${adminEnrollment}/${path}`, `Listar ${path === 'orders' ? 'órdenes' : 'incidencias'} administrativas`, administration, resultPage(entity), {
    query: [...pagination, ...(path === 'orders' ? [parameter('studentId', uuid)] : [])] });
  add('GET', `${adminEnrollment}/${path}/{${id}}`, `Consultar ${path === 'orders' ? 'orden' : 'incidencia'} administrativa`, administration, ref(entity));
}
const count = { type: 'integer' as const, minimum: 0 };
add('GET', `${adminEnrollment}/summary`, 'Resumen operativo de matrícula', administration, object({
  evaluatedAt: string, groupsTotal: count,
  groups: array(object({ groupId: uuid, courseName: string, groupName: string, capacity: count, reserved: count, occupied: count, available: count })),
  reservations: object({ active: count, expiringSoon: count, expiringWindowMinutes: count }),
  enrollments: object({ active: count }),
  incidents: object({ total: count, withoutFollowUp: count }),
}), { description: 'Conteos sin bloqueos para el panel. Puede tener unos segundos de antigüedad (evaluatedAt) y nunca decide cupo.' });
add('POST', `${adminEnrollment}/incidents/{incidentId}/follow-ups`, 'Añadir seguimiento de incidencia', administration, commandResponse('FollowUp'), { body: commandInput({ content: { ...string, minLength: 1 } }) });
add('GET', `${adminEnrollment}/courses/{courseId}/price`, 'Consultar precio del curso', administration, ref('Price'));
add('PUT', `${adminEnrollment}/courses/{courseId}/price`, 'Definir precio del curso en céntimos PEN', administration, commandResponse('Price'), {
  body: commandInput({ expectedRevision: nullable(revision), amountMinor: { ...string, pattern: '^(0|[1-9][0-9]*)$', example: '5000' }, currency: enumeration('PEN') }),
  description: 'expectedRevision es null al crear el primer precio; conservar la revisión actual al editar.' });

const materials = '/api/v1/materials', materialsTag = 'Materiales de estudio';
add('GET', `${materials}/groups`, 'Listar grupos con acceso a materiales', materialsTag, resultPage('GroupContext'), { query: pagination });
add('GET', `${materials}/groups/{groupId}`, 'Consultar contexto del grupo', materialsTag, ref('GroupContext'));
add('GET', `${materials}/groups/{groupId}/items`, 'Listar materiales autorizados del grupo', materialsTag, resultPage('Material'), { query: [...pagination, parameter('state', enumeration('PREPARED', 'PUBLISHED', 'WITHDRAWN'), false, 'Filtro exclusivo del gestor.')] });
add('GET', `${materials}/items/{materialId}`, 'Consultar metadatos de material', materialsTag, ref('Material'));
add('GET', `${materials}/items/{materialId}/content`, 'Descargar archivo completo autorizado', materialsTag, string, { binary: 'download' });
add('HEAD', `${materials}/items/{materialId}/content`, 'Consultar cabeceras del archivo sin descargar bytes', materialsTag, object({}), { binary: 'head' });
add('POST', `${materials}/groups/{groupId}/uploads`, 'Registrar intención de subida', materialsTag, ref('Upload'), {
  body: object({ intentionId: uuid, ...fields, downloadName: { ...string, maxLength: 180 }, mediaType: enumeration('application/pdf', 'image/jpeg', 'image/png'),
    byteSize: { type: 'integer', minimum: 1, maximum: 20000000 }, sha256: { ...string, pattern: '^[0-9a-f]{64}$' } }, ['intentionId', 'title', 'downloadName', 'mediaType', 'byteSize', 'sha256']), statuses: [201, 200],
  description: 'Registrar metadatos y hash antes de subir los bytes. 201 nueva intención; 200 replay.' });
add('GET', `${materials}/uploads/{uploadId}`, 'Consultar intención propia de subida', materialsTag, ref('Upload'));
add('PUT', `${materials}/uploads/{uploadId}/content`, 'Subir bytes de archivo y completar intención', materialsTag, object({ resource: ref('Material'), replayed: boolean }), {
  binary: 'upload', statuses: [201, 200], body: { type: 'string', format: 'binary' }, description: 'Archivo completo de hasta 20 MB; application/octet-stream, no multipart ni base64. Hash, longitud y formato deben coincidir con la intención.' });
add('PATCH', `${materials}/items/{materialId}`, 'Editar textos del material', materialsTag, commandResponse('Material'), { body: commandInput(fields, true, ['title']) });
for (const [action, verb] of [['publish', 'Publicar'], ['withdraw', 'Retirar']]) add('POST', `${materials}/items/{materialId}/${action}`, `${verb} material`, materialsTag, commandResponse('Material'), { body: revisionCommand });

const classes = '/api/v1/classes', classesTag = 'Clases y chat';
const classFields = { ...fields, title: { ...fields.title, maxLength: 160 } };
add('GET', `${classes}/groups`, 'Listar grupos con acceso al aula', classesTag, resultPage('GroupContext'), { query: pagination });
add('GET', `${classes}/groups/{groupId}`, 'Consultar contexto del aula', classesTag, ref('GroupContext'));
add('GET', `${classes}/groups/{groupId}/sessions`, 'Listar clases autorizadas', classesTag, resultPage('ClassSession'), { query: [...pagination, parameter('state', enumeration('PREPARED', 'LIVE', 'FINISHED', 'CANCELLED'), false, 'Solo gestores.')] });
add('GET', `${classes}/sessions/{classId}`, 'Consultar clase autorizada', classesTag, ref('ClassSession'));
add('POST', `${classes}/groups/{groupId}/sessions`, 'Preparar clase', classesTag, commandResponse('ClassSession'), { body: commandInput(classFields, false, ['title']), statuses: [201, 200] });
add('PATCH', `${classes}/sessions/{classId}`, 'Editar textos de clase', classesTag, commandResponse('ClassSession'), { body: commandInput(classFields, true, ['title']) });
for (const [action, verb] of [['start', 'Iniciar'], ['finish', 'Finalizar'], ['cancel', 'Cancelar']]) add('POST', `${classes}/sessions/{classId}/${action}`, `${verb} clase`, classesTag, commandResponse('ClassSession'), { body: revisionCommand });
add('GET', `${classes}/commands/{commandId}`, 'Recuperar resultado de comando propio', classesTag, object({ result: enumeration('NOT_CONFIRMED', 'APPLIED'),
  response: object({ resource: { anyOf: [ref('ClassSession'), ref('ChatMessage'), ref('Moderation'), ref('VideoReference')] }, command: ref('Command') }) }, ['result']));
add('GET', `${classes}/sessions/{classId}/video`, 'Consultar acceso actual al reproductor', classesTag, ref('ClassVideo'));
add('GET', `${classes}/sessions/{classId}/video-reference`, 'Consultar configuración de video como gestor', classesTag, ref('VideoReference'));
add('PUT', `${classes}/sessions/{classId}/video-reference`, 'Asociar o retirar referencia de YouTube', classesTag, commandResponse('VideoReference'), { body: commandInput({ expectedRevision: sequence,
  videoId: nullable({ ...string, pattern: '^[A-Za-z0-9_-]{11}$' }) }), description: 'Referencia de prueba; no inicia ni detiene OBS/YouTube y no acredita protección multimedia.' });
add('GET', `${classes}/sessions/{classId}/messages`, 'Consultar historial de chat', classesTag, ref('ChatHistory'), { query: [parameter('beforeSeq', revision), parameter('limit', { type: 'integer', minimum: 1, maximum: 100, default: 50 })] });
add('GET', `${classes}/sessions/{classId}/changes`, 'Recuperar cambios posteriores al cursor', classesTag, ref('ChatChanges'), { query: [parameter('after', sequence, true), parameter('limit', { type: 'integer', minimum: 1, maximum: 100, default: 50 })] });
add('POST', `${classes}/sessions/{classId}/messages`, 'Enviar mensaje de chat', classesTag, commandResponse('ChatMessage'), { body: commandInput({ text: { ...string, minLength: 1, maxLength: 1000 } }), statuses: [201, 200] });
add('POST', `${classes}/sessions/{classId}/messages/{messageId}/hide`, 'Ocultar mensaje de la clase', classesTag, commandResponse('ChatMessage'), { body: commandInput() });
for (const [action, verb] of [['mute', 'Silenciar'], ['unmute', 'Rehabilitar']]) add('POST', `${classes}/sessions/{classId}/students/{studentId}/${action}`, `${verb} alumno en el chat`, classesTag, commandResponse('Moderation'), { body: commandInput({ expectedRevision: sequence }) });
add('POST', `${classes}/sessions/{classId}/socket-tickets`, 'Emitir ticket efímero para WebSocket', classesTag, ref('SocketTicket'), { body: object({}),
  description: 'Solo handshake Socket.IO WebSocket. Swagger documenta REST; los eventos de Socket.IO se describen en specs/005-clases-chat/contracts/realtime.md.' });

export const endpointDocumentation: Readonly<Record<string, EndpointDocumentation>> = catalogue;

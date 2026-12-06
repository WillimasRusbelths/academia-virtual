import type { Server as HttpServer, IncomingMessage } from 'node:http';
import { Server } from 'socket.io';
import type { SessionActor } from '../../../authorization/public/session.js';
import { isAccountId } from '../../../users/public/account.js';
import type { ClassSocketLease } from '../../application/ports.js';
export type { ClassSocketLease } from '../../application/ports.js';

export const CLASS_SOCKET_PATH = '/api/v1/classes/socket.io';
/** Mandatory authority boundary. T055 supplies bounded admission/revalidation;
 * a room, an old cookie lookup or a ticket alone never grants delivery rights. */
export interface ClassSocketAdmission {
  reserveUpgrade?():()=>void;
  authenticate(request: IncomingMessage): Promise<SessionActor | null>;
  open(actor: SessionActor, classId: string, ticket: string): Promise<ClassSocketLease>;
}
function safeError(error: unknown) {
  const candidate = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  const code = typeof candidate === 'string' && ['AUTH_REQUIRED','NOT_FOUND','RATE_LIMITED'].includes(candidate)
    ? candidate : 'TEMPORARILY_UNAVAILABLE';
  return Object.assign(new Error('Conexión de clase no disponible.'), { data: { code } });
}
function closeRejected(connection:{close():unknown;once(event:'close',listener:()=>void):unknown}){
  // Namespace middleware dispatches CONNECT_ERROR on the next tick. Closing
  // synchronously prevents that packet from being sent, leaving a silent timeout.
  const timer=setTimeout(()=>connection.close(),100);timer.unref();
  connection.once('close',()=>clearTimeout(timer));
}
/** Attaches only when explicitly composed. No default admission, PG ownership,
 * business writes, room authority, payload replay or recovery cache. */
/** Ventana de agrupación de avisos por aula. El primer cambio avisa al instante;
 * los cambios dentro de la ventana producen un único aviso al cerrarla. */
export const CLASS_NOTICE_WINDOW_MS = 1000;
export function attachClassSocket(server: HttpServer, origin: string, admission: ClassSocketAdmission,
  options: { readonly noticeWindowMs?: number } = {}) {
  let closing = false;
  const windowMs = options.noticeWindowMs ?? CLASS_NOTICE_WINDOW_MS;
  // Por aula: temporizador de ventana abierta y si llegó otro cambio mientras tanto.
  const windows = new Map<string, { timer: ReturnType<typeof setTimeout>; dirty: boolean }>();
  const io = new Server(server, { path: CLASS_SOCKET_PATH, transports: ['websocket'], allowUpgrades: false,
    maxHttpBufferSize: 16 * 1024, connectTimeout: 5000, serveClient: false,
    allowRequest(request, done) {
      try {
        const url = new URL(request.url ?? '/', 'http://localhost');
        const keys = [...url.searchParams.keys()];
        const valid = !closing && request.headers.origin === origin
          && [CLASS_SOCKET_PATH, CLASS_SOCKET_PATH + '/'].includes(url.pathname)
          && url.searchParams.get('transport') === 'websocket' && url.searchParams.get('EIO') === '4'
          && keys.length === new Set(keys).size && keys.every(key => ['EIO','transport','t'].includes(key));
        if(valid){const release=admission.reserveUpgrade?.();if(release)request.socket.once('close',release);}
        done(valid ? null : 'Solicitud no permitida.', valid);
      } catch { done('Solicitud no permitida.', false); }
    },
  });
  io.use((socket, next) => { next(safeError({ code: 'NOT_FOUND' })); closeRejected(socket.conn); });
  const namespace = io.of('/classes');
  type Member = { classId: string; notify(): void; close(): void };
  const members = new Set<Member>();
  namespace.use(async (socket, next) => {
    let lease: ClassSocketLease | undefined, released = false;
    const release = () => { if (!released) { released = true; lease?.release(); } };
    socket.conn.once('close', release);
    try {
      const auth: unknown = socket.handshake.auth;
      if (closing || !auth || typeof auth !== 'object' || Array.isArray(auth)
        || Object.keys(auth).length !== 2 || !('classId' in auth) || !('ticket' in auth)
        || !isAccountId(auth.classId) || typeof auth.ticket !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(auth.ticket))
        throw { code: 'NOT_FOUND' };
      const actor = await admission.authenticate(socket.request);
      if (!actor) throw { code: 'AUTH_REQUIRED' };
      lease = await admission.open(actor, auth.classId.toLowerCase(), auth.ticket);
      // Never retain namespace auth or the raw ticket after admission.
      socket.handshake.auth = {};
      if (closing || released || socket.conn.readyState !== 'open') {
        if (released) lease.release();
        throw { code: 'TEMPORARILY_UNAVAILABLE' };
      }
      socket.data.classAdmission = { lease, release, classId: auth.classId.toLowerCase() };
      next();
    } catch (error) {
      socket.handshake.auth = {}; release(); next(safeError(error));
      // No idle Engine.IO connection survives a failed namespace admission.
      closeRejected(socket.conn);
    }
  });
  namespace.on('connection', socket => {
    const { lease, release, classId } = socket.data.classAdmission as { lease: ClassSocketLease; release(): void; classId: string };
    delete socket.data.classAdmission;
    let pending = false, stopped = false;
    const member: Member = { classId,
      notify() {
        if (closing || stopped || pending) return;
        pending = true;
        void (async () => {
          try {
            await lease.revalidate();
            if (!stopped && !closing && socket.connected) {
              // No payload or unbounded transport buffer for a slow client.
              if (!socket.conn.transport.writable) { member.close(); return; }
              socket.volatile.emit('sync.required', {});
            }
          } catch { member.close(); }
          finally { pending = false; }
        })();
      },
      close() { if (!stopped) { stopped = true; members.delete(member); release(); socket.disconnect(true); } },
    };
    members.add(member);
    lease.bindClose?.(()=>member.close());
    socket.once('disconnect', () => { stopped = true; members.delete(member); release(); });
    socket.onAny(() => member.close());
    // Let CONNECT flush before the first volatile advisory notice.
    setImmediate(() => member.notify());
  });
  return Object.freeze({
    changed(classId: string) {
      if (closing) return;
      const notifyClass = () => { for (const member of members) if (member.classId === classId) member.notify(); };
      if (windowMs <= 0) { notifyClass(); return; }
      const open = windows.get(classId);
      if (open) { open.dirty = true; return; }
      notifyClass();
      const tick = () => {
        const current = windows.get(classId);
        if (!current || closing) { windows.delete(classId); return; }
        if (!current.dirty) { windows.delete(classId); return; }
        current.dirty = false; notifyClass();
        current.timer = setTimeout(tick, windowMs); current.timer.unref();
      };
      const timer = setTimeout(tick, windowMs); timer.unref();
      windows.set(classId, { timer, dirty: false });
    },
    async close() {
      if (closing) return; closing = true;
      for (const { timer } of windows.values()) clearTimeout(timer);
      windows.clear();
      for (const member of [...members]) member.close();
      await new Promise<void>(resolve => io.close(() => resolve()));
    },
  });
}

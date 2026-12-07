import type { Pool, PoolClient } from 'pg';
import { AuthorizationFailure, permits } from '../../modules/authorization/public/session.js';
import type { Permission, SessionActor } from '../../modules/authorization/public/session.js';
import type { ClassesGroupAccess, ClassesGroupSnapshot } from '../../modules/academic-offering/public/classes-access.js';
import type { ClassesEnrollmentAccess, ClassesEnrollmentScope, ClassesEnrollmentDiscovery } from '../../modules/enrollment/public/classes-access.js';
import type { ClassAuthors } from '../../modules/users/public/class-authors.js';
import type { ClassDecision } from '../../modules/classes/public/classes.js';
import type { ClassesMode, ClassesPermission, ClassesTarget, ClassesTopology } from '../../modules/classes/application/ports.js';
import { ClassError } from '../../modules/classes/public/errors.js';
import { isAccountId } from '../../modules/users/public/account.js';
import { accountTransaction } from './account-transaction.js';
import { canonicalLockIds, lockAccounts } from './account-locks.js';

export interface ClassesTransactionContext {
  readonly client: PoolClient;
  readonly actor: SessionActor;
  readonly groups: readonly ClassesGroupSnapshot[];
  readonly classId: string | null;
  readonly commandId?: string;
  readonly targetStudentId?: string;
  /** WRITE en cualquier escritura (WRITE o CLASS_WRITE); los stores solo escriben en WRITE. */
  readonly mode: 'READ' | 'WRITE';
  /** Lock tomado sobre curso y grupo: la gestión de clase exige UPDATE. */
  readonly parentLocks: 'SHARE' | 'UPDATE';
  readonly decision: ClassDecision;
  messageAuthors(ids: readonly string[]): Promise<Awaited<ReturnType<ClassAuthors['byIds']>>>;
  assertActive(): void;
  assertDecision(decision: { readonly at: bigint }): void;
  use<T>(operation: () => Promise<T>): Promise<T>;
}
export interface ClassesTransactionDependencies {
  /** Apertura: la cuenta del actor ya está bloqueada por lockAccounts; bloquea su sesión y revalida. */
  revalidateLockedAccount(client: PoolClient, actor: SessionActor, permission: Permission, lock: 'UPDATE' | 'SHARE'): Promise<void>;
  /** Cierre: actor y sesión ya bloqueados por revalidateLockedAccount en esta transacción. */
  reconfirmInTransaction(client: PoolClient, actor: SessionActor, permission: Permission): Promise<void>;
  offering(client: PoolClient): ClassesGroupAccess;
  enrollment(client: PoolClient, scope: ClassesEnrollmentScope): ClassesEnrollmentAccess;
  enrollmentDiscovery(client: PoolClient): ClassesEnrollmentDiscovery;
  authors(client: PoolClient, assertActive: () => void, ids: readonly string[]): ClassAuthors;
}
export type ClassesTransaction = <T>(actor: SessionActor, permission: ClassesPermission, target: ClassesTarget,
  mode: ClassesMode, apply: (context: ClassesTransactionContext) => Promise<T>) => Promise<T>;
class TopologyChanged extends Error { readonly transactionAborted = true; }
const keys = ['accountIds', 'courseIds', 'groupIds', 'classIds'] as const;
async function discover(client: PoolClient, offering: ClassesGroupAccess, actor: SessionActor, target: ClassesTarget,
  dependencies: ClassesTransactionDependencies, lockedGroupId?: string): Promise<ClassesTopology & { readonly targetStudentId?: string }> {
  // Discovery exposes references only, not a receipt or stored payload. Re-read
  // after actor/resource locks before any result is projected.
  const command = target.kind === 'COMMAND' ? (await client.query<{ classId: string; targetStudentId: string | null }>(
    'SELECT "classId","targetStudentId" FROM "ClassCommand" WHERE "actorId"=$1 AND "commandId"=$2', [actor.userId, target.id])).rows[0] : undefined;
  const classId = target.kind === 'CLASS' ? target.id : target.kind === 'STUDENT' ? target.classId : command?.classId ?? null;
  const targetStudentId = target.kind === 'STUDENT' ? target.studentId : command?.targetStudentId ?? undefined;
  // Redescubrimiento de una clase ya bloqueada: su grupo se leyó en la misma sentencia del lock.
  const groupId = target.kind === 'GROUP' ? target.id : lockedGroupId !== undefined && (target.kind === 'CLASS' || target.kind === 'STUDENT') ? lockedGroupId :
    (await client.query<{ groupId: string }>('SELECT "groupId" FROM "ClassSession" WHERE id=$1', [classId])).rows[0]?.groupId;
  const groups = target.kind !== 'GROUPS' ? await offering.discover(groupId ? [groupId] : [])
    : actor.role === 'STUDENT' ? await offering.discover((await dependencies.enrollmentDiscovery(client).references(actor.userId)).map(g => g.groupId))
      : await offering.managedReferences(actor.userId, actor.role as 'ADMIN' | 'TEACHER');
  return Object.freeze({
    accountIds: canonicalLockIds([actor.userId, ...(actor.role === 'STUDENT' ? [] : groups.flatMap(g => g.teacherUserId ? [g.teacherUserId] : [])),
      ...(targetStudentId ? [targetStudentId] : [])]),
    courseIds: canonicalLockIds(groups.map(g => g.courseId)), groupIds: canonicalLockIds(groups.map(g => g.groupId)),
    classIds: canonicalLockIds(classId && groups.length ? [classId] : []),
    ...(targetStudentId ? { targetStudentId } : {}),
  });
}
export interface ClassesMember { readonly actor: SessionActor; readonly permission: ClassesPermission }
export interface ClassesMemberRevalidationDependencies extends Pick<ClassesTransactionDependencies, 'offering' | 'enrollment'> {
  revalidateManyInTransaction(client: PoolClient, actors: readonly SessionActor[], permissions: readonly Permission[],
    lock: 'UPDATE' | 'SHARE'): Promise<readonly boolean[]>;
}
/** Una revalidación por miembro de un aula. */
export type ClassesMemberRevalidation = (classId: string, members: readonly ClassesMember[]) => Promise<readonly boolean[]>;
/** Revalidación de entrega (socket) de todos los miembros de un aula en UNA transacción.
 * Mismas comprobaciones y orden de bloqueos que una lectura READ de clase por actor
 * (cuentas UUID → sesiones → curso → grupo → clase con SHARE, topología rechequeada,
 * token de decisión, hechos ≤ token y sesión revalidada otra vez al final), pero con
 * consultas agrupadas. Devuelve un booleano por miembro: una denegación no afecta a
 * los demás; un error de base falla a todos (cerrado), como el camino individual. */
export function createClassesMemberRevalidation(pool: Pool, dependencies: ClassesMemberRevalidationDependencies): ClassesMemberRevalidation {
  return async (input, members) => {
    if (!members.length) return [];
    const valid = members.map(({ actor, permission }) => permits(actor.role, permission)
      && ['classes:manage-all', 'classes:manage-own', 'classes:participate-enrolled'].includes(permission)
      && isAccountId(actor.userId));
    if (!isAccountId(input) || !valid.some(Boolean)) return members.map(() => false);
    const classId = input.toLowerCase(), list = members.filter((_, i) => valid[i]);
    const actors = list.map(m => m.actor), permissions = list.map(m => m.permission);
    const allowed = await accountTransaction(pool, async client => {
      await client.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
      const offering = dependencies.offering(client);
      const topology = async () => {
        const groupId = (await client.query<{ groupId: string }>('SELECT "groupId" FROM "ClassSession" WHERE id=$1', [classId])).rows[0]?.groupId;
        const groups = await offering.discover(groupId ? [groupId] : []);
        return { groupIds: canonicalLockIds(groups.map(g => g.groupId)), courseIds: canonicalLockIds(groups.map(g => g.courseId)),
          teacherIds: canonicalLockIds(groups.flatMap(g => g.teacherUserId ? [g.teacherUserId] : [])) };
      };
      const found = await topology();
      if (found.groupIds.length !== 1) return actors.map(() => false);
      const staff = actors.some(a => a.role !== 'STUDENT');
      // Solo lee: cuentas y sesiones en SHARE, como una lectura READ (no detiene las lecturas
      // de esos mismos alumnos; un cambio de cuenta o una revocación sí la espera).
      await lockAccounts(client, [...actors.map(a => a.userId), ...(staff ? found.teacherIds : [])], 'SHARE');
      const first = await dependencies.revalidateManyInTransaction(client, actors, permissions, 'SHARE');
      for (const [table, values] of [['AcademicCourse', found.courseIds], ['AcademicGroup', found.groupIds], ['ClassSession', [classId]]] as const) {
        const result = await client.query(`SELECT id FROM "${table}" WHERE id=ANY($1::uuid[]) ORDER BY id FOR SHARE`, [values]);
        if (result.rowCount !== values.length) throw new TopologyChanged();
      }
      const current = await topology();
      if (!(['groupIds', 'courseIds', 'teacherIds'] as const).every(key => found[key].length === current[key].length
        && found[key].every((id, i) => id === current[key][i]))) throw new TopologyChanged();
      const at = (await client.query<{ at: string }>('SELECT (extract(epoch FROM clock_timestamp())*1000000)::numeric(30,0)::text AS at')).rows[0].at;
      if (!/^-?\d+$/.test(at)) throw new ClassError('TEMPORARILY_UNAVAILABLE');
      const decision = Object.freeze({ at: BigInt(at) }) as ClassDecision;
      let active = true, pending = 0;
      const assertActive = () => { if (!active) throw new ClassError('TEMPORARILY_UNAVAILABLE'); };
      const scope = Object.freeze({ assertActive,
        assertDecision(token: { readonly at: bigint }) { assertActive(); if (token !== decision) throw new ClassError('TEMPORARILY_UNAVAILABLE'); },
        async use<T>(operation: () => Promise<T>) {
          assertActive(); pending++;
          try { const value = await operation(); assertActive(); return value; } finally { pending--; }
        },
      });
      try {
        const groupId = found.groupIds[0], students = actors.filter(a => a.role === 'STUDENT').map(a => a.userId);
        const studentGroup = students.length ? (await offering.snapshots(found.groupIds, 'STUDENT'))[0] : undefined;
        const staffGroup = staff ? (await offering.snapshots(found.groupIds))[0] : undefined;
        const rights = students.length ? await dependencies.enrollment(client, scope).accessible(students, groupId, decision) : new Set<string>();
        const state = (await client.query<{ state: string; groupId: string }>('SELECT state,"groupId" FROM "ClassSession" WHERE id=$1', [classId])).rows[0];
        const facts = (await client.query<{ at: string | null }>(`SELECT (extract(epoch FROM max(at))*1000000)::numeric(30,0)::text AS at FROM (
          SELECT GREATEST("createdAt","updatedAt","startedAt","finishedAt","cancelledAt") AS at FROM "ClassSession" WHERE id=ANY($1::uuid[])
          UNION ALL SELECT GREATEST("acceptedAt","hiddenAt") FROM "ClassMessage" WHERE "classId"=ANY($1::uuid[])
          UNION ALL SELECT "updatedAt" FROM "ClassStudentRestriction" WHERE "classId"=ANY($1::uuid[])
          UNION ALL SELECT "updatedAt" FROM "ClassVideoReference" WHERE "classId"=ANY($1::uuid[])
          UNION ALL SELECT "occurredAt" FROM "ClassChange" WHERE "classId"=ANY($1::uuid[])) known`, [[classId]])).rows[0].at;
        if (facts !== null && (!/^-?\d+$/.test(facts) || BigInt(facts) > decision.at)) throw new ClassError('TEMPORARILY_UNAVAILABLE');
        // Misma decisión que el callback de autorización del socket: clase LIVE/FINISHED del grupo vigente.
        const classOk = !!state && state.groupId === groupId && ['LIVE', 'FINISHED'].includes(state.state);
        const decisions = actors.map((actor, i) => {
          if (!first[i] || !classOk) return false;
          if (actor.role === 'STUDENT') return !!studentGroup && studentGroup.groupId === groupId && studentGroup.state !== 'CANCELLED' && rights.has(actor.userId);
          if (!staffGroup || staffGroup.groupId !== groupId || staffGroup.state === 'CANCELLED') return false;
          return actor.role === 'ADMIN' || staffGroup.teacherUserId === actor.userId && staffGroup.teacherEligible;
        });
        if (pending) throw new ClassError('TEMPORARILY_UNAVAILABLE');
        const last = await dependencies.revalidateManyInTransaction(client, actors, permissions, 'SHARE');
        return decisions.map((ok, i) => ok && last[i]);
      } finally { active = false; }
    }, () => new ClassError('TEMPORARILY_UNAVAILABLE'), error => error instanceof ClassError || error instanceof AuthorizationFailure);
    let next = 0;
    return members.map((_, i) => valid[i] ? allowed[next++] : false);
  };
}
/** One accountTransaction budget. Discovery never authorizes. UUID accounts →
 * session → course → group → class, then callback-owned subrows/ledger. No network
 * waits or financial locks here. Readers SHARE, writers UPDATE from first lock.
 */
export function createClassesTransaction(pool: Pool, dependencies: ClassesTransactionDependencies): ClassesTransaction {
  return async (actor, permission, input, mode, apply) => {
    if (!permits(actor.role, permission) || !['classes:manage-all', 'classes:manage-own', 'classes:participate-enrolled'].includes(permission))
      throw new AuthorizationFailure('FORBIDDEN');
    if (!['READ', 'WRITE', 'CLASS_WRITE'].includes(mode) || !['GROUPS', 'GROUP', 'CLASS', 'STUDENT', 'COMMAND'].includes(input.kind)
      || (input.kind === 'COMMAND' || input.kind === 'GROUPS') && mode !== 'READ'
      // Escritura confinada a una clase existente: crear clases (GROUP) es gestión.
      || mode === 'CLASS_WRITE' && input.kind !== 'CLASS' && input.kind !== 'STUDENT') throw new ClassError('FORBIDDEN');
    if (input.kind === 'STUDENT' && actor.role === 'STUDENT' || input.kind === 'GROUP' && actor.role === 'STUDENT' && mode !== 'READ')
      throw new ClassError('FORBIDDEN');
    const ids = input.kind === 'GROUPS' ? [] : input.kind === 'STUDENT' ? [input.classId, input.studentId] : [input.id];
    if (!ids.every(isAccountId)) throw new ClassError('NOT_FOUND');
    const target: ClassesTarget = input.kind === 'GROUPS' ? Object.freeze({ kind: 'GROUPS' }) : input.kind === 'STUDENT' ? Object.freeze({ kind: 'STUDENT', classId: input.classId.toLowerCase(), studentId: input.studentId.toLowerCase() })
      : Object.freeze({ kind: input.kind, id: input.id.toLowerCase() });
    let callbackError: unknown;
    return accountTransaction(pool, async client => {
      await client.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
      const offering = dependencies.offering(client), found = await discover(client, offering, actor, target, dependencies);
      // discover siempre incluye al actor: su cuenta queda bloqueada aquí, antes que su sesión.
      // Una lectura no escribe cuentas ni sesiones: SHARE, para que lecturas de la misma cuenta
      // no se esperen; cambios de cuenta y revocaciones (UPDATE) siguen esperándola.
      const accountLock = mode === 'READ' ? 'SHARE' : 'UPDATE';
      await lockAccounts(client, found.accountIds, accountLock);
      await dependencies.revalidateLockedAccount(client, actor, permission, accountLock);
      const parentLocks = mode === 'WRITE' ? 'UPDATE' : 'SHARE', classLock = mode === 'READ' ? 'SHARE' : 'UPDATE';
      // La clase (como mucho una) devuelve grupo y estado en la sentencia que la bloquea: con la
      // fila bloqueada no cambian hasta que esta transacción escriba, y aún no escribió.
      let lockedClass: { groupId: string; state: string } | undefined;
      for (const [table, values, suffix] of [['AcademicCourse', found.courseIds, parentLocks], ['AcademicGroup', found.groupIds, parentLocks],
        ['ClassSession', found.classIds, classLock]] as const) {
        if (!values.length) continue;
        const columns = table === 'ClassSession' ? 'id,"groupId",state' : 'id';
        const result = await client.query(`SELECT ${columns} FROM "${table}" WHERE id=ANY($1::uuid[]) ORDER BY id FOR ${suffix}`, [values]);
        if (result.rowCount !== values.length) throw new TopologyChanged();
        if (table === 'ClassSession') lockedClass = result.rows[0] as { groupId: string; state: string };
      }
      const current = await discover(client, offering, actor, target, dependencies, lockedClass?.groupId);
      if (found.targetStudentId !== current.targetStudentId || !keys.every(key => found[key].length === current[key].length && found[key].every((id, i) => id === current[key][i]))) throw new TopologyChanged();
      const at = (await client.query<{ at: string }>('SELECT (extract(epoch FROM clock_timestamp())*1000000)::numeric(30,0)::text AS at')).rows[0].at;
      if (!/^-?\d+$/.test(at)) throw new ClassError('TEMPORARILY_UNAVAILABLE');
      const decision = Object.freeze({ at: BigInt(at) }) as ClassDecision;
      let active = true, pending = 0;
      const assertActive = () => { if (!active) throw new ClassError('TEMPORARILY_UNAVAILABLE'); };
      const scope = Object.freeze({ decision, assertActive,
        assertDecision(token: { readonly at: bigint }) { assertActive(); if (token !== decision) throw new ClassError('TEMPORARILY_UNAVAILABLE'); },
        async use<T>(operation: () => Promise<T>) {
          assertActive(); pending++;
          try { const value = await operation(); assertActive(); return value; } finally { pending--; }
        },
      });
      try {
        const enrollment = dependencies.enrollment(client, scope);
        const rights = actor.role === 'STUDENT' ? new Set((await enrollment.groups(actor.userId, decision)).map(g => g.groupId)) : null;
        const groups = (await offering.snapshots(found.groupIds, actor.role === 'STUDENT' ? 'STUDENT' : undefined))
          .filter(g => actor.role === 'ADMIN' || (actor.role === 'TEACHER'
            ? g.teacherUserId === actor.userId && g.teacherEligible && g.state !== 'CANCELLED'
            : g.state !== 'CANCELLED' && rights!.has(g.groupId)));
        if (target.kind !== 'GROUPS' && groups.length !== 1 && !(target.kind === 'COMMAND' && groups.length === 0 && found.classIds.length === 0)) throw new ClassError('NOT_FOUND');
        const group = groups[0];
        if (actor.role === 'STUDENT' && found.classIds.length && lockedClass?.state === 'CANCELLED') throw new ClassError('NOT_FOUND');
        if (current.targetStudentId) {
          if (actor.role === 'STUDENT' || !group || !await dependencies.authors(client, assertActive, [current.targetStudentId]).isEligibleStudent(current.targetStudentId)
            || !await enrollment.hasAccess(current.targetStudentId, group.groupId, decision)) throw new ClassError('NOT_FOUND');
        }
        const facts = (await client.query<{ at: string | null }>(`SELECT (extract(epoch FROM max(at))*1000000)::numeric(30,0)::text AS at FROM (
          SELECT GREATEST("createdAt","updatedAt","startedAt","finishedAt","cancelledAt") AS at FROM "ClassSession" WHERE id=ANY($1::uuid[])
          UNION ALL SELECT GREATEST("acceptedAt","hiddenAt") FROM "ClassMessage" WHERE "classId"=ANY($1::uuid[])
          UNION ALL SELECT "updatedAt" FROM "ClassStudentRestriction" WHERE "classId"=ANY($1::uuid[])
          UNION ALL SELECT "updatedAt" FROM "ClassVideoReference" WHERE "classId"=ANY($1::uuid[])
          UNION ALL SELECT "occurredAt" FROM "ClassChange" WHERE "classId"=ANY($1::uuid[])) known`, [found.classIds])).rows[0].at;
        if (facts !== null && (!/^-?\d+$/.test(facts) || BigInt(facts) > decision.at)) throw new ClassError('TEMPORARILY_UNAVAILABLE');
        const context: ClassesTransactionContext = Object.freeze({ ...scope, client, actor, groups: Object.freeze(groups),
          async messageAuthors(ids: readonly string[]) {
            return scope.use(async () => {
              if (!found.classIds.length || !ids.every(isAccountId)) throw new ClassError('NOT_FOUND');
              const references = (await client.query<{ authorId: string }>(
                'SELECT DISTINCT "authorId" FROM "ClassMessage" WHERE "classId"=$1 AND "authorId"=ANY($2::uuid[])',
                [found.classIds[0], ids])).rows.map(row => row.authorId);
              if (ids.some(id => !references.includes(id))) throw new ClassError('NOT_FOUND');
              return dependencies.authors(client, assertActive, references).byIds(ids);
            });
          },
          classId: found.classIds[0] ?? null, mode: mode === 'READ' ? 'READ' : 'WRITE', parentLocks,
          ...(target.kind === 'COMMAND' ? { commandId: target.id } : {}),
          ...(current.targetStudentId ? { targetStudentId: current.targetStudentId } : {}) });
        let result: Awaited<ReturnType<typeof apply>>;
        try { result = await apply(context); }
        catch (error) { if (error instanceof Error && !('code' in error)) callbackError = error; throw error; }
        if (pending) throw new ClassError('TEMPORARILY_UNAVAILABLE');
        // Los bloqueos de cuenta y sesión del inicio siguen tomados: solo se relee la sesión.
        await dependencies.reconfirmInTransaction(client, actor, permission);
        return result;
      } finally { active = false; }
    }, () => new ClassError('TEMPORARILY_UNAVAILABLE'), error => error instanceof ClassError || error instanceof AuthorizationFailure || error !== undefined && error === callbackError);
  };
}

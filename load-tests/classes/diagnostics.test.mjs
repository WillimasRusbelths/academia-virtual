import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, normalize, sampleKeys, statementDelta } from './diagnostics.mjs';

const course = 'SELECT id FROM "AcademicCourse" WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE';
const share = 'SELECT id FROM "AcademicCourse" WHERE id=ANY($1::uuid[]) ORDER BY id FOR SHARE';

test('normaliza espacios y recorta el SQL', () => {
  assert.equal(normalize('  SELECT\n   1\tFROM  x  '), 'SELECT 1 FROM x');
  assert.equal(normalize('x'.repeat(500)).length, 110);
  assert.equal(normalize(null), '');
});

test('una muestra cuenta esperas por SQL y cada bloqueador distinto una sola vez', () => {
  const keys = sampleKeys([
    { wait: 'Lock:tuple', query: course, blockers: [
      { state: 'idle in transaction', query: share }, { state: 'idle in transaction', query: share }, { state: 'active', query: share }] },
    { wait: null, query: 'COMMIT', blockers: null },
    { wait: null, query: 'COMMIT' },
  ]);
  assert.deepEqual(keys.waits, { [`Lock:tuple | ${course}`]: 1, 'CPU | COMMIT': 2 });
  assert.deepEqual(keys.blocked, { [`${course} ⟵ idle in transaction | ${share}`]: 1, [`${course} ⟵ active | ${share}`]: 1 });
  assert.deepEqual(sampleKeys(undefined), { waits: {}, blocked: {} });
});

test('agrega toda la corrida, ignora muestras sin diagnóstico y ordena por frecuencia', () => {
  const result = aggregate([
    { db: { waits: { 'CPU | A': 2, 'Lock:tuple | B': 1 }, blocked: { 'B ⟵ active | A': 1 } } },
    { db: { waits: { 'CPU | A': 1 }, blocked: {} } },
    { db: { active: 3 } },
  ]);
  assert.equal(result.samples, 2);
  assert.deepEqual(result.waits, { observations: 4, top: [
    { key: 'CPU | A', count: 3, share: 0.75 }, { key: 'Lock:tuple | B', count: 1, share: 0.25 }] });
  assert.deepEqual(result.blocked.top, [{ key: 'B ⟵ active | A', count: 1, share: 1 }]);
});

test('pg_stat_statements: diferencia desde el arranque, sin el propio monitor, ordenada por tiempo', () => {
  const before = [{ queryid: '1', calls: 10, totalMs: 100, dirtied: 1, walBytes: 50, query: share }];
  const after = [
    { queryid: '1', calls: 30, totalMs: 500, dirtied: 5, walBytes: 250, query: share },
    { queryid: '2', calls: 4, totalMs: 100, dirtied: 0, walBytes: 0, query: 'COMMIT' },
    { queryid: '3', calls: 7, totalMs: 900, dirtied: 0, walBytes: 0, query: 'SELECT count(*) FROM pg_stat_activity' },
    { queryid: '4', calls: 0, totalMs: 0, dirtied: 0, walBytes: 0, query: 'SELECT 1' },
  ];
  assert.deepEqual(statementDelta(before, after), { totalMs: 500, statements: [
    { query: share, calls: 20, totalMs: 400, meanMs: 20, dirtied: 4, walBytes: 200, share: 0.8 },
    { query: 'COMMIT', calls: 4, totalMs: 100, meanMs: 25, dirtied: 0, walBytes: 0, share: 0.2 }] });
  assert.deepEqual(statementDelta([], []), { totalMs: 0, statements: [] });
});

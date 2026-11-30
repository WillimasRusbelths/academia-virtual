import {expect,test} from 'vitest';
import {classesFixture} from '../support/classes.js';
import {financialFingerprint} from '../support/enrollment-maintenance.js';

test('el seed conserva tiempos monotónicos con reloj anterior y mantiene el guard real',async()=>{
  const f=await classesFixture();
  try{
    const before=await financialFingerprint(f.pool);
    // A future synthetic creation models a wall clock moving backwards without
    // changing PostgreSQL's clock, disabling triggers or touching product code.
    const at=(await f.pool.query("SELECT (clock_timestamp()+interval '1 day')::text AS at")).rows[0].at as string;
    for(const state of ['LIVE','FINISHED','CANCELLED'] as const){
      const group=await f.seedGroup(),created=await f.seedClass(state,group,f.teacher.userId,at);
      const row=(await f.pool.query(`SELECT state,"createdAt"=$2::timestamptz AS created,
        "updatedAt">="createdAt" AS updated,
        COALESCE("startedAt">="createdAt",true) AS started,
        COALESCE("finishedAt">="startedAt",true) AS finished,
        COALESCE("cancelledAt">="createdAt",true) AS cancelled
        FROM "ClassSession" WHERE id=$1`,[created.id,at])).rows[0];
      expect(row).toEqual({state,created:true,updated:true,started:true,finished:true,cancelled:true});
      await expect(f.pool.query('UPDATE "ClassSession" SET "updatedAt"=clock_timestamp() WHERE id=$1',[created.id])).rejects.toMatchObject({code:'23514'});
    }
    expect(await financialFingerprint(f.pool)).toBe(before);
  }finally{await f.cleanup();}
});

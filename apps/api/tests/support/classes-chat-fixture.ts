import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { PoolClient } from 'pg';
import { classesTemporalFixture } from './classes-temporal.js';
import { us1Http } from './us1-http.js';
import { financialFingerprint } from './enrollment-maintenance.js';
import { SecurityEvents } from '../../src/infrastructure/logging/security-events.js';

/** Synthetic facts, primary PostgreSQL, real composition. Fixture writes never
 * substitute a controller, authorization participant or notifier. */
export async function classesChatFixture(label:'sync'|'socket',options:{isolatedAdapter?:boolean}={}) {
  const f=await classesTemporalFixture();
  let http:Awaited<ReturnType<typeof us1Http>>|undefined,directory:string|undefined,logs:SecurityEvents|undefined;
  try {
    await f.set(f.confirmedAt+1n);const financial=await financialFingerprint(f.pool);
    directory=mkdtempSync(path.join(tmpdir(),`classes-${label}-`));logs=new SecurityEvents(directory);
    http=await us1Http({context:f,clock:f.clock,classSockets:!options.isolatedAdapter},f.environment.appOrigin,logs);
    const server=http;
    const request=(method:'GET'|'POST',route:string,body?:unknown,secret=f.student.secret,overrides:Record<string,string|undefined>={})=>{
      const headers:Record<string,string>=server.headers(secret);
      for(const [key,value]of Object.entries(overrides)){if(value===undefined)delete headers[key];else headers[key]=value;}
      return fetch(server.url+'/api/v1/classes'+route,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
    };
    async function transaction<T>(work:(client:PoolClient)=>Promise<T>) {
      const client=await f.pool.connect();
      try{await client.query('BEGIN');const result=await work(client);await client.query('COMMIT');return result;}
      catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
    }
    const sequence=async(client:PoolClient,classId:string)=>(await client.query<{seq:string}>(
      'UPDATE "ClassSession" SET "lastEventSeq"="lastEventSeq"+1 WHERE id=$1 RETURNING "lastEventSeq"::text AS seq',[classId])).rows[0].seq;
    return {
      f,http:server,request,
      async freshClass(){
        await f.set(f.confirmedAt+1n);
        await f.pool.query(`UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE "groupId"=$1 AND state='LIVE'`,[f.groupId]);
        return (await f.seedClass('LIVE',f.groupId)).id;
      },
      async hide(classId:string,messageId:string){return transaction(async client=>{
        const seq=await sequence(client,classId);
        await client.query(`UPDATE "ClassMessage" SET "hiddenAt"=clock_timestamp(),"hiddenBy"=$2,"hiddenEventSeq"=$3 WHERE id=$1 AND "classId"=$4`,[messageId,f.teacher.userId,seq,classId]);
        await client.query(`INSERT INTO "ClassChange" ("classId","eventSeq",type,"actorId","messageId","occurredAt") VALUES ($1,$2,'MESSAGE_HIDDEN',$3,$4,clock_timestamp())`,[classId,seq,f.teacher.userId,messageId]);
        return seq;
      });},
      async mute(classId:string,studentId:string){return transaction(async client=>{
        const seq=await sequence(client,classId);
        await client.query(`INSERT INTO "ClassStudentRestriction" ("classId","studentId",muted,revision,"updatedBy","updatedAt","lastEventSeq") VALUES ($1,$2,true,1,$3,clock_timestamp(),$4)`,[classId,studentId,f.teacher.userId,seq]);
        await client.query(`INSERT INTO "ClassChange" ("classId","eventSeq",type,"actorId","targetStudentId",revision,"occurredAt") VALUES ($1,$2,'STUDENT_MUTED',$3,$4,1,clock_timestamp())`,[classId,seq,f.teacher.userId,studentId]);
        return seq;
      });},
      async restore(){
        await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[f.groupId,f.teacher.userId]);
        await f.pool.query('UPDATE "Session" SET "revokedAt"=NULL WHERE id=$1',[f.student.sessionId]);
      },
      async cleanup(){
        let intact:boolean;
        try{intact=await financialFingerprint(f.pool)===financial;}
        finally{try{await server.close();}finally{try{await f.cleanup();}finally{logs?.onApplicationShutdown();if(directory&&path.dirname(directory)===tmpdir())rmSync(directory,{recursive:true,force:true});}}}
        if(!intact)throw new Error('Financial facts changed during the isolated chat contract.');
      },
    };
  }catch(error){try{await http?.close();}finally{await f.cleanup();logs?.onApplicationShutdown();if(directory&&path.dirname(directory)===tmpdir())rmSync(directory,{recursive:true,force:true});}throw error;}
}
export type ClassesChatFixture=Awaited<ReturnType<typeof classesChatFixture>>;

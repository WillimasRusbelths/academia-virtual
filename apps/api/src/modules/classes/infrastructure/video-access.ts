import type { ClassesTransaction, ClassesTransactionContext } from '../../../infrastructure/database/classes-transaction.js';
import type { ClassesVideo, ClassesVideoManagementStore } from '../application/ports.js';
import { ClassError } from '../public/errors.js';
import type { ClassVideoReferenceView } from '../public/classes.js';
import { videoInput } from '../domain/video-reference.js';
import { classCommandDigest, createClassCommandStore } from './command-store.js';

function utc(at:bigint) {
  let s=at/1000000n,f=at%1000000n;if(f<0n){s--;f+=1000000n;}
  return new Date(Number(s*1000n)).toISOString().replace(/\.\d{3}Z$/,'.'+f.toString().padStart(6,'0')+'Z');
}
export function createClassVideoAccess(c:ClassesTransactionContext):ClassesVideo {
  function bound(id:string,manage=false) {
    c.assertActive();
    if(manage&&c.actor.role==='STUDENT')throw new ClassError('FORBIDDEN');
    if(id!==c.classId||c.groups.length!==1||c.groups[0].state==='CANCELLED')throw new ClassError('NOT_FOUND');
  }
  async function reference(id:string):Promise<ClassVideoReferenceView> {
    bound(id,true);
    const row=await c.use(async()=> (await c.client.query<{videoId:string|null;revision:string;updatedAt:string}>(
      `SELECT "videoId",revision::text,to_char("updatedAt" AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "updatedAt" FROM "ClassVideoReference" WHERE "classId"=$1`,[id])).rows[0]);
    return Object.freeze({classId:id,provider:'YOUTUBE_DEMO',videoId:row?.videoId??null,revision:row?.revision??'0',updatedAt:row?.updatedAt??null});
  }
  return {
    reference,
    async setReference(id,input) {
      bound(id,true);if(c.mode!=='WRITE')throw new ClassError('FORBIDDEN');
      const v=videoInput(input),operation='VIDEO_REFERENCE_SET' as const;
      const payloadDigest=classCommandDigest({operation,classId:id,groupId:c.groups[0].groupId,...v});
      const ledger=createClassCommandStore(c),replay=await ledger.lookup(v.commandId,{operation,payloadDigest});
      if(replay)return {resource:await reference(id),command:replay.command};
      const state=await c.use(async()=> (await c.client.query<{state:string}>('SELECT state FROM "ClassSession" WHERE id=$1',[id])).rows[0]?.state);
      if(!['PREPARED','LIVE'].includes(state??''))throw new ClassError('CLASS_STATE_CONFLICT');
      const current=await reference(id);
      if(current.revision!==v.expectedRevision)throw new ClassError('CLASS_VERSION_CONFLICT');
      const changed=current.videoId!==v.videoId;
      let seq:string|null=null,revision=current.revision;
      if(changed) {
        if(BigInt(revision)===9223372036854775807n)throw new ClassError('CLASS_STATE_CONFLICT');
        revision=(BigInt(revision)+1n).toString();
        await c.use(async()=>{
          // Parent class UPDATE serializes references. Do not UPSERT: the
          // initial-revision INSERT trigger runs before conflict resolution.
          await c.client.query(current.revision==='0'?`INSERT INTO "ClassVideoReference" ("classId",provider,"videoId",revision,"updatedBy","updatedAt")
            VALUES ($1,'YOUTUBE_DEMO',$2,$3,$4,TIMESTAMPTZ 'epoch'+($5::text||' microseconds')::interval)`:
            `UPDATE "ClassVideoReference" SET "videoId"=$2,revision=$3,"updatedBy"=$4,"updatedAt"=TIMESTAMPTZ 'epoch'+($5::text||' microseconds')::interval WHERE "classId"=$1`,
          [id,v.videoId,revision,c.actor.userId,c.decision.at.toString()]);
          seq=(await c.client.query<{seq:string}>(`UPDATE "ClassSession" SET "lastEventSeq"="lastEventSeq"+1 WHERE id=$1 AND "lastEventSeq"<9223372036854775807 RETURNING "lastEventSeq"::text AS seq`,[id])).rows[0]?.seq??null;
          if(!seq)throw new ClassError('CLASS_STATE_CONFLICT');
          await c.client.query(`INSERT INTO "ClassChange" ("classId","eventSeq",type,"actorId",revision,"occurredAt") VALUES ($1,$2,'VIDEO_REFERENCE_CHANGED',$3,$4,TIMESTAMPTZ 'epoch'+($5::text||' microseconds')::interval)`,[id,seq,c.actor.userId,revision,c.decision.at.toString()]);
        });
      }
      const command=await ledger.append({commandId:v.commandId,operation,payloadDigest,result:changed?'APPLIED':'NO_CHANGE',appliedRevision:revision==='0'?null:revision,appliedEventSeq:seq});
      return {resource:await reference(id),command};
    },
    async access(id) {
      bound(id);
      const row=await c.use(async()=> (await c.client.query<{state:string;videoId:string|null;revision:string|null}>(`SELECT s.state,v."videoId",v.revision::text FROM "ClassSession" s LEFT JOIN "ClassVideoReference" v ON v."classId"=s.id WHERE s.id=$1`,[id])).rows[0]);
      if(!row||row.state==='CANCELLED')throw new ClassError('NOT_FOUND');
      if(row.state!=='LIVE')return {status:'CLASS_NOT_LIVE'};
      if(!row.videoId)return {status:'NOT_CONFIGURED'};
      return {status:'CONFIGURED',provider:'YOUTUBE_DEMO',videoId:row.videoId,revision:row.revision!,checkedAt:utc(c.decision.at),externalAccessLimited:true};
    },
  };
}
export function createClassesVideoStore(run:ClassesTransaction):ClassesVideoManagementStore {
  const permission=(actor:Parameters<ClassesVideoManagementStore['reference']>[0])=>actor.role==='ADMIN'?'classes:manage-all' as const:'classes:manage-own' as const;
  return {
    reference:(actor,id)=>run(actor,permission(actor),{kind:'CLASS',id},'READ',c=>createClassVideoAccess(c).reference(id)),
    setReference:(actor,id,input)=>run(actor,permission(actor),{kind:'CLASS',id},'WRITE',c=>createClassVideoAccess(c).setReference(id,input)),
  };
}

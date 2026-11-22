import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {hash} from 'argon2';
import {test,expect} from 'vitest';
import {identityDatabase} from '../support/identity-database.js';
import {sessionFixture} from '../support/session-fixture.js';
import {seedCommitment} from '../support/enrollment-maintenance.js';
import {ARGON2_PARAMETERS} from '../../src/modules/identity/infrastructure/credentials.js';

test('T080 prepara únicamente cuentas y grupo ficticios en laboratorio temporal',async()=>{
  expect(process.env.HUMAN_ISOLATED).toBe('1');
  const f=await identityDatabase('classes_human');
  try{
    expect((await f.database.pool.query("SELECT shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=current_database()")).rows[0].marker).toBe('classes-human-isolated');
    const accounts=[];
    for(const [role,label] of [['ADMIN','responsable'],['TEACHER','docente'],['STUDENT','alumno']] as const){
      const actor=await sessionFixture(f,role),password='Ensayo-'+randomBytes(12).toString('base64url')+'!',email=label+'.t080@example.test';
      await f.database.pool.query('UPDATE "User" SET name=$2,email=$3,"emailCanonical"=$3,"passwordHash"=$4 WHERE id=$1',[actor.userId,'Cuenta ficticia '+label,email,await hash(password,ARGON2_PARAMETERS)]);
      accounts.push({...actor,role,label,email,password});
    }
    const [admin,teacher,student]=accounts;
    await f.database.pool.query('UPDATE "SystemState" SET "bootstrapCompletedAt"=clock_timestamp(),"firstAdminUserId"=$1 WHERE id=1',[admin.userId]);
    const course=(await f.database.pool.query(`INSERT INTO "AcademicCourse"(name,description) VALUES('Curso de ensayo T080','Solo datos ficticios') RETURNING id`)).rows[0].id;
    const group=(await f.database.pool.query(`INSERT INTO "AcademicGroup"("courseId",name,capacity,"periodStart","periodEnd","teacherUserId") VALUES($1,'Grupo de ensayo T080',10,'2090-01-02','2090-03-31',$2) RETURNING id`,[course,teacher.userId])).rows[0].id;
    await seedCommitment({...f,courseId:course,groupId:group,student},'ENROLLED');
    expect((await f.database.pool.query('SELECT count(*) FROM "ClassSession"')).rows[0].count).toBe('0');
    writeFileSync('/recovery-private/human-target.json',JSON.stringify({schema:f.isolated.schema,groupId:group,courseId:course}),{mode:0o600,flag:'wx'});
    const lines=['ACCESO TEMPORAL T080 - SOLO DATOS FICTICIOS','Web: http://localhost:5173/clases','Usar perfiles o ventanas privadas separados.',''];
    for(const a of accounts)lines.push(a.label.toUpperCase(),a.email,a.password,'');
    writeFileSync('/recovery-private/acceso-t080.txt',lines.join('\n'),{mode:0o600,flag:'wx'});
  }finally{await f.database.close();}
},120000);

import { randomBytes,randomUUID } from 'node:crypto';
import { hash,argon2id } from 'argon2';
import type { ClassesFixture } from '../../../api/tests/support/classes.js';
import { seedCommitment } from '../../../api/tests/support/enrollment-maintenance.js';
export const longCourseName='Arquitectura de software y diseño de sistemas distribuidos para plataformas educativas';
/** Synthetic SQL facts only in classesFixture's fresh guarded schema. */
export async function preparePolishData(data:ClassesFixture){
  const {pool}=data;
  await pool.query('UPDATE "AcademicCourse" SET name=$1 WHERE id=$2',[longCourseName,data.courseId]);
  await pool.query('UPDATE "User" SET name=$1 WHERE id=$2',['Lucía de prueba',data.student.userId]);
  await pool.query('UPDATE "User" SET name=$1 WHERE id=$2',['Alumno sin matrículas',data.unEnrolledStudent.userId]);
  const titles=[
    'Sistemas digitales y fundamentos de electrónica para la resolución de problemas',
    'Programación orientada a objetos y buenas prácticas de desarrollo de software',
    'Diseño de bases de datos relacionales y administración de información',
    'Matemática aplicada a la ingeniería de sistemas y al análisis de algoritmos',
    'Arquitectura de software y diseño de sistemas distribuidos para plataformas educativas',
    longCourseName,
  ];
  for(const [index,title] of titles.entries()){
    const courseId=randomUUID(),groupId=randomUUID();
    await pool.query('INSERT INTO "AcademicCourse" (id,name,description) VALUES ($1,$2,$3)',[courseId,title,'Curso ficticio de revisión visual 006']);
    await pool.query(`INSERT INTO "AcademicGroup" (id,"courseId",name,"teacherUserId",capacity,"periodStart","periodEnd") VALUES ($1,$2,$3,$4,50,'2090-01-02','2090-03-31')`,[groupId,courseId,'Grupo '+(index+2)+' · edición de prueba',data.teacher.userId]);
    await seedCommitment({...data,courseId,groupId,student:data.student},index===4?'FINISHED':'ENROLLED',pool,String(100+index),{courseName:title,groupName:'Grupo '+(index+2)+' · edición de prueba'});
  }
  // One pending reservation in addition to the enrolled/historical facts.
  const pendingGroup=randomUUID(),pendingCourse=randomUUID();
  await pool.query('INSERT INTO "AcademicCourse" (id,name,description) VALUES ($1,$2,$3)',[pendingCourse,'Introducción a la inteligencia artificial y sus aplicaciones educativas','Curso ficticio']);
  await pool.query(`INSERT INTO "AcademicGroup" (id,"courseId",name,"teacherUserId",capacity,"periodStart","periodEnd") VALUES ($1,$2,'Grupo de reserva',$3,50,'2090-01-02','2090-03-31')`,[pendingGroup,pendingCourse,data.teacher.userId]);
  await seedCommitment({...data,courseId:pendingCourse,groupId:pendingGroup,student:data.student},'RESERVED',pool,'200',{courseName:'Introducción a la inteligencia artificial y sus aplicaciones educativas',groupName:'Grupo de reserva'});
  const password=randomBytes(24).toString('base64url'),passwordHash=await hash(password,{type:argon2id,memoryCost:19456,timeCost:2,parallelism:1});
  await pool.query('UPDATE "User" SET "passwordHash"=$1 WHERE id=ANY($2::uuid[])',[passwordHash,[data.student.userId,data.unEnrolledStudent.userId]]);
  const accounts=(await pool.query<{id:string;email:string}>('SELECT id,email FROM "User" WHERE id=ANY($1::uuid[])',[[data.student.userId,data.unEnrolledStudent.userId]])).rows;
  return {password,studentEmail:accounts.find(row=>row.id===data.student.userId)!.email,emptyEmail:accounts.find(row=>row.id===data.unEnrolledStudent.userId)!.email};
}

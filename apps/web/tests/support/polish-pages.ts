export interface PolishIds {courseId:string;groupId:string;classId:string;accountId:string;orderId:string;enrollmentId:string;incidentId:string}
export const publicPages=['/','/login','/registro','/verificar-correo','/establecer-contrasena','/recuperar','/restablecer'] as const;
export function polishPages(role:'STUDENT'|'TEACHER'|'ADMIN',ids:PolishIds):readonly string[]{
  const resources=['/materiales',`/materiales/grupos/${ids.groupId}`,'/clases',`/clases/grupos/${ids.groupId}`,`/clases/sesiones/${ids.classId}`];
  const catalog=['/oferta',`/oferta/cursos/${ids.courseId}`,`/oferta/cursos/${ids.courseId}/grupos/${ids.groupId}`];
  return ['/inicio','/perfil',...resources,...(role==='STUDENT'?[...catalog,'/reservar','/mis-ordenes',`/mis-ordenes/${ids.orderId}`,'/mis-matriculas',`/mis-matriculas/${ids.enrollmentId}`]:role==='TEACHER'?['/mis-grupos',`/mis-grupos/${ids.groupId}`]:[...catalog,'/admin/cuentas',`/admin/cuentas/${ids.accountId}`,'/admin/oferta',`/admin/oferta/cursos/${ids.courseId}`,`/admin/oferta/grupos/${ids.groupId}`,'/admin/precios','/admin/compromisos',`/admin/incidencias/${ids.incidentId}`])];
}

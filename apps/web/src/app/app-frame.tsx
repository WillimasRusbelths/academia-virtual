import type { ReactNode } from 'react';
import { AppLayout } from '../shared/ui/app-layout';
import { useSession } from './session';
import { useLocation } from './router';
import { navigationFor } from './navigation';
const roleLabels={STUDENT:'Alumno',TEACHER:'Docente',ADMIN:'Administrador'};
/** Navigation reflects confirmed identity; each destination owns its main and focus. */
export function AppFrame({children}:{children:ReactNode}){
  const session=useSession(),path=useLocation();
  if(!session.user||session.loading||session.error)return children;
  return <AppLayout name={session.user.name} roleLabel={roleLabels[session.user.role]} location={path} links={navigationFor(session.user.role,path)} onLogout={()=>void session.logout()}>{children}</AppLayout>;
}

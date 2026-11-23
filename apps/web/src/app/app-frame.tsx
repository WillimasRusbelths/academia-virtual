import type { ReactNode } from 'react';
import { AppLayout } from '../shared/ui/app-layout';
import { useSession } from './session';
import { useLocation } from './router';
import { navigationFor } from './navigation';
/** First visual reference is the student shell; other roles retain their home. */
export function AppFrame({children}:{children:ReactNode}){
  const session=useSession(),path=useLocation();
  if(path!=='/inicio'||!session.user||session.user.role!=='STUDENT'||session.loading||session.error)return children;
  return <AppLayout name={session.user.name} roleLabel="Alumno" location={path} links={navigationFor(session.user.role,path)} onLogout={()=>void session.logout()}>{children}</AppLayout>;
}

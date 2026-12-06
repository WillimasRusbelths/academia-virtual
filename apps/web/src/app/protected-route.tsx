import { useEffect } from 'react';
import type { ReactNode } from 'react';
import type { RouteAccess } from './router';
import { permitsRoute } from './router';
import { useSession } from './session';
import { Feedback } from '../shared/ui/feedback';
import { Page } from '../shared/ui/page';

/** Resguardo visual: la API revalida sesión, estado y permisos en cada operación. */
export function ProtectedRoute({children,access}:{readonly children:ReactNode;readonly access:RouteAccess}) {
  const {user,loading,error,refresh,logout,ensure}=useSession();
  // Una ruta protegida nunca queda esperando una sesión que nadie pidió.
  useEffect(()=>{if(!loading&&!error&&!user)ensure();},[loading,error,user,ensure]);
  if(loading||error||!user)return <Page title="Acceso">{error
    ?<>{user&&<p>El cierre de sesión no se confirmó. Puedes reintentarlo o volver a comprobar la sesión.</p>}<Feedback error={error} onRetry={()=>void(user?logout():refresh())}/>{user&&<button type="button" onClick={()=>void refresh()}>Volver a comprobar sesión</button>}</>
    :<p role="status">Consultando sesión…</p>}</Page>;
  if(!permitsRoute(user.role,access))return <Page title="Acceso no permitido">
    <p role="alert">No tienes permiso para esta acción.</p><a href="/inicio">Volver al inicio</a></Page>;
  return children;
}

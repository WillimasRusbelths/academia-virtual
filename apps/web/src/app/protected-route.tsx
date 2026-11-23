import type { ReactNode } from 'react';
import type { RouteAccess } from './router';
import { permitsRoute } from './router';
import { useSession } from './session';
import { Feedback } from '../shared/ui/feedback';

/** Resguardo visual: la API revalida sesión, estado y permisos en cada operación. */
export function ProtectedRoute({children,access}:{readonly children:ReactNode;readonly access:RouteAccess}) {
  const {user,loading,error,refresh,logout}=useSession();
  if(loading||error||!user)return <main><h1>Acceso</h1>{error
    ?<>{user&&<p>El cierre de sesión no se confirmó. Puedes reintentarlo o volver a comprobar la sesión.</p>}<Feedback error={error} onRetry={()=>void(user?logout():refresh())}/>{user&&<button type="button" onClick={()=>void refresh()}>Volver a comprobar sesión</button>}</>
    :<p role="status">Consultando sesión…</p>}</main>;
  if(!permitsRoute(user.role,access))return <main><h1>Acceso no permitido</h1>
    <p role="alert">No tienes permiso para esta acción.</p><a href="/inicio">Volver al inicio</a></main>;
  return children;
}

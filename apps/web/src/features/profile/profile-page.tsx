import { Page } from '../../shared/ui/page';
import type { UserView } from '../../shared/user-view';
import type { ApiFailure } from '../../shared/api-client';
import { Feedback } from '../../shared/ui/feedback';
import { Initials } from '../../shared/ui/initials';

const roles={STUDENT:'Alumno',TEACHER:'Docente',ADMIN:'Administrador'};
const statuses={ACTIVE:'Cuenta activa',DISABLED:'Cuenta desactivada'};
export function ProfilePage({user,loading,error,onLogout,onRefresh}:{readonly user:UserView|null;readonly loading:boolean;
  readonly error?:ApiFailure;readonly onLogout:()=>Promise<void>;readonly onRefresh:()=>Promise<void>}) {
  return <Page className="profile-page" eyebrow="MI CUENTA" title="Mi perfil">
    <nav aria-label="Navegación del perfil"><a href="/inicio">Inicio</a></nav>
    {loading&&<p role="status">Consultando sesión…</p>}
    {user&&<section className="av-profile" aria-label="Datos de tu cuenta">
      <div className="av-profile-cover" aria-hidden="true"/>
      <div className="av-profile-body"><Initials name={user.name}/>
        <dl className="profile-facts">
          <dt>Nombre</dt><dd>{user.name}</dd>
          <dt>Correo</dt><dd>{user.email}</dd>
          <dt>Rol</dt><dd><span className="av-badge av-badge-accent">{roles[user.role]}</span></dd>
          <dt>Estado</dt><dd><span className={'av-badge '+(user.status==='ACTIVE'?'av-badge-success':'av-badge-warning')}>{statuses[user.status]}</span></dd>
        </dl></div>
    </section>}
    <Feedback error={error} onRetry={()=>void(user?onLogout():onRefresh())}/>
  </Page>;
}

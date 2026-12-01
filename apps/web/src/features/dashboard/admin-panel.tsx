import { Page } from '../../shared/ui/page';
import type { AdminDestination } from './types';
import './dashboard.css';
export function AdminPanel({name,destinations}:{name:string;destinations:readonly AdminDestination[]}){
  return <Page title="Administración" eyebrow="GESTIÓN ACADÉMICA" description={`Hola, ${name}. Organiza las operaciones de la academia.`}><ul className="av-admin-destinations">{destinations.map(item=><li key={item.href}><h2><a href={item.href}>{item.label}</a></h2><p>{item.description}</p></li>)}</ul><p className="av-preview-note">El seguimiento de incidencias conserva su revisión. No confirma una resolución económica.</p></Page>;
}

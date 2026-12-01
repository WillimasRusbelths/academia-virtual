import type { UserView } from '../shared/user-view';
import type { LayoutLink } from '../shared/ui/app-layout';
export interface NavigationItem extends Omit<LayoutLink,'active'> {readonly roles:readonly UserView['role'][];readonly match:'exact'|'segment'}
const student=['STUDENT'] as const;
const all=['STUDENT','TEACHER','ADMIN'] as const;
const managers=['TEACHER','ADMIN'] as const;
export const navigationItems:readonly NavigationItem[]=[
  {label:'Inicio',href:'/inicio',icon:'home',roles:all,match:'exact'},
  {label:'Mis matrículas',href:'/mis-matriculas',icon:'courses',roles:student,match:'segment'},
  {label:'Mis clases',href:'/clases',icon:'video',roles:student,match:'segment'},
  {label:'Gestionar clases',href:'/clases',icon:'video',roles:managers,match:'segment'},
  {label:'Materiales',href:'/materiales',icon:'folder',roles:all,match:'segment'},
  {label:'Mis órdenes',href:'/mis-ordenes',icon:'orders',roles:student,match:'segment'},
  {label:'Explorar oferta',href:'/oferta',icon:'book',roles:['STUDENT','ADMIN'],match:'segment'},
  {label:'Reservar cursos',href:'/reservar',icon:'courses',roles:student,match:'exact'},
  {label:'Mis grupos',href:'/mis-grupos',icon:'courses',roles:['TEACHER'],match:'segment'},
  {label:'Cuentas',href:'/admin/cuentas',icon:'user',roles:['ADMIN'],match:'segment'},
  {label:'Oferta académica',href:'/admin/oferta',icon:'book',roles:['ADMIN'],match:'segment'},
  {label:'Precios',href:'/admin/precios',icon:'orders',roles:['ADMIN'],match:'exact'},
  {label:'Compromisos e incidencias',href:'/admin/compromisos',icon:'orders',roles:['ADMIN'],match:'segment'},
  {label:'Mi perfil',href:'/perfil',icon:'user',roles:all,match:'exact'},
];
export function navigationFor(role:UserView['role'],path:string):readonly LayoutLink[]{
  return navigationItems.filter(item=>item.roles.includes(role)).map(item=>({label:item.label,href:item.href,icon:item.icon,
    active:path===item.href||item.match==='segment'&&path.startsWith(item.href+'/')||item.href==='/admin/compromisos'&&path.startsWith('/admin/incidencias/')}));
}

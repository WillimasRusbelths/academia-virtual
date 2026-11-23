import type { UserView } from '../shared/user-view';
import type { LayoutLink } from '../shared/ui/app-layout';
export interface NavigationItem extends Omit<LayoutLink,'active'> {readonly roles:readonly UserView['role'][];readonly match:'exact'|'segment'}
const student=['STUDENT'] as const;
export const navigationItems:readonly NavigationItem[]=[
  {label:'Inicio',href:'/inicio',icon:'home',roles:student,match:'exact'},
  {label:'Mis matrículas',href:'/mis-matriculas',icon:'courses',roles:student,match:'segment'},
  {label:'Mis clases',href:'/clases',icon:'video',roles:student,match:'segment'},
  {label:'Materiales',href:'/materiales',icon:'folder',roles:student,match:'segment'},
  {label:'Mis órdenes',href:'/mis-ordenes',icon:'orders',roles:student,match:'segment'},
  {label:'Explorar oferta',href:'/oferta',icon:'book',roles:student,match:'segment'},
  {label:'Reservar cursos',href:'/reservar',icon:'courses',roles:student,match:'exact'},
  {label:'Mi perfil',href:'/perfil',icon:'user',roles:student,match:'exact'},
];
export function navigationFor(role:UserView['role'],path:string):readonly LayoutLink[]{
  return navigationItems.filter(item=>item.roles.includes(role)).map(item=>({label:item.label,href:item.href,icon:item.icon,
    active:path===item.href||item.match==='segment'&&path.startsWith(item.href+'/')}));
}

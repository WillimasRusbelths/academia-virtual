import type { AdminDestination } from '../features/dashboard/types';
export const adminDestinations:readonly AdminDestination[]=[
  {label:'Gestionar cuentas',href:'/admin/cuentas',description:'Crear cuentas y revisar roles, habilitación y acceso.'},
  {label:'Gestionar oferta',href:'/admin/oferta',description:'Revisar cursos, grupos, horarios, docentes y publicación.'},
  {label:'Gestionar precios',href:'/admin/precios',description:'Consultar y cambiar los precios de los cursos con su revisión actual.'},
  {label:'Compromisos e incidencias',href:'/admin/compromisos',description:'Consultar reservas y matrículas; registrar seguimiento de incidencias.'},
  {label:'Materiales',href:'/materiales',description:'Preparar, publicar y revisar los materiales de cada grupo.'},
  {label:'Gestionar clases',href:'/clases',description:'Preparar y gestionar sesiones, video y moderación por grupo.'},
];

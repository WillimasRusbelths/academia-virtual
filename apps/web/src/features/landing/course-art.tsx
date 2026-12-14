import type { Area } from './public-courses';

/** Íconos de línea por área para filtros, etiquetas y listas. */
const iconPaths:Record<Area,string>={
  MEDICINA:'M6 3v6a4 4 0 0 0 8 0V3M10 13v3a5 5 0 0 0 10 0v-2M20 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4',
  BIOLOGIA:'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6',
  QUIMICA:'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7 14h10',
  ANATOMIA:'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  ENFERMERIA:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  LABORATORIO:'M6 21h12M9 18h6M12 18v-3M9 3l4 7M7 5l2-2 4 7-2 2zM15 15a4 4 0 0 0-2-7',
};
export function AreaIcon({area}:{readonly area:Area}){
  return <svg className="lp-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={iconPaths[area]}/></svg>;
}


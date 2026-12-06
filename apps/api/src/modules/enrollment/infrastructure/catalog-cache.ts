import type { EnrollmentQueries } from '../application/queries.js';

type Clock=()=>number;
interface Entry<T> {readonly expiresAt:number;readonly value:Promise<T>}

/** Cache corta del catálogo de matrícula, compartida entre alumnos y entre admins.
 *
 * Solo envuelve lecturas cuyo resultado no depende de la cuenta (oferta paginada, vista
 * previa de una selección y resumen administrativo, este último con su propio permiso). El guard HTTP ya validó sesión, rol y permiso de esta
 * petición; aquí no se cachea nada propio de una cuenta (órdenes, solicitudes, matrículas).
 *
 * La disponibilidad mostrada puede tener hasta `ttlMs` de antigüedad y lo declara en
 * `evaluatedAt`. Nunca decide cupo: la reserva vuelve a contar bajo el lock del grupo.
 *
 * Peticiones simultáneas a la misma clave comparten una sola consulta. Un fallo no se
 * guarda: quien esperaba ese resultado repite la consulta con su propio actor. */
export function withCatalogCache(queries:EnrollmentQueries,ttlMs:number,now:Clock=Date.now,maxEntries=500):EnrollmentQueries {
  if(!Number.isInteger(ttlMs)||ttlMs<=0)return queries;
  const entries=new Map<string,Entry<unknown>>();
  function cached<T>(key:string,load:()=>Promise<T>):Promise<T>{
    const at=now(),hit=entries.get(key) as Entry<T>|undefined;
    if(hit&&hit.expiresAt>at)return hit.value.catch(()=>load());
    if(entries.size>=maxEntries){
      for(const [k,e] of entries)if(e.expiresAt<=at)entries.delete(k);
      // Aún llena: se descarta la entrada más antigua (orden de inserción del Map).
      if(entries.size>=maxEntries)entries.delete(entries.keys().next().value!);
    }
    const entry:Entry<T>={expiresAt:at+ttlMs,value:load()};
    entries.set(key,entry);
    entry.value.catch(()=>{if(entries.get(key)===entry)entries.delete(key);});
    return entry.value;
  }
  return {...queries,
    // Clave propia: solo llega aquí quien el guard autorizó con enrollment:read-all.
    adminSummary:actor=>cached('admin-summary',()=>queries.adminSummary(actor)),
    offerings:(actor,input)=>{
      // Validación de forma en la consulta real: solo claves exactas llegan a la cache.
      if(!input||typeof input!=='object'||Object.keys(input).some(k=>!['page','pageSize','q'].includes(k)))return queries.offerings(actor,input);
      return cached(`offerings:${JSON.stringify([input.page,input.pageSize,input.q??null])}`,()=>queries.offerings(actor,input));
    },
    preview:(actor,groupIds)=>{
      if(!Array.isArray(groupIds)||groupIds.some(id=>typeof id!=='string'))return queries.preview(actor,groupIds);
      return cached(`preview:${JSON.stringify(groupIds)}`,()=>queries.preview(actor,groupIds));
    },
  };
}

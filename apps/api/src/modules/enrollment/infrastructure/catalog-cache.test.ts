import { describe, expect, test, vi } from 'vitest';
import type { SessionActor } from '../../authorization/public/session.js';
import type { EnrollmentQueries } from '../application/queries.js';
import { withCatalogCache } from './catalog-cache.js';

const actor=(userId:string)=>({userId}) as unknown as SessionActor;
const a=actor('a'),b=actor('b');
function fake(){
  let n=0;
  const queries={
    offerings:vi.fn(async(who:SessionActor)=>({items:[],page:1,pageSize:50,total:++n,evaluatedAt:who.userId})),
    preview:vi.fn(async()=>({items:[],totalMinor:String(++n),evaluatedAt:'x'})),
    order:vi.fn(async()=>null),
  } as unknown as EnrollmentQueries;
  return queries;
}

describe('cache corta del catálogo de matrícula',()=>{
  test('ttl 0 devuelve las consultas originales sin envolver',()=>{
    const q=fake();expect(withCatalogCache(q,0)).toBe(q);
  });
  test('reutiliza la oferta dentro del ttl y la recalcula al vencer',async()=>{
    let now=1000;const q=fake(),c=withCatalogCache(q,2000,()=>now);
    const first=await c.offerings(a,{page:1,pageSize:50});
    expect(await c.offerings(b,{page:1,pageSize:50})).toBe(first);
    expect(q.offerings).toHaveBeenCalledTimes(1);
    now=3000;
    expect((await c.offerings(b,{page:1,pageSize:50})).total).toBe(2);
    expect(q.offerings).toHaveBeenCalledTimes(2);
  });
  test('claves distintas por página, tamaño, búsqueda y selección',async()=>{
    const q=fake(),c=withCatalogCache(q,2000,()=>0);
    await c.offerings(a,{page:1,pageSize:50});await c.offerings(a,{page:2,pageSize:50});
    await c.offerings(a,{page:1,pageSize:50,q:'mate'});await c.offerings(a,{page:1,pageSize:20});
    expect(q.offerings).toHaveBeenCalledTimes(4);
    await c.preview(a,['g1']);await c.preview(b,['g1']);await c.preview(a,['g2']);
    expect(q.preview).toHaveBeenCalledTimes(2);
  });
  test('peticiones simultáneas comparten una sola consulta',async()=>{
    const q=fake(),c=withCatalogCache(q,2000,()=>0);
    const results=await Promise.all(Array.from({length:20},(_,i)=>c.offerings(actor(String(i)),{page:1,pageSize:50})));
    expect(q.offerings).toHaveBeenCalledTimes(1);expect(new Set(results).size).toBe(1);
  });
  test('un fallo no se guarda y quien esperaba repite con su propio actor',async()=>{
    const q=fake(),c=withCatalogCache(q,2000,()=>0);
    vi.mocked(q.offerings).mockRejectedValueOnce(new Error('sesión revocada'));
    const [failed,waiter]=await Promise.allSettled([c.offerings(a,{page:1,pageSize:50}),c.offerings(b,{page:1,pageSize:50})]);
    expect(failed.status).toBe('rejected');
    expect(waiter).toMatchObject({status:'fulfilled',value:{evaluatedAt:'b'}});
    expect(vi.mocked(q.offerings).mock.calls.map(([who])=>who.userId)).toEqual(['a','b']);
    // El reintento del que esperaba es propio y no se guarda: la siguiente lectura consulta de nuevo.
    expect((await c.offerings(a,{page:1,pageSize:50})).evaluatedAt).toBe('a');
    expect(q.offerings).toHaveBeenCalledTimes(3);
  });
  test('entradas con forma inesperada y lecturas propias no pasan por la cache',async()=>{
    const q=fake(),c=withCatalogCache(q,2000,()=>0);
    const odd={page:1,pageSize:50,extra:true} as never;
    await c.offerings(a,odd);await c.offerings(a,odd);
    expect(q.offerings).toHaveBeenCalledTimes(2);
    await c.order(a,'o');await c.order(a,'o');
    expect(q.order).toHaveBeenCalledTimes(2);
  });
  test('respeta el máximo de entradas descartando la más antigua',async()=>{
    const q=fake(),c=withCatalogCache(q,2000,()=>0,2);
    await c.preview(a,['g1']);await c.preview(a,['g2']);await c.preview(a,['g3']);
    await c.preview(a,['g1']);
    expect(q.preview).toHaveBeenCalledTimes(4);
  });
});

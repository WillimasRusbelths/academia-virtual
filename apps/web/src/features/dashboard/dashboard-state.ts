import { ApiFailure } from '../../shared/api-client';
import type { PagePreview,ReadState,ViewScope } from './types';
/** Each section owns its request generation, cancellation and data. No cache. */
export function createPreview<T>(scope:ViewScope,read:(scope:ViewScope)=>Promise<PagePreview<T>>){
  let state:ReadState<T>={status:scope.signal.aborted?'SUSPENDED':'IDLE'},requestGeneration=scope.requestGeneration,controller:AbortController|undefined,disposed=false;
  const listeners=new Set<()=>void>();
  function update(next:ReadState<T>){state=Object.freeze(next);for(const listener of listeners)listener();}
  function suspend(){requestGeneration++;controller?.abort();update({status:'SUSPENDED'});}
  scope.signal.addEventListener('abort',suspend,{once:true});
  async function load(){
    if(disposed||scope.signal.aborted)return;
    controller?.abort();controller=new AbortController();const signal=controller.signal,generation=++requestGeneration;
    update({status:'LOADING'});
    try{
      const preview=await read({...scope,requestGeneration:generation,signal});
      if(disposed||scope.signal.aborted||signal.aborted||generation!==requestGeneration)return;
      if(preview.page!==1||preview.pageSize!==5||preview.items.length>5||!Number.isSafeInteger(preview.total)||preview.total<preview.items.length)throw new Error('Invalid preview');
      update({status:preview.items.length===0&&preview.total===0?'EMPTY':'READY',preview});
    }catch(error){
      if(!disposed&&!scope.signal.aborted&&!signal.aborted&&generation===requestGeneration)
        update({status:error instanceof ApiFailure&&['AUTH_REQUIRED','FORBIDDEN','NOT_FOUND'].includes(error.code)?'DENIED':'ERROR'});
    }
  }
  return {snapshot:()=>state,subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};},load,suspend,
    dispose(){if(disposed)return;disposed=true;requestGeneration++;controller?.abort();scope.signal.removeEventListener('abort',suspend);update({status:'DISPOSED'});listeners.clear();},
  };
}

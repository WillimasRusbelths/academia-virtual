import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync,writeFileSync } from 'node:fs';
import { monitorEventLoopDelay,performance } from 'node:perf_hooks';
import type { Pool,PoolClient } from 'pg';
import type { Request,Response,NextFunction } from 'express';

type Context={route:string;queries:number;queryMs:number;poolWaitMs:number};
type DiagnosticOptions={route?:(request:Request)=>string;queryClass?:(input:unknown)=>string;leaseClass?:(kinds:readonly string[])=>string};
type Lease={start:number;wait:number;route:string;queries:number;sqlMs:number;kinds:Set<string>};
function stats(values:number[]){
  values.sort((a,b)=>a-b);const p=(q:number)=>{const n=(values.length-1)*q,i=Math.floor(n);return values.length?values[i]!+(values[Math.ceil(n)]!-values[i]!)*(n-i):0;};
  return {count:values.length,total:values.reduce((a,b)=>a+b,0),p50:p(.5),p95:p(.95),p99:p(.99),max:values.at(-1)??0};
}
export function cpuStat(){return Object.fromEntries(readFileSync('/sys/fs/cgroup/cpu.stat','utf8').trim().split('\n').map(line=>{const [k,v]=line.split(' ');return [k,Number(v)];}));}
function queryClass(input:unknown){
  const text=typeof input==='string'?input:typeof input==='object'&&input!==null&&'text' in input?String(input.text):'';
  const verb=text.trim().split(/\s+/)[0]?.toUpperCase()??'OTHER';
  if(['BEGIN','COMMIT','ROLLBACK','SAVEPOINT','RELEASE'].includes(verb))return verb;
  if(/FOR UPDATE/.test(text)&&text.includes('locked_user'))return 'LOCK_BOTH';
  if(/FOR UPDATE/.test(text))return text.includes('FROM "User"')?'LOCK_USER':'LOCK_SESSION';
  if(text.includes('json_build_object'))return 'SESSION_SNAPSHOT';
  if(text.includes('"Session"'))return verb+'_SESSION';
  if(text.includes('"RateBucket"')||text.includes('"RateEvent"'))return verb+'_RATE';
  if(text.includes('"User"'))return verb+'_USER';
  return 'OTHER';
}
/** Solo ensayo: mide cliente pg y proceso; nunca conserva SQL, parámetros o identidades. */
export class Diagnostics {
  private scope=new AsyncLocalStorage<Context|undefined>();
  private clients=new WeakSet<PoolClient>();
  private leases=new WeakMap<PoolClient,Lease>();
  private values=new Map<string,number[]>();
  private tracing=false;
  private lag=monitorEventLoopDelay({resolution:20});
  private initialCpu=cpuStat();
  private initialUsage=process.cpuUsage();
  private initialWall=Date.now();
  private initialMonotonic=performance.now();
  private name:string;
  private onFailure:((event:{route:string;queryClass:string;code:string})=>void)|undefined;
  private options:DiagnosticOptions;
  constructor(name:string,onFailure?:(event:{route:string;queryClass:string;code:string})=>void,options:DiagnosticOptions={}){this.name=name;this.onFailure=onFailure;this.options=options;if(!/^[a-z0-9_-]+$/.test(name))throw new Error('Nombre diagnóstico inválido.');this.lag.enable();}
  private failed(ctx:Context|undefined,kind:string,error:unknown){
    const code=error&&typeof error==='object'&&'code' in error?String(error.code):'';
    this.onFailure?.({route:ctx?.route??'background',queryClass:kind,code:/^[0-9A-Z]{5}$/.test(code)?code:'SQL_ERROR'});
  }
  private add(key:string,value:number){let list=this.values.get(key);if(!list){list=[];this.values.set(key,list);}list.push(value);}
  private queryDone(ctx:Context|undefined,kind:string,start:number){const elapsed=performance.now()-start;this.add((ctx?.route??'background')+'/sql/'+kind,elapsed);if(ctx){ctx.queries++;ctx.queryMs+=elapsed;}}
  private wrapClient(client:PoolClient){
    if(this.clients.has(client))return;this.clients.add(client);const original=client.query;
    const current=()=>this.scope.getStore();
    const done=(ctx:Context|undefined,kind:string,start:number)=>{
      this.queryDone(ctx,kind,start);
      const lease=this.leases.get(client);
      if(lease){lease.queries++;lease.sqlMs+=performance.now()-start;lease.kinds.add(kind);}
    };
    const thisFailure=(ctx:Context|undefined,kind:string,error:unknown)=>this.failed(ctx,kind,error);
    const resume=(ctx:Context|undefined,cb:()=>unknown)=>this.scope.run(ctx,cb);
    let transaction:{start:number;route:string}|undefined;
    const classify=this.options.queryClass??queryClass;
    const transactionDone=(kind:string,start:number,ctx:Context|undefined)=>{
      if(kind==='BEGIN')transaction={start,route:ctx?.route??'background'};
      if((kind==='COMMIT'||kind==='ROLLBACK')&&transaction){
        this.add(transaction.route+'/transaction/'+kind,performance.now()-transaction.start);transaction=undefined;
      }
    };
    client.query=function(this:PoolClient,...args:unknown[]){
      const ctx=current(),start=performance.now(),kind=classify(args[0]);
      const last=args.length-1,cb=args[last];
      if(typeof cb==='function'){
        args[last]=(...values:unknown[])=>{done(ctx,kind,start);transactionDone(kind,start,ctx);if(values[0])thisFailure(ctx,kind,values[0]);return resume(ctx,()=>Reflect.apply(cb,undefined,values));};
        return Reflect.apply(original,this,args);
      }
      const result=Reflect.apply(original,this,args) as Promise<unknown>;
      return result.then(value=>{done(ctx,kind,start);transactionDone(kind,start,ctx);return value;},error=>{done(ctx,kind,start);transactionDone(kind,start,ctx);thisFailure(ctx,kind,error);throw error;});
    } as typeof client.query;
  }
  install(pool:Pool){
    this.tracing=true;
    const original=pool.connect,current=()=>this.scope.getStore(),resume=(ctx:Context|undefined,cb:()=>unknown)=>this.scope.run(ctx,cb);
    const acquired=(ctx:Context|undefined,start:number,client:PoolClient)=>{
      this.wrapClient(client);const elapsed=performance.now()-start;this.add((ctx?.route??'background')+'/pool',elapsed);if(ctx)ctx.poolWaitMs+=elapsed;
      if(!this.options.leaseClass)return;
      const lease:Lease={start:performance.now(),wait:elapsed,route:ctx?.route??'background',queries:0,sqlMs:0,kinds:new Set()};
      this.leases.set(client,lease);
      const release=client.release,diagnostic=this;
      client.release=function(...args:Parameters<PoolClient['release']>){
        if(diagnostic.leases.get(client)===lease){
          diagnostic.leases.delete(client);
          const phase=diagnostic.options.leaseClass!([...lease.kinds]);
          const key=lease.route+'/lease/'+phase+'/';
          diagnostic.add(key+'held',performance.now()-lease.start);diagnostic.add(key+'pool',lease.wait);
          diagnostic.add(key+'sql',lease.sqlMs);diagnostic.add(key+'queries',lease.queries);
        }
        return Reflect.apply(release,this,args);
      };
    };
    pool.connect=function(this:Pool,...args:unknown[]){
      const ctx=current(),start=performance.now();
      const cb=args[0];
      if(typeof cb==='function')return Reflect.apply(original,this,[(...values:unknown[])=>{
        if(values[1]){
          const client=values[1] as PoolClient;acquired(ctx,start,client);
          if(typeof values[2]==='function')values[2]=client.release;
        }
        return resume(ctx,()=>Reflect.apply(cb,undefined,values));
      }]);
      return (Reflect.apply(original,this,args) as Promise<PoolClient>).then(client=>{acquired(ctx,start,client);return client;});
    } as typeof pool.connect;
  }
  private context(route:string){return {route,queries:0,queryMs:0,poolWaitMs:0};}
  private finish(ctx:Context,start:number){
    this.add(ctx.route+'/wall',performance.now()-start);
    if(this.tracing)for(const [key,value] of Object.entries({queries:ctx.queries,sqlTotal:ctx.queryMs,poolTotal:ctx.poolWaitMs}))this.add(ctx.route+'/'+key,value);
  }
  middleware(request:Request,response:Response,next:NextFunction){
    const route=this.options.route?.(request)??(request.path==='/api/v1/me'?'me':request.path==='/api/v1/auth/login'?'login':request.path==='/api/v1/auth/logout'?'logout':'other');
    const ctx=this.context(route),start=performance.now();response.once('finish',()=>this.finish(ctx,start));this.scope.run(ctx,next);
  }
  async operation<T>(route:string,work:()=>Promise<T>){const ctx=this.context(route),start=performance.now();try{return await this.scope.run(ctx,work);}finally{this.finish(ctx,start);}}
  sample(){const lag={meanMs:Number.isFinite(this.lag.mean)?this.lag.mean/1e6:0,p99Ms:this.lag.percentile(99)/1e6,maxMs:this.lag.max/1e6};this.lag.reset();const wallMs=Date.now()-this.initialWall,monotonicMs=performance.now()-this.initialMonotonic;return {clock:{wallMs,monotonicMs,driftMs:wallMs-monotonicMs},lag,cpu:cpuStat(),usage:process.cpuUsage(this.initialUsage),eventLoopUtilization:performance.eventLoopUtilization()};}
  write(){this.lag.disable();const result={name:this.name,sqlTracing:this.tracing,initialCpu:this.initialCpu,final:this.sample(),metrics:Object.fromEntries([...this.values].map(([key,values])=>[key,stats(values)]))};writeFileSync('/load-private/'+this.name+'-diagnostics.json',JSON.stringify(result),{mode:0o600});return result;}
}

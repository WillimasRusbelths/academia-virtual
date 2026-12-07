// Compatible con Node y k6. Solo agregados numericos; ninguna respuesta o cuenta.
export function publicMetrics(data) {
  const names=['checks','http_reqs','http_req_failed','http_req_duration','iterations','vus','vus_max',
    'users_authenticated','users_confirmed','idempotent_replays','unexpected_errors','login_ms','read_ms','admission_ms','confirmation_ms'];
  return Object.fromEntries(names.filter(name=>data.metrics?.[name]).map(name=>{
    const metric=data.metrics[name];
    return [name,{values:Object.fromEntries(Object.entries(metric.values??{}).filter(([,v])=>typeof v==='number'&&Number.isFinite(v))),
      thresholds:Object.fromEntries(Object.entries(metric.thresholds??{}).map(([key,v])=>[key,{ok:v.ok===true}]))}];
  }));
}
export function resourcePeaks(samples){
  const bytes=text=>{
    const match=/^([0-9]+(?:\.[0-9]+)?)\s*(B|KiB|MiB|GiB)$/.exec(text.trim());
    if(!match)throw new Error('Muestra de memoria no reconocida.');
    return Number(match[1])*({B:1,KiB:1024,MiB:1048576,GiB:1073741824})[match[2]];
  };
  const parsed=samples.map(s=>{
    const cpu=Number(String(s.cpu).replace('%','')),parts=String(s.memory).split('/');
    if(!Number.isFinite(cpu)||parts.length!==2)throw new Error('Muestra de recursos invalida.');
    const memory=bytes(parts[0]),limit=bytes(parts[1]);
    if(limit<=0)throw new Error('Limite de memoria ausente.');
    return {cpu,memory,ratio:memory/limit};
  });
  return {samples:parsed.length,cpuMaxPercent:parsed.length?Math.max(...parsed.map(s=>s.cpu)):null,
    memoryMaxBytes:parsed.length?Math.max(...parsed.map(s=>s.memory)):null,
    memoryMaxRatio:parsed.length?Math.max(...parsed.map(s=>s.ratio)):null};
}
/** Salud del generador solo con muestras de ejecucion: el arranque de k6 (creacion de VUs, sin
 * trafico) puede saturar la CPU un instante sin afectar ninguna medicion. Se informa aparte. */
export const GENERATOR_LIMITS=Object.freeze({cpuMaxPercent:180,memoryMaxRatio:0.9,minSamples:3});
export function generatorHealth(samples){
  if(samples.some(s=>s.phase!==undefined&&!['init','run'].includes(s.phase)))throw new Error('Fase de muestra invalida.');
  // Muestras sin fase (formato anterior) cuentan como ejecucion: nunca se excluyen en silencio.
  const warmup=resourcePeaks(samples.filter(s=>s.phase==='init')),running=resourcePeaks(samples.filter(s=>s.phase!=='init'));
  const healthy=running.samples>=GENERATOR_LIMITS.minSamples&&running.cpuMaxPercent<GENERATOR_LIMITS.cpuMaxPercent
    &&running.memoryMaxRatio<GENERATOR_LIMITS.memoryMaxRatio&&(warmup.memoryMaxRatio??0)<GENERATOR_LIMITS.memoryMaxRatio;
  return {healthy,generator:{...running,warmupSamples:warmup.samples,warmupCpuMaxPercent:warmup.cpuMaxPercent,warmupMemoryMaxRatio:warmup.memoryMaxRatio}};
}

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

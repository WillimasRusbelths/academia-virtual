param([ValidateSet(2,50,100)][int]$Users=2,
  [ValidateSet('baseline','pg2')][string]$ResourceExperiment='baseline')
. (Join-Path $PSScriptRoot '../../ops/recovery/common.ps1')
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$project='enrollment-load-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$directory=Join-Path $repo ('.cache/'+$project)
$results=Join-Path $repo ('load-test-results/enrollment/'+$project)
$null=New-Item -ItemType Directory -Path $directory
$null=New-Item -ItemType Directory -Path $results
$acl=Get-Acl -LiteralPath $directory
$acl.SetAccessRuleProtection($true,$false)
$acl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule([Security.Principal.WindowsIdentity]::GetCurrent().User,'FullControl','ContainerInherit,ObjectInherit','None','Allow')))
Set-Acl -LiteralPath $directory -AclObject $acl
$lines=foreach($name in @('POSTGRES_PASSWORD','PROBE_OWNER_PASSWORD','PROBE_RUNTIME_PASSWORD','TEST_MAIL_PAYLOAD_KEY','TEST_RATE_HMAC_KEY')){
  $format=if($name.EndsWith('KEY')){'base64'}else{'base64url'}
  $value=& node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString(process.argv[1]))" $format
  if($LASTEXITCODE -ne 0){throw 'No se generaron secretos.'};$name+'='+$value
}
$lines+= 'LOAD_USERS='+$Users
$subnet=& node (Join-Path $PSScriptRoot 'select-subnet.mjs')
if($LASTEXITCODE -ne 0 -or $subnet -notmatch '^10\.252\.\d+\.\d+/28$'){throw 'No se pudo seleccionar subred libre.'}
$lines+='LOAD_SUBNET='+$subnet
$envFile=Join-Path $directory 'private.env'
[IO.File]::WriteAllLines($envFile,$lines,[Text.UTF8Encoding]::new($false))
$composeFile=Join-Path $PSScriptRoot 'compose.yml'
$dc=@('compose','--project-name',$project,'--env-file',$envFile,'-f',$composeFile)
$composeFiles=@($composeFile)
if($ResourceExperiment -eq 'pg2'){
  $override=Join-Path $PSScriptRoot 'compose.pg2.yml'
  if(-not (Test-Path -LiteralPath $override -PathType Leaf)){throw 'Falta el override de recursos; no iniciar servicios.'}
  $dc+=@('-f',$override);$composeFiles+=@($override)
}
[IO.File]::WriteAllText((Join-Path $directory 'context.json'),(@{project=$project;directory=$directory;results=$results;envFile=$envFile;composeFile=$composeFile;composeFiles=$composeFiles;users=$Users;resourceExperiment=$ResourceExperiment}|ConvertTo-Json),[Text.UTF8Encoding]::new($false))
$generatorId=$null;$apiId=$null;$k6Exit=$null;$invariantsExit=$null;$failure=$null
function Save-Host([string]$Name) {
  $os=Get-CimInstance Win32_OperatingSystem
  $hostData=@{at=[DateTimeOffset]::UtcNow.ToString('o');freeMemoryBytes=[long]$os.FreePhysicalMemory*1024;totalMemoryBytes=[long]$os.TotalVisibleMemorySize*1024;
    docker=(Invoke-RecoveryDocker @('info','--format','{{json .}}')|ConvertFrom-Json|Select-Object ServerVersion,NCPU,MemTotal)}
  [IO.File]::WriteAllText((Join-Path $results $Name),($hostData|ConvertTo-Json -Depth 4),[Text.UTF8Encoding]::new($false))
  if($hostData.freeMemoryBytes -lt 256MB){throw 'Memoria libre del host inferior a 256 MiB.'}
}
try {
  Save-Host 'host-before.json'
  Write-Output ('Proyecto aislado '+$project+'; usuarios='+$Users)
  $null=Invoke-RecoveryDocker ($dc+@('up','-d','--wait','db','mailpit'))
  $null=Invoke-RecoveryDocker ($dc+@('run','--rm','--no-deps','--user','root','runner','-c','mkdir -p /load-private && chown node:node /load-private && chmod 700 /load-private'))
  $ErrorActionPreference='Continue'
  & docker @dc run --rm --no-deps runner -c 'npm run build --workspace apps/api && npm run db:migrate:deploy --workspace apps/api && node load-tests/enrollment/prepare.mjs' *> (Join-Path $directory 'preparation.log')
  $buildExit=$LASTEXITCODE
  $ErrorActionPreference='Stop'
  if($buildExit -ne 0){throw 'Preparación falló; revisar preparation.log privado.'}
  $null=Invoke-RecoveryDocker ($dc+@('up','-d','--wait','api'))
  $apiId=(Invoke-RecoveryDocker ($dc+@('ps','-q','api'))).Trim()
  $resourceIds=(Invoke-RecoveryDocker ($dc+@('ps','-q','api','db'))).Split("`n")|ForEach-Object{$_.Trim()}|Where-Object{$_}
  $resourceData=foreach($resourceId in $resourceIds){Invoke-RecoveryDocker @('inspect','--format','{{json .HostConfig.NanoCpus}} {{json .HostConfig.Memory}}',$resourceId)}
  [IO.File]::WriteAllText((Join-Path $results 'resources.txt'),($resourceData -join "`n"),[Text.UTF8Encoding]::new($false))
  $version=Invoke-RecoveryDocker ($dc+@('run','--rm','--no-deps','generator','version'))
  [IO.File]::WriteAllText((Join-Path $results 'k6-version.txt'),$version,[Text.UTF8Encoding]::new($false))
  $generatorId=(Invoke-RecoveryDocker ($dc+@('run','-d','--no-deps','generator','run','/scripts/scenario.js'))).Split("`n")[-1].Trim()
  $started=[DateTimeOffset]::UtcNow
  while($true){
    $state=Invoke-RecoveryDocker @('inspect','--format','{{json .State}}',$generatorId)|ConvertFrom-Json
    if(-not $state.Running){$k6Exit=$state.ExitCode;break}
    if(([DateTimeOffset]::UtcNow-$started).TotalSeconds -gt 150){throw 'Tiempo máximo del diagnóstico excedido.'}
    $apiState=Invoke-RecoveryDocker @('inspect','--format','{{json .State}}',$apiId)|ConvertFrom-Json
    if($apiState.OOMKilled -or -not $apiState.Running){throw 'API detenida o sin memoria.'}
    $null=Invoke-RecoveryDocker @('exec',$apiId,'node','-e',"const f=require('fs');if(f.existsSync('/load-private/stop.json')||!f.existsSync('/load-private/server.jsonl')||Date.now()-f.statSync('/load-private/server.jsonl').mtimeMs>15000)process.exit(1)")
    $stats=Invoke-RecoveryDocker ($dc+@('ps','-q','db','api'))
    $ids=@($stats.Split("`n")|ForEach-Object{$_.Trim()}|Where-Object{$_})+@($generatorId)
    $snapshot=Invoke-RecoveryDocker (@('stats','--no-stream','--format','{{json .}}')+$ids)
    [IO.File]::AppendAllText((Join-Path $results 'docker-stats.jsonl'),(($snapshot.Split("`n")|ForEach-Object{
      @{at=[DateTimeOffset]::UtcNow.ToString('o');stats=($_|ConvertFrom-Json)}|ConvertTo-Json -Compress
    }) -join "`n")+"`n",[Text.UTF8Encoding]::new($false))
    if(([long](Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory*1024) -lt 256MB){throw 'Margen de RAM host inferior a 256 MiB.'}
    Start-Sleep -Seconds 2
  }
  $logs=Invoke-RecoveryDocker @('logs',$generatorId)
  [IO.File]::WriteAllText((Join-Path $directory 'k6.log'),$logs,[Text.UTF8Encoding]::new($false))
} catch { $failure=$_.Exception.Message;Write-Output ('Diagnóstico interrumpido: '+$failure) }
finally {
  # up --wait can fail during compilation before apiId is assigned.
  # Recover only this isolated project's container so it is still stopped.
  if(-not $apiId){
    $existingApi=Invoke-RecoveryDocker ($dc+@('ps','-a','-q','api'))
    if($existingApi -match '^[a-f0-9]{12,64}$'){$apiId=$existingApi.Trim()}
  }
  if($generatorId){$null=Invoke-RecoveryDocker @('stop','--time','5',$generatorId)}
  if($apiId){$null=Invoke-RecoveryDocker ($dc+@('stop','--timeout','15','api'))}
  # Con el escritor detenido, SQL refleja el estado final y no una foto móvil.
  if($apiId){
    $ErrorActionPreference='Continue'
    & docker @dc run --rm --no-deps runner -c 'node load-tests/enrollment/verify.mjs' *> (Join-Path $directory 'verify.log')
    $invariantsExit=$LASTEXITCODE
    $ErrorActionPreference='Stop'
  }
  $archive=Join-Path $directory 'results.tar'
  $ErrorActionPreference='Continue'
  & docker @dc run --rm --no-deps --entrypoint sh generator -c 'tar cf /load-private/results.tar -C /load-private k6-summary.json server.jsonl settings.json enrollment-diagnostics.json invariants.json stop.json failures.jsonl 2>/dev/null; exit 0' *> $null
  # Exporta solo artefactos agregados; nunca fixtures.json ni secretos.
  if($apiId){& docker cp ($apiId+':/load-private/results.tar') $archive *> $null}
  if(Test-Path -LiteralPath $archive){& tar -xf $archive -C $results}
  $ErrorActionPreference='Stop'
  try{Save-Host 'host-after.json'}catch{if(-not $failure){$failure=$_.Exception.Message}}
  $null=Invoke-RecoveryDocker ($dc+@('stop','--timeout','10','db','mailpit'))
  $metadata=@{at=[DateTimeOffset]::UtcNow.ToString('o');project=$project;users=$Users;k6Exit=$k6Exit;invariantsExit=$invariantsExit;failure=$failure;subnet=$subnet;resourceExperiment=$ResourceExperiment;
    gitHead=(& git -C $repo rev-parse HEAD);dirty=$true;sharedHost=$true;scope='Reserva local sin pagos; no demuestra 2500 matrícula ni 500 clases'}
  [IO.File]::WriteAllText((Join-Path $results 'run.json'),($metadata|ConvertTo-Json),[Text.UTF8Encoding]::new($false))
  & node (Join-Path $PSScriptRoot 'summarize.mjs') $results
  Write-Output ('Resultados agregados: '+$results)
}
if($failure -or $k6Exit -ne 0 -or $invariantsExit -ne 0){exit 1}

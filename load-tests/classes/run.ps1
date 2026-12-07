param([ValidateSet(10,50,100,250,500)][int]$Users=10,
  [ValidateRange(0,10)][int]$SendersPerClass=5,
  # estres: chat continuo (~60 mensajes/min por aula, 150 s). realista: ~5/min por aula, 3 min de llegada y 5 sostenidos.
  [ValidateSet('estres','realista')][string]$Scenario='estres')
# En realista escriben 10 de cada 50 alumnos; -SendersPerClass solo aplica a estres.
if($Scenario -eq 'realista'){$SendersPerClass=10}
# Carga local de clases en vivo: ceil(Users/50) clases LIVE de 50 alumnos.
# Cada emisor escribe un mensaje cada ~5 s; todos sondean cada 5 s y reaccionan a avisos.
. (Join-Path $PSScriptRoot '../../ops/recovery/common.ps1')
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$project='classes-load-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$directory=Join-Path $repo ('.cache/'+$project)
$results=Join-Path $repo ('load-test-results/classes/'+$project)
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
# URLs de conexión con las contraseñas efímeras recién generadas; solo viven en private.env.
$secret=@{};foreach($line in $lines){$k,$v=$line.Split('=',2);$secret[$k]=$v}
$lines+='LOAD_DATABASE_URL=postgresql://academia_v00_runtime:'+$secret['PROBE_RUNTIME_PASSWORD']+'@db:5432/academia_v00_test?schema=t_load_classes'
$lines+='LOAD_MIGRATION_DATABASE_URL=postgresql://academia_v00_owner:'+$secret['PROBE_OWNER_PASSWORD']+'@db:5432/academia_v00_test?schema=t_load_classes'
$lines+='LOAD_USERS='+$Users
$lines+='LOAD_SENDERS='+$SendersPerClass
$lines+='LOAD_SCENARIO='+$Scenario
$subnet=& node (Join-Path $PSScriptRoot '../enrollment/select-subnet.mjs')
if($LASTEXITCODE -ne 0 -or $subnet -notmatch '^10\.252\.\d+\.\d+/28$'){throw 'No se pudo seleccionar subred libre.'}
$lines+='LOAD_SUBNET='+$subnet
$envFile=Join-Path $directory 'private.env'
[IO.File]::WriteAllLines($envFile,$lines,[Text.UTF8Encoding]::new($false))
$dc=@('compose','--project-name',$project,'--env-file',$envFile,'-f',(Join-Path $PSScriptRoot 'compose.yml'))
$generatorId=$null;$apiId=$null;$k6Exit=$null;$failure=$null
try {
  Write-Output ('Proyecto aislado '+$project+'; escenario='+$Scenario+'; usuarios='+$Users+'; emisores por clase='+$SendersPerClass)
  $null=Invoke-RecoveryDocker ($dc+@('up','-d','--wait','db','mailpit'))
  $null=Invoke-RecoveryDocker ($dc+@('run','--rm','--no-deps','--user','root','runner','-c','mkdir -p /load-private && chown node:node /load-private && chmod 700 /load-private'))
  $ErrorActionPreference='Continue'
  & docker @dc run --rm --no-deps runner -c 'npm run build --workspace apps/api && npm run db:migrate:deploy --workspace apps/api && node load-tests/classes/prepare.mjs' *> (Join-Path $directory 'preparation.log')
  $buildExit=$LASTEXITCODE
  $ErrorActionPreference='Stop'
  if($buildExit -ne 0){throw 'Preparación falló; revisar preparation.log privado.'}
  $null=Invoke-RecoveryDocker ($dc+@('up','-d','--wait','api'))
  $apiId=(Invoke-RecoveryDocker ($dc+@('ps','-q','api'))).Trim()
  $version=Invoke-RecoveryDocker ($dc+@('run','--rm','--no-deps','generator','version'))
  [IO.File]::WriteAllText((Join-Path $results 'k6-version.txt'),$version,[Text.UTF8Encoding]::new($false))
  $generatorId=(Invoke-RecoveryDocker ($dc+@('run','-d','--no-deps','generator','run','/scripts/scenario.js'))).Split("`n")[-1].Trim()
  $started=[DateTimeOffset]::UtcNow
  while($true){
    $state=Invoke-RecoveryDocker @('inspect','--format','{{json .State}}',$generatorId)|ConvertFrom-Json
    if(-not $state.Running){$k6Exit=$state.ExitCode;break}
    if(([DateTimeOffset]::UtcNow-$started).TotalSeconds -gt $(if($Scenario -eq 'realista'){600}else{330})){throw 'Tiempo máximo de la prueba excedido.'}
    $apiState=Invoke-RecoveryDocker @('inspect','--format','{{json .State}}',$apiId)|ConvertFrom-Json
    if($apiState.OOMKilled -or -not $apiState.Running){throw 'API detenida o sin memoria.'}
    $ids=@((Invoke-RecoveryDocker ($dc+@('ps','-q','db','api'))).Split("`n")|ForEach-Object{$_.Trim()}|Where-Object{$_})+@($generatorId)
    $snapshot=Invoke-RecoveryDocker (@('stats','--no-stream','--format','{{json .}}')+$ids)
    [IO.File]::AppendAllText((Join-Path $results 'docker-stats.jsonl'),(($snapshot.Split("`n")|ForEach-Object{
      @{at=[DateTimeOffset]::UtcNow.ToString('o');stats=($_|ConvertFrom-Json)}|ConvertTo-Json -Compress
    }) -join "`n")+"`n",[Text.UTF8Encoding]::new($false))
    if(([long](Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory*1024) -lt 256MB){throw 'Margen de RAM host inferior a 256 MiB.'}
    Start-Sleep -Seconds 2
  }
  $logs=Invoke-RecoveryDocker @('logs',$generatorId)
  [IO.File]::WriteAllText((Join-Path $directory 'k6.log'),$logs,[Text.UTF8Encoding]::new($false))
} catch { $failure=$_.Exception.Message;Write-Output ('Prueba interrumpida: '+$failure) }
finally {
  if(-not $apiId){
    $existingApi=Invoke-RecoveryDocker ($dc+@('ps','-a','-q','api'))
    if($existingApi -match '^[a-f0-9]{12,64}$'){$apiId=$existingApi.Trim()}
  }
  if($generatorId){$null=Invoke-RecoveryDocker @('stop','--time','5',$generatorId)}
  if($apiId){$null=Invoke-RecoveryDocker ($dc+@('stop','--timeout','15','api'))}
  $archive=Join-Path $directory 'results.tar'
  $ErrorActionPreference='Continue'
  & docker @dc run --rm --no-deps --entrypoint sh generator -c 'tar cf /load-private/results.tar -C /load-private k6-summary.json server.jsonl settings.json statements.json 2>/dev/null; exit 0' *> $null
  # Exporta solo artefactos agregados; nunca fixtures.json ni secretos.
  if($apiId){& docker cp ($apiId+':/load-private/results.tar') $archive *> $null}
  if(Test-Path -LiteralPath $archive){& tar -xf $archive -C $results}
  $ErrorActionPreference='Stop'
  $null=Invoke-RecoveryDocker ($dc+@('down','--volumes','--timeout','10'))
  $metadata=@{at=[DateTimeOffset]::UtcNow.ToString('o');project=$project;scenario=$Scenario;users=$Users;sendersPerClass=$SendersPerClass;liveClasses=[math]::Ceiling($Users/50);
    k6Exit=$k6Exit;failure=$failure;gitHead=(& git -C $repo rev-parse HEAD);dirty=$true;sharedHost=$true;
    scope='Clases en vivo locales: socket de avisos + delta HTTP + envío; sin video'}
  [IO.File]::WriteAllText((Join-Path $results 'run.json'),($metadata|ConvertTo-Json),[Text.UTF8Encoding]::new($false))
  & node (Join-Path $PSScriptRoot 'summarize.mjs') $results
  Write-Output ('Resultados agregados: '+$results)
}
if($failure -or $k6Exit -ne 0){exit 1}

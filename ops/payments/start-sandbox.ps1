param([switch]$SkipBuild, [switch]$Stop)
$ErrorActionPreference = 'Stop'
$repository = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$privateDirectory = Join-Path $repository '.cache/mercadopago-demo'
$privateEnv = Join-Path $privateDirectory 'private.env'
New-Item -ItemType Directory -Force -Path $privateDirectory | Out-Null
if (-not (Test-Path -LiteralPath $privateEnv)) {
    $lines = @('WEB_PORT=5175', 'API_PORT=3005', 'POSTGRES_PORT=55435', 'MAILPIT_SMTP_PORT=11035', 'MAILPIT_HTTP_PORT=18035')
    foreach ($name in @('POSTGRES_PASSWORD','ACADEMIA_OWNER_PASSWORD','ACADEMIA_RUNTIME_PASSWORD','PROBE_OWNER_PASSWORD','PROBE_RUNTIME_PASSWORD')) {
        $bytes = New-Object byte[] 32
        [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
        $lines += $name + '=' + ([BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant())
    }
    foreach ($name in @('MAIL_PAYLOAD_KEY','RATE_HMAC_KEY','TEST_MAIL_PAYLOAD_KEY','TEST_RATE_HMAC_KEY')) {
        $bytes = New-Object byte[] 32
        [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
        $lines += $name + '=' + [Convert]::ToBase64String($bytes)
    }
    [IO.File]::WriteAllLines($privateEnv, $lines)
}
$composeArguments = @('compose','--project-name','academia-mercadopago','--env-file',$privateEnv,
    '-f',(Join-Path $repository 'compose.yml'),'-f',(Join-Path $repository 'ops/payments/compose.sandbox.yml'))
if (Test-Path -LiteralPath (Join-Path $repository '.cache/docker/npm-ca.crt')) {
    $composeArguments += @('-f',(Join-Path $repository 'ops/payments/compose.sandbox-ca.yml'))
}
function Invoke-Compose {
    param([string[]]$CommandArguments)
    & docker @composeArguments @CommandArguments
    if ($LASTEXITCODE -ne 0) { throw 'No se completo el paso de Docker. Se conservan datos y claves locales.' }
}
Push-Location $repository
try {
    if ($Stop) { Invoke-Compose -CommandArguments @('stop'); return }
    & node --use-system-ca ops/payments/configure-mercadopago.mjs
    if ($LASTEXITCODE -ne 0) { throw 'No se verifico la cuenta de prueba.' }
    Invoke-Compose -CommandArguments @('config','--quiet')
    if (-not $SkipBuild) { Invoke-Compose -CommandArguments @('build','api') }
    Invoke-Compose -CommandArguments @('up','-d','--no-build','--wait','db','mailpit')
    Invoke-Compose -CommandArguments @('run','--rm','--no-deps','--user','root','api','chown','node:node','/mp-private')
    Invoke-Compose -CommandArguments @('run','--rm','--no-deps','api','npm','run','db:migrate:deploy','--workspace','@academia/api')
    Invoke-Compose -CommandArguments @('run','--rm','--no-deps','api','node','ops/payments/prepare-demo.mjs')
    Invoke-Compose -CommandArguments @('up','-d','--no-build','--wait','api','web')
    Invoke-Compose -CommandArguments @('cp','api:/mp-private/access.json',(Join-Path $privateDirectory 'access.json'))
    & node ops/payments/export-access.mjs
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo preparar la guia privada de accesos.' }
    Write-Host 'Web: http://localhost:5175/login'
    Write-Host 'Swagger: http://localhost:5175/api/docs/'
    Write-Host ('Accesos ficticios privados: ' + (Join-Path $privateDirectory 'accesos.txt'))
} finally { Pop-Location }

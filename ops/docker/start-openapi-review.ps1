param(
    [switch]$SkipBuild,
    [switch]$Stop
)
$ErrorActionPreference = 'Stop'
$repository = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$descriptorPath = Join-Path $repository '.cache/classes-7d5d7fa3895f/preview-harness.json'
if (-not (Test-Path -LiteralPath $descriptorPath)) {
    throw 'No existe el descriptor privado de la revision Indigo. Consultar docs/api/README.md para un entorno nuevo; no sustituir los datos existentes.'
}
$descriptor = Get-Content -LiteralPath $descriptorPath -Raw | ConvertFrom-Json
$composeArguments = @($descriptor.composeArgs) + @('-f', (Join-Path $repository 'ops/docker/compose.openapi-review.yml'))
Push-Location $repository
try {
    if ($Stop) {
        & docker @composeArguments stop --timeout 10
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo detener la revision.' }
        return
    }
    & docker @composeArguments config --quiet
    if ($LASTEXITCODE -ne 0) { throw 'La configuracion no es valida. Comprobar Docker Desktop y el descriptor privado.' }
    if (-not $SkipBuild) {
        & docker @composeArguments build api
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo construir la API. Se conservan los datos existentes.' }
    }
    & docker @composeArguments up -d --no-build --wait db mailpit api
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo iniciar la revision. Revisar logs y si otro proyecto ocupa el puerto 5173.' }
    # Reload Vite's mounted proxy configuration as well as current UI sources.
    & docker @composeArguments up -d --no-build --no-deps --force-recreate --wait web
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo iniciar la web. Comprobar si otro proyecto ocupa el puerto 5173.' }
    Write-Host 'Web:     http://localhost:5173/login'
    Write-Host 'Swagger: http://localhost:5173/api/docs/'
    Write-Host 'OpenAPI: http://localhost:5173/api/openapi.json'
    Write-Host 'Usar las cuentas ficticias del archivo privado acceso-revision-006.txt; no compartir sus claves.'
} finally { Pop-Location }

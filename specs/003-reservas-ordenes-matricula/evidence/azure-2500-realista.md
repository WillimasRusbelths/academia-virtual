# Reservas en Azure con 2500 alumnos: perfil realista (2026-12-07)

**Resultado: aprobado.** Corrida [47727630126](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/47727630126),
revisión `0530324`, workflow «Reservas externas - hasta 2500» con `users=2500`,
`scenario=realista` y `maintenance=true`. Datos agregados en
[azure-2500-realista-results.json](azure-2500-realista-results.json) (los mismos artefactos
públicos de la corrida; sin cuentas, cookies, semillas ni logs).

## Entorno

- VM `vm-academiamedix` (Chile Central), D4s_v4: 4 vCPU, 16 GiB. Cuota de Azure for Students
  agotada para la familia: no admite una VM mayor.
- API y PostgreSQL 16.14 aislados en Docker con 2 CPU cada uno; pool de 10 conexiones;
  actividad de sesión renovada cada 60 s (`SESSION_ACTIVITY_REFRESH_MS`).
- Generador: k6 1.6.0 en el runner de GitHub, contenedor de 2 CPU / 4 GiB, contra el
  dominio público por HTTPS (Caddy). Cada alumno usa una IP sintética propia.

## Perfil realista

Modela el día de matrícula, no el límite del sistema (para eso está el perfil `estres`):

| Elemento | Valor |
|---|---|
| Llegada | 2500 alumnos en 10 min: 40 % en 0-2 min, 35 % en 2-5 min, 25 % en 5-10 min |
| Recorrido | login → oferta (la mitad mira la página 2) → vista previa → reserva + repetición idempotente → su orden |
| Pausas humanas | 2-5 s tras login, 10-30 s leyendo la oferta, 5-15 s en página 2 y en la vista previa, 2-5 s tras reservar |
| Permanencia | todos conectados 10 min más, revisando su orden o su lista cada 30-60 s |
| Umbrales | los mismos del perfil de estrés, con parada ante fallo |

Activo = alumno con una respuesta 2xx en los últimos 75 s (pausa máxima de 60 s + margen).
El código está en `load-tests/azure-enrollment/arrival.mjs` y `scenario.js`.

## Resultados

| Criterio | Umbral | Resultado |
|---|---|---|
| Autenticados / confirmados / repeticiones idempotentes | 2500 | 2500 / 2500 / 2500 |
| Peticiones con error | 0 | 0 de 67 458 (56 por segundo) |
| Checks | 100 % | 100 % |
| Login p95 | < 3 s | 171 ms (p99 189 ms) |
| Lecturas p95 | < 1 s | 171 ms (p99 227 ms) |
| Admisión p95 | < 3 s | 152 ms (p99 216 ms) |
| Confirmación p95 | < 10 s | 152 ms (p99 216 ms) |
| Invariantes SQL | 8/8 | 8/8: 2500 reservas y órdenes, una plaza por alumno, sin sobreventa ni duplicados, precio y plazo correctos, 0 pagos |
| Todos activos a la vez | ≥ 60 s continuos | 604 s |

Recursos del servidor: CPU máxima de la API 69 % y de PostgreSQL 99 % (sobre 200 % de
límite cada una), 0 esperas de pool, 0 en cola, como máximo 2 esperas de bloqueo, bucle de
eventos p99 ≤ 44 ms. Generador con tráfico: CPU máxima 92 %, memoria 31 %. El pico de
203 % se dio solo al crear las 2500 VU, antes del tráfico, y se publica aparte.

## Comparación con el perfil de estrés

Corrida [47693757723](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/47693757723)
(2026-12-06, revisión `9f0f875`, antes de reducir las escrituras de sesión): rampa de 50 en 50
alumnos con consulta de la orden cada 2-4 s. **Se detuvo en 842 VU** al superar lecturas p95
1027 ms (login p95 1614 ms, admisión p95 1228 ms), con PostgreSQL al 193 % de CPU y hasta 301
peticiones esperando conexión. Sin errores HTTP; la parada fue por umbral de latencia.

Con la misma VM, el perfil realista atiende a los 2500 con unos 150 ms. La diferencia es la
intensidad: en estrés cada alumno consulta cada 3 s de media; en el día real, cada 30-60 s
tras reservar. El perfil de estrés sigue disponible para medir el límite.

## Intentos previos de esta serie

Ninguno se sustituye por el resultado aprobado; se registran para trazabilidad:

| Corrida | Resultado | Causa y corrección |
|---|---|---|
| 47706762207, 47707115094, 47723431558 | No iniciaron carga | Fallo en la fase `database`. El diagnóstico agregado (PR #18) descartó disco (53 GB libres) y salud de la base. Causa: el healthcheck por socket daba por sana la base durante `init.sql`. Corregido por TCP (PR #20). |
| 47718631519 | k6 y criterios del sistema correctos; `passed=false` | Única causa: la primera muestra del generador (202 % al crear las VU, sin tráfico). Durante la carga, CPU media 4,5 %. Corregido evaluando solo muestras con tráfico (PR #19). |

## Alcance y riesgos

- No acredita pagos reales, matrícula pagada, 15 000 cuentas almacenadas, clases (500
  usuarios), chat, video ni la coincidencia de matrícula y clases.
- Referencias de latencia provisionales.
- El contenedor `web` (Caddy) alcanzó el 94 % de su límite de memoria. No falló, pero es el
  margen más justo: conviene revisarlo antes del día real.
- PostgreSQL llegó al 99 % de CPU en picos: hay poco margen para picos de llegada más
  concentrados que el modelo.

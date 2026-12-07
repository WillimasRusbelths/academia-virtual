# Clases en vivo en Azure con 500 alumnos: perfil realista (2026-12-07)

**Resultado: aprobado.** Corrida [47916922196](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/47916922196):

- revisión `fcc6def`;
- workflow «Clases externas - hasta 500» con `users=500`, `scenario=realista` y `maintenance=true`.

Los datos agregados están en [azure-500-realista-results.json](azure-500-realista-results.json). Son los mismos artefactos públicos de la corrida, sin cuentas, cookies, semillas, mensajes ni logs.

## Entorno

- **VM:** `vm-academiamedix` (Chile Central), D4s_v4, con 4 vCPU y 16 GiB. Es la misma VM del ensayo de reservas con 2500.
- **Servidor:** API y PostgreSQL 16.14 aislados en Docker, con 2 CPU cada uno y un pool de 10 conexiones. Incluye los bloqueos de lectura en `FOR SHARE` (PR #26) y la revalidación en lote (PR #22, #23 y #25).
- **Generador:** k6 1.6.0 en el runner de GitHub, contra el dominio público por HTTPS/WSS (Caddy). Cada alumno usa una IP sintética propia.

## Perfil realista

| Elemento | Valor |
|---|---|
| Aulas | 10 aulas de 50 alumnos, cada una con una clase en vivo |
| Llegada | 500 alumnos en 3 min (inicio de clase) |
| Recorrido | login → historial de la clase → ticket → Socket.IO de avisos → `changes` por cada aviso, con sondeo de respaldo cada 30 s |
| Chat | 10 de 50 alumnos por aula escriben, con intervalos exponenciales de media 2 min (unos 5 mensajes/min por aula) |
| Permanencia | todos conectados 5 min más |
| Umbrales (p95) | conexión < 3 s, `changes` < 1 s, envío < 1 s, entrega < 3 s; errores < 1 %; todos autenticados y conectados, sin desconexiones tempranas |

El código está en `load-tests/classes/scenario.js` y el arnés en `load-tests/azure-classes/`.

## Resultados

| Criterio | Umbral | Resultado |
|---|---|---|
| Autenticados / sockets conectados | 500 / 500 | 500 / 500 |
| Desconexiones tempranas | 0 | 0 |
| Errores inesperados | < 1 % | 0 % (0 de 25 445 peticiones) |
| Login p95 | — | 274 ms (p99 302 ms) |
| Historial p95 | — | 205 ms (p99 275 ms) |
| Conexión p95 (ticket + socket) | < 3 s | 713 ms (p99 784 ms) |
| `changes` p95 | < 1 s | 306 ms (p99 406 ms) |
| Envío p95 | < 1 s | 262 ms (p99 329 ms) |
| Entrega p95 (del envío a que lo lee un compañero) | < 3 s | 730 ms (p99 1133 ms) |
| Mensajes enviados / entregas | — | 345 / 16 578 |

**Recursos del servidor**, sobre un límite del 200 % por contenedor:

| Componente | Medición |
|---|---|
| CPU de la API | 77 % máximo |
| CPU de PostgreSQL | 108 % máximo |
| Commits | 115 por segundo |
| Peticiones esperando conexión | 41 como máximo |
| Bloqueos | 1 espera como máximo (3 observaciones en toda la corrida) |
| Bucle de eventos | p99 ≤ 41 ms |
| Memoria de la API | 270 MB |
| Generador | CPU máxima del 29 % |

**Dónde espera la base:** sobre todo en escribir el WAL al confirmar (`IO:WALSync` 21 %, `LWLock:WALWrite` 14 %), que es lo esperable con 115 commits/s. Las sentencias más costosas son las lecturas de `changes`: marca de tiempo máxima, sesión de la clase y revalidación de cuenta. Ninguna supera 0,7 ms de media.

## Comparación con el entorno local

El mismo perfil con 500 alumnos en el arnés local (`load-tests/classes`, base con 1 CPU) no cumplía los umbrales:

| p95 | Local (mejor corrida) | Azure |
|---|---|---|
| `changes` | 4,4 s | 306 ms |
| Envío | 7,6 s | 262 ms |
| Entrega | 9,5 s | 730 ms |

El cuello local era el entorno: una sola CPU para PostgreSQL saturada a unos 104 commits/s. Las mejoras de bloqueos y consultas sí se reflejaron allí: la entrega bajó de 14,4 s a 9,5 s y los sockets conectados subieron de 427 a 500.

## Intentos previos de esta serie

Ninguno se sustituye por el resultado aprobado; se registran para trazabilidad:

| Corrida | Usuarios | Resultado | Causa y corrección |
|---|---|---|---|
| 47905253550 | 10 | No inició carga (fase `source-bootstrap`) | El repositorio estaba privado y la VM descarga el código sin credenciales. Se volvió a hacer público. El sitio no llegó a entrar en mantenimiento. |
| 47907137100 | 10 | k6 aprobado; `passed=false` | El informe del servidor (6-9 KB) superaba los 4 KB que devuelve `az vm run-command`. Corregido con un recorte del diagnóstico por tamaño (PR #28). |
| 47914804535 | 10 | Aprobado | Validación del arnés completo tras PR #28. |

## Alcance y riesgos

- **No acredita:** video, moderación, 500 personas reales desde redes distintas, ni la coincidencia de matrícula y clases (por diseño no se solapan).
- **Referencias de latencia provisionales.**
- **Caddy (`web`)** llegó al 79 % de su límite de memoria (256 MB). En reservas, con 2500, llegó al 94 %. Ese límite solo existe en los compose de ensayo: el despliegue real (`ops/azure/compose.yml`) no limita la memoria de Caddy, así que no es un riesgo para el uso real.
- **Pool de conexiones:** hubo picos de hasta 41 peticiones esperando conexión sin afectar los umbrales. Es el primer margen que se agotaría con más aulas o más mensajes por minuto.

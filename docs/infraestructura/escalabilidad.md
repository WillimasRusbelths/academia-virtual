# Escalabilidad del frontend, backend y base de datos

Criterios 8 (escalabilidad del frontend y backend) y 9 (escalabilidad de la base de datos).

## Resumen

| Objetivo | Resultado en Azure | Evidencia |
|---|---|---|
| 2500 alumnos a la vez en matrícula | **Aprobado**: 2500/2500 reservas, 0 errores en 67 458 peticiones, p95 de 171 ms | [Corrida 47727630126](../../specs/003-reservas-ordenes-matricula/evidence/azure-2500-realista.md) |
| 500 alumnos a la vez en clases en vivo con chat | **Aprobado**: 500/500 sockets, 0 errores en 25 445 peticiones, entrega de mensajes p95 de 730 ms | [Corrida 47916922196](../../specs/005-clases-chat/evidence/azure-500-realista.md) |

Las dos cargas se lanzaron con k6 desde GitHub contra el dominio público por HTTPS. La VM fue la misma: Azure D4s_v4, 4 vCPU y 16 GiB, con la API y PostgreSQL limitados a 2 CPU cada uno.

La estrategia fue **escalar optimizando primero y verticalmente después**:

1. Medir con k6 y con el monitor del servidor dónde está el cuello de botella.
2. Quitar ese cuello en el código o en la base de datos.
3. Volver a medir.

El paso siguiente, si hiciera falta más capacidad, es una VM mayor. El reparto de CPU y del pool ya está preparado para eso. Las réplicas solo tendrían sentido después, y abajo se explica qué exigirían.

## Punto de partida y mejora

| Fecha | Situación | Resultado |
|---|---|---|
| 2026-11-29 | Local, 100 alumnos, reserva con una cola global | Falló: k6 observó solo 36 de 100 confirmaciones ([lecturas y bloqueos](../sprint-2/evidence/lecturas-bloqueos.md)) |
| 2026-12-06 | Local, 100 alumnos, tras el PR #15 | 100/100 confirmadas y lecturas p95 de 0,63 s |
| 2026-12-06 | Azure, rampa de estrés | Se detuvo en 842 alumnos por latencia (p95 de 1027 ms), sin errores. Cuello de botella: PostgreSQL al 193 % de CPU y 301 peticiones esperando conexión ([corrida 47693757723](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/47693757723)) |
| 2026-12-07 | Azure, 2500 alumnos con perfil realista, tras el PR #16 | Aprobado, con 0 esperas de pool |
| Local, antes de los PR #22–#26 | 500 alumnos en clases | 427 de 500 sockets conectados y entrega p95 de 14,4 s |
| 2026-12-07 | Azure, 500 alumnos en clases, tras los PR #22–#26 | Aprobado |

El perfil de estrés consulta la orden cada 3 s de media y el realista cada 30 a 60 s. El estrés mide el límite y el realista, el día de matrícula. Los dos siguen disponibles en `load-tests/azure-enrollment`.

## Criterio 8: frontend

La web es una SPA de React compilada por Vite en archivos estáticos. No hay un servidor de frontend que renderice páginas, así que escalar el frontend es servir archivos.

- **CDN delante:** Cloudflare guarda los JS y CSS en el borde y los entrega sin llegar a la VM. El mismo archivo pasó de 636 ms (`MISS`) a 165–228 ms (`HIT`). Ver [dominio, DNS y CDN](dominio-dns-cdn.md).
- **Archivos inmutables:** Caddy marca `/assets/*` (nombres con hash) con `max-age=31536000, immutable`, así que cada navegador los descarga una sola vez por versión. El HTML va con `no-cache` y un despliegue se ve al instante. Ver [caché](cache.md).
- **Compresión:** Caddy comprime con zstd o gzip.
- **Peticiones contenidas desde el cliente:**
  - En clases, el navegador recibe avisos por Socket.IO y solo entonces pide los cambios. El sondeo de respaldo es cada 30 s con el socket conectado y cada 5 s sin él.
  - Los avisos se agrupan por aula en ventanas de 1 s, así que 50 alumnos no generan 50 avisos por mensaje.
  - La web no repite peticiones automáticamente ante un error.

Caddy (contenedor `web`) llegó al 94 % de su límite de memoria en el ensayo de 2500. Ese límite solo existe en el compose de ensayo; el despliegue real no lo fija.

## Criterio 8: backend

La API es un monolito modular con NestJS. Lo que permitió atender 2500 y 500 usuarios en un solo proceso de Node:

| Cambio | PR | Efecto medido |
|---|---|---|
| La reserva se decide en la transacción de la petición, sin cola ni coordinador global. Se bloquean en exclusiva solo el alumno y sus grupos | #15 | Reservas de grupos distintos ya no se esperan entre sí; local, de 54 a 100 de 100 confirmadas |
| Caché de 2 s del catálogo, con una sola consulta por clave | #15 | Las lecturas iguales comparten un cálculo ([caché](cache.md)) |
| La sesión solo se reescribe si su actividad tiene más de 60 s (`SESSION_ACTIVITY_REFRESH_MS`) | #16 | Ver mi orden: 2 → 1 commits y 1 → 0 escrituras por petición; quitó las 301 esperas de pool |
| Revalidación de los sockets de un aula en lote (hasta 64 por transacción) | #22 | De unas 500 transacciones de autorización por segundo a una por lote |
| Mensajes del historial y de `changes` cargados en lote | #23 | `changes` con 45 mensajes: de unas 211 consultas a 40 o menos |
| Enviar un mensaje bloquea curso y grupo en `SHARE` y solo la clase en `UPDATE` | #24 | Los envíos de aulas distintas ya no se serializan |
| Las lecturas toman cuenta y sesión en `FOR SHARE` | #26 | Quitó el 42 % del tiempo SQL en esperas y los 503 por `lock_timeout`; `changes` de 35 a 27 consultas |

Uso en el ensayo de 2500: la API llegó al 69 % de CPU (sobre 200 %) y el bucle de eventos tuvo p99 de 44 ms o menos. En clases, al 77 % de CPU y 270 MB de memoria. Al backend le queda margen; el límite está antes en PostgreSQL.

### Cómo crecería el backend

- **Vertical, ya preparado:** al cambiar de VM, el arnés reparte CPU según los núcleos. Con 4 vCPU da 2 a la API y 2 a la base, con un pool de 10; con 8 vCPU, 3 a la API, 4 a la base y un pool de 20; con 16 vCPU, 6, 9 y 45 ([vm-config.mjs](../../load-tests/azure-enrollment/vm-config.mjs)). La base recibe más porque fue el cuello. La cuenta Azure for Students no admite una VM mayor que la D4s_v4 en esta familia.
- **Horizontal, réplicas de la API:** el diseño ya lo permite en lo esencial. La sesión vive en PostgreSQL, no en la memoria del proceso, y el cupo y los pagos se deciden con bloqueos en la base, así que dos réplicas no pueden vender la misma plaza. Antes de activarlo faltaría:
  1. Un adaptador compartido de Socket.IO (por ejemplo Redis) o afinidad de sesión en el balanceador, para que un aviso llegue a los alumnos conectados a otra réplica.
  2. Repartir las conexiones a la base: `réplicas × DB_POOL_MAX` no debe superar `max_connections`.
  3. Una caché por réplica: sigue siendo correcta, pero con menos aciertos.

  Con los resultados actuales no hace falta, y añadiría servicios fuera del presupuesto de S/300.

## Criterio 9: base de datos

PostgreSQL 16.14, una sola instancia. Fue el cuello en cada ensayo, así que la mayor parte del trabajo se hizo aquí.

### Diseño para la concurrencia

- **Índices según las consultas reales:** el esquema declara 59 índices y restricciones únicas ([schema.prisma](../../apps/api/prisma/schema.prisma)), compuestos en el orden en que se filtra. Algunos ejemplos:
  - sesiones por `(userId, revokedAt)`;
  - reservas por `(studentId, state, expiresAt)` y `(state, expiresAt, id)` para el vencimiento;
  - matrículas por `(studentId, courseId, validUntil)`;
  - chat por `(classId, occurredAt, id)` para paginar;
  - un índice GIN sobre `affectedGroupIds` de las incidencias.

  La [investigación de carga](../../specs/001-identidad-acceso-roles/evidence/load-investigation.md) comprobó con `EXPLAIN` que la sesión se resuelve por índice.
- **Integridad en la base, no solo en el código:** las restricciones únicas y `CHECK` impiden duplicados aunque falle la aplicación, y el cupo se cuenta dentro de la transacción con el grupo bloqueado. En las 8 comprobaciones SQL tras la carga de 2500 no hubo sobreventa ni duplicados.
- **Bloqueos finos y en orden fijo:** cada operación bloquea solo las filas que necesita, en el modo mínimo (`FOR SHARE` para leer, `FOR UPDATE` para escribir) y siempre en el mismo orden. Así se evitan interbloqueos. En el ensayo de 2500 hubo como máximo 2 esperas por bloqueo.
- **Sin filas calientes globales:** la cola de admisión era una fila que todas las reservas actualizaban. Pasó a ser un `SEQUENCE` de PostgreSQL, que no bloquea (migración `0011_reservation_direct_admission`).
- **Menos escrituras:** las sesiones solo se reescriben cada 60 s. Así se reducen commits y WAL, que eran la espera principal de la base en clases (`IO:WALSync` 21 %).
- **Consultas en lote:** la autorización de un aula y los mensajes de una página se leen con `= ANY(...)` en lugar de una consulta por fila.
- **Pool acotado:** 10 conexiones por proceso (`DB_POOL_MAX`), medidas como suficientes con 2 CPU. Más conexiones que núcleos solo añaden competencia. En 2500 hubo 0 esperas de pool; en clases, picos de 41 sin afectar los umbrales.

### Observación y medición

El arnés de carga registra cada segundo en qué espera cada conexión (CPU, bloqueo, WAL…), quién tiene el bloqueo, las conexiones `idle in transaction` y el ranking de sentencias de `pg_stat_statements` (PR #24). Con eso se eligió cada cambio en lugar de adivinar. En clases, ninguna sentencia superó 0,7 ms de media.

### Datos y operación

- **Migraciones versionadas:** 11 migraciones de Prisma aplicadas en orden, sin borrar datos. El despliegue respalda la base y valida el respaldo antes de migrar ([despliegue continuo](../../ops/azure/continuous-deployment.md)).
- **Limpieza por lotes:** los datos de identidad vencidos (sesiones, tokens, eventos) se purgan en lotes reanudables, usando los índices por fecha de vencimiento ([retención](../../specs/001-identidad-acceso-roles/evidence/retention.md)).

### Cómo crecería la base

| Necesidad | Siguiente paso | Por qué todavía no |
|---|---|---|
| Más CPU para picos más concentrados | VM mayor con más núcleos para PostgreSQL (ya calculado en `vm-config.mjs`) | La cuota de Azure for Students no lo admite; con 4 vCPU se cumplen los objetivos |
| Más lecturas que escrituras | Réplica de lectura para catálogo y paneles | La caché de 2 s ya absorbe las lecturas repetidas |
| Muchas conexiones con varias réplicas de la API | PgBouncer delante de PostgreSQL | Hoy hay una sola API |
| Historial de chat o auditoría muy grande | Particionar por fecha | El volumen de un curso no lo necesita |

## Límites

- Las dos cargas se midieron por separado. Matrícula y clases no se solapan por diseño, pero no hay un ensayo con las dos a la vez.
- PostgreSQL llegó al 99 % de CPU en picos del ensayo de 2500: hay poco margen para llegadas más concentradas que el modelo.
- No se probó la base con 15 000 cuentas almacenadas; los ensayos usan las cuentas de cada carga.
- No hay réplicas ni tolerancia a la caída de la VM: es un único servidor, dentro del presupuesto del curso.
- Las latencias de referencia son provisionales y las fijó el propio equipo.

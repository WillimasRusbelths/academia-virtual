# 005 — Revisión preliminar de aceptación (T085)

2026-11-22, America/Lima. **ENTREGA TÉCNICA LOCAL; ACEPTACIÓN INTEGRAL PENDIENTE**.
T084/T085 completadas: **80/86 tareas**. T086 permanece sin marcar.
[Comprobación documental y hashes](t084-t085-results.json).
Base de revisión `feedca0`: código y evidencias versionados, sin cambios de
aplicación o migraciones en esta pasada. No se ejecutaron nuevamente suites de
producto por estos cambios documentales; no hay push, GitHub Actions nuevo,
contratación, infraestructura publicada ni implementación de 006/007.

El índice de tareas mide trabajo registrado, no porcentaje de requisitos
aceptados, cobertura de código, rendimiento o aceptación académica.
Los checkpoints anteriores conservan su fecha, resultado y límites originales.

## Evidencia consultada y qué acredita

| Fuente | Resultado y alcance |
| --- | --- |
| [Gestión](us1-checkpoint.md) | Preparación/edición/transiciones, permisos, replay y carreras con API/PG reales; cinco escenarios de US1 ya aceptados en ese checkpoint |
| [Consulta del alumno](us2-access.md) y [referencia/player](t037-t038.md) | Listas/aula y controles propios reales; proveedor de reproducción simulado |
| [Chat e historial](us3-checkpoint.md) | US3.1–6, confirmación/recuperación/aislamiento y reinicio; HTTP/Socket.IO/PG reales |
| [Moderación](us4-checkpoint.md) | US4.1–5, ocultación/silencio/rehabilitación, auditoría y carreras reales; no video externo |
| [Regresión transversal](automated.md) | 987 unitarias/arquitectura API, 884 web, 3.810 integraciones, dos de compatibilidad Argon2/SMTP local y 649 E2E; lint/tipos/build aprobados en T076 |
| [Upgrade](upgrade-restart.md) y [restore](recovery.md) | Cinco fases integrales, once regresiones, siete pruebas de cifrado y cinco guardas; restauración local aislada e invalidación/revisión de accesos/decisiones perdidas |
| [Recursos](local-resources.md) | Ensayo 1/1 y 47 regresiones de sockets/privacidad; cinco sockets reales, 400 mensajes de corpus SQL, nueve SEND y 38 cambios recuperados; no capacidad de 2.500 usuarios |
| [Observación T080](human-acceptance.md) | Consentimiento específico, laptop compartida, Chrome/Windows 11; flujo real con guía y resultado correcto comunicado, HIDE/FINISH corroborados. No todos los pasos/modalidades acreditados |

No sumar ejecuciones superpuestas ni presentar estos conteos históricos como
pruebas recién ejecutadas. Fuentes, comandos, hashes y correcciones están en los
informes enlazados y sus JSON. La última regresión integral es T076; T079 tiene
su regresión focalizada posterior.

## Revisión de los 23 requisitos funcionales

**PROBADO** significa comprobado en el alcance automático propio indicado.
**PARCIAL** separa lo implementado/probado de la evidencia externa, humana u
operativa que falta; no implica necesariamente código ausente. **SIMULADO** se
aplica al proveedor/player de prueba, no a la API, permisos o base de datos.

| Requisito | Estado y evidencia actual | Límite o condición de aceptación |
| --- | --- | --- |
| FR-001 | PROBADO: [gestión](us1-checkpoint.md), grupo inmutable y textos | Sin cambio de alcance |
| FR-002 | PROBADO: [gestión](us1-checkpoint.md), responsable actual/admin | No se concede autoridad por autoría original |
| FR-003 | PROBADO: [gestión](us1-checkpoint.md), estados manuales/terminales y una LIVE | Una LIVE por grupo no demuestra capacidad global |
| FR-004 | PARCIAL: [gestión](us1-checkpoint.md), [player](t037-t038.md), [reinicio](upgrade-restart.md) | Estados propios probados; señal/espera/error de YouTube real pendientes T039/T081 |
| FR-005 | PARCIAL: [lecturas](t030-t031.md), [player](t037-t038.md), [chat](us3-checkpoint.md) | Permisos/estados propios probados; referencia externa compartida pendiente de ensayo |
| FR-006 | PARCIAL: [sesiones](t057-t058.md), [player](t037-t038.md), [moderación](us4-checkpoint.md) | Revalidación y retirada propias probadas; no se acredita cortar YouTube externo |
| FR-007 | IMPLEMENTADO/PROBADO en [lecturas](t030-t031.md) y [carreras](t059-t060.md) | Vigencia original de 003 y huella financiera conservadas; no acepta pagos externos ni modifica matrícula |
| FR-008 | PARCIAL: [referencia/player](t037-t038.md), proveedor SIMULADO | Emisión OBS y reproducción YouTube real no ejecutadas; T039/T040/T081 |
| FR-009 | PARCIAL: [referencia versionada](t037-t038.md) | Gestión propia probada; operación/detención del emisor externo no observada |
| FR-010 | PROBADO: [chat](us3-checkpoint.md), texto por clase y permiso actual | Sin participación audiovisual o chat del proveedor |
| FR-011 | PROBADO: [chat](us3-checkpoint.md), texto inerte/límites y [recursos](local-resources.md) | Cuota funcional no es garantía de throughput |
| FR-012 | PROBADO: [chat](us3-checkpoint.md), ACK durable, orden y recuperación | Prueba local, sin SLA de entrega externo |
| FR-013 | IMPLEMENTADO/PROBADO por familias: [gestión](us1-checkpoint.md), [video propio](t037-t038.md), [chat](us3-checkpoint.md), [moderación](us4-checkpoint.md) | Replay, digest/revisión y COMMIT ambiguo probados; revisión transversal de cierre sigue T086 |
| FR-014 | IMPLEMENTADO/PROBADO: [chat](us3-checkpoint.md), [sesiones](t057-t058.md), [recursos](local-resources.md) | Cursor/orden/avisos y ausencia de reenvío automático; carga prolongada no demostrada |
| FR-015 | PROBADO: [historial](us3-checkpoint.md); cierre comunicado en [T080](human-acceptance.md) | Lectura requiere permiso original vigente; no aprueba retención indefinida |
| FR-016 | PROBADO: [moderación](us4-checkpoint.md), proyección sin texto ocultado | [T080](human-acceptance.md) añade ocultación real con guía; no borra copias ya leídas |
| FR-017 | PROBADO: [moderación](us4-checkpoint.md), alcance por clase y todas las conexiones | [T080](human-acceptance.md) corrobora MUTE/UNMUTE; no bloqueo global |
| FR-018 | IMPLEMENTADO/PROBADO por familias: [gestión](us1-checkpoint.md), [carreras](t059-t060.md), [moderación](us4-checkpoint.md) | No inferir aprobación transversal solo por asociación de tareas |
| FR-019 | IMPLEMENTADO/PROBADO en [lecturas](t030-t031.md), [moderación/auditoría](us4-checkpoint.md) y [regresión](automated.md) | DTO mínimo/errores saneados; auditoría interna no añade exportación pública |
| FR-020 | PROBADO: [auditoría](us4-checkpoint.md) y [regresión](automated.md) | Sin cuerpos/credenciales; actor anónimo si no hay identidad verificada |
| FR-021 | PARCIAL: [regresión web/E2E](automated.md) y [T080 con guía](human-acceptance.md) | Teclado/móvil humanos no acreditados; H04/H06/H11 sin resultado específico y video real pendiente |
| FR-022 | PARCIAL: [restore aislado](recovery.md) y [reinicio](upgrade-restart.md) aprobados | Operación externa/custodia/retención/RPO/RTO D13/T082 pendientes |
| FR-023 | PARCIAL: separación explícita en esta revisión y sus fuentes | T039/T040/T081–T083 y T086 pendientes; sin publicación, protección multimedia o capacidad aceptadas |

## Revisión de los ocho criterios de éxito

| Criterio | Resultado preliminar | Evidencia/pendiente |
| --- | --- | --- |
| SC-001 | PROBADO en automatización propia | [Gestión y carreras](us1-checkpoint.md) |
| SC-002 | PARCIAL | Matrices propias de [regresión](automated.md) aprobadas; comportamiento de referencia externa en ensayo real T039/T040 pendiente |
| SC-003 | PENDIENTE | Player SIMULADO no acredita emisión/reproducción, duración/calidad/fallos reales; [G-V005](../video-gate.md) |
| SC-004 | PROBADO en automatización propia | [Chat](us3-checkpoint.md), [regresión](automated.md), [recuperación de avisos](local-resources.md) |
| SC-005 | PROBADO en automatización propia | [Moderación](us4-checkpoint.md), [regresión](automated.md); T080 añade observación limitada |
| SC-006 | PROBADO en laboratorio aislado; operación externa PENDIENTE | [Restore](recovery.md) cumple ensayo local; no cierra D13/T082 ni convierte tiempos observados en RPO/RTO aprobados |
| SC-007 | PARCIAL | [T080 con guía](human-acceptance.md); video real/detención manual T081 y observaciones faltantes pendientes |
| SC-008 | PARCIAL | [Recursos locales](local-resources.md); T083/D10, capacidad combinada y costo real pendientes |

## Revisión de los 24 escenarios

Cada fila conserva el criterio del [spec](../spec.md). PROBADO aquí es automático
propio; el éxito humano de T080 no se extiende a pasos que no fueron informados.

| Escenario | Estado | Evidencia y límite |
| --- | --- | --- |
| US1.1 | PROBADO | [Gestión](us1-checkpoint.md): preparar no inicia emisión/chat |
| US1.2 | PROBADO | [Gestión](us1-checkpoint.md): inicio explícito; señal distinguida |
| US1.3 | PROBADO | [Carreras de gestión](us1-checkpoint.md): exactamente una LIVE |
| US1.4 | PROBADO, controles propios | [Gestión](us1-checkpoint.md), [video propio](t037-t038.md) VR18/VR20 y [historial](us3-checkpoint.md) CH61A: terminal, sin nueva referencia ni SEND; no acredita detener YouTube |
| US1.5 | PROBADO | [Gestión](us1-checkpoint.md): responsables ajenos/anteriores denegados |
| US1.6 | PROBADO | [Gestión](us1-checkpoint.md): replay/conflicto sin duplicados |
| US2.1 | PROBADO, consulta propia | [Aula](us2-access.md), [player](t037-t038.md): estados, sin grabación |
| US2.2 | PARCIAL / proveedor SIMULADO | [Player](t037-t038.md); reproducción real pendiente T039/T081 |
| US2.3 | PARCIAL | [Permisos de referencia](t037-t038.md) probados; enlace compartido externo no ensayado |
| US2.4 | PARCIAL | [Vigencia](t030-t031.md), [sesión/socket](t057-t058.md), [player](t037-t038.md); ensayo real y limitación externa pendientes |
| US2.5 | PARCIAL | [Lecturas](t030-t031.md), [referencia](t037-t038.md); cambio/detención del emisor externo no observados |
| US2.6 | PARCIAL | [Sesiones](t057-t058.md), [player](t037-t038.md): teardown/respuestas tardías probados; no comportamiento de reproducción real |
| US2.7 | PARCIAL | [Referencia propia](t037-t038.md) se retira/deniega al finalizar; detención manual YouTube no observada |
| US3.1 | PROBADO | [Chat](us3-checkpoint.md): confirmación única, autor/rol/orden |
| US3.2 | PROBADO | [Chat](us3-checkpoint.md): acceso ajeno/vencido y conexiones abiertas |
| US3.3 | PROBADO | [Chat](us3-checkpoint.md): intención/digest, respuesta perdida y replay |
| US3.4 | PROBADO | [Chat](us3-checkpoint.md) y [avisos perdidos](local-resources.md): recuperación sin huecos/duplicados |
| US3.5 | PROBADO | [Historial](us3-checkpoint.md): finalizada solo lectura vigente |
| US3.6 | PROBADO | [Chat](us3-checkpoint.md): texto/cuota/ventana y errores |
| US4.1 | PROBADO | [Moderación](us4-checkpoint.md): tombstone dominante y lectura/reconexión |
| US4.2 | PROBADO, controles propios | [Moderación](us4-checkpoint.md): silencio multiconexión, lectura/referencia autorizadas; no video real |
| US4.3 | PROBADO | [Moderación](us4-checkpoint.md): rehabilitación actual y LIVE |
| US4.4 | PROBADO | [Moderación](us4-checkpoint.md): otra clase/cuenta/matrícula intactas |
| US4.5 | PROBADO | [Moderación/auditoría](us4-checkpoint.md): autoridad/atribución/replay |

Consolidación documental nueva: US1.4 reúne pruebas ya aprobadas de transición,
chat y referencia propia, antes repartidas entre checkpoints. Su aceptación no
exige ni afirma detener la señal del proveedor, que pertenece a US2.7/T081.
Son 18 escenarios probados en ese alcance y seis parciales; no es un porcentaje
de MVP aceptado. No se alteran los informes antiguos que mantenían US1.4 pendiente.

## Integraciones, operación y límites del MVP

| Componente | Qué es real hoy | Qué falta o se simula |
| --- | --- | --- |
| Academia Virtual | API/PG, autorización, matrículas de fixture, chat HTTP/Socket.IO y navegador E2E | Datos/cuentas/pagos del laboratorio sintéticos; no tráfico productivo |
| Video | Gestión/entrega autorizada de ID, CSP/player y teardown propios | Player/proveedor SIMULADO en automatización; YouTube Live/OBS no observado. Enlace externo compartible, sin autorización multimedia por matrícula |
| Correo | Mailpit/SMTP local en ensayos | Entrega/costo/remitente externo no acreditados por 005 |
| Pagos | Derecho original de 003 leído y huella sintética preservada | Carga/fixtures no acreditan integración/cobros Izipay; pendientes heredados de 003 conservados |
| Recuperación | Copia cifrada y restore aislado, accesos invalidados, decisiones perdidas revisadas | Custodio receptor propuesto para copia y otro equipo como destino; faltan referencia operativa, clave, retención, RPO/RTO y ejercicio externo |
| Capacidad/costo | Cinco sockets, muestras locales y tamaño BD/WAL/copia | 15.000 cuentas y 2.500 usuarios concurrentes son metas; no se acreditan población/carga objetivo ni costo ≤S/300 en estos ensayos |

Los históricos de 1.000 usuarios no se reescriben: la
[hoja de ruta](../../../docs/planificacion/hoja-ruta-005-007.md) exige metas actuales,
mezcla/ventana/latencia/errores por operación, generador separado y aprobación D10.
Reservas, acceso a clases, referencias y chat cargan Academia; el video carga al
proveedor externo. No equivalen 2.500 conexiones o referencias a 2.500 personas
activas, mensajes entregados o reproducciones reales. Cloudflare y protección
multimedia completa quedan fuera del MVP 005/006/007 conforme a V04/V05.

## Pendientes para T086 y secuencia recomendada

| Pendiente | Responsable/condición | Evidencia exigida para cerrar |
| --- | --- | --- |
| T039/T040 y G-V005 | Titular de cuenta emisora, cuenta/contenido autorizados disponibles | [Protocolo YouTube](youtube-rehearsal.md) ejecutado, negativas propias y enlace externo, reproducción/calidad/fallos reales y revisión |
| T081 y límites humanos | Docente/alumno/responsable con consentimiento y entorno del ensayo de video | Emisión/reproducción y detención manual observadas; completar resultados sin desglose de T080 si se pretende aceptarlos; declarar dispositivos/modalidades no observados |
| T082/D13 | Responsable y encargado receptor | Destino externo real disponible, custodia copia/clave, retención/RPO/RTO aprobados y recuperación externa medida; no basta el guion local |
| T083/D10 | Responsable/profesor y operadores del destino/generador autorizado | Escenario Socket.IO/HTTP, población/mezcla/duración/umbrales acordados, recursos/errores/latencias/costo, ejecución externa; aceptación combinada en 007 |
| Validación académica, si aplica | Profesor y responsable | Confirmación si V05 afecta criterios; aprobación del responsable no es aceptación académica |
| T086 | Revisor de aceptación | Reconciliar los 23 FR, ocho SC y 24 escenarios con evidencia vigente; no cerrar mientras falte una condición obligatoria |

No existen aún `operation.md`, `capacity.md` ni escenario de carga de clases
entregados por T082/T083: son productos pendientes, no enlaces a evidencia
ejecutada. No se los fabrica como aceptación mediante esta revisión.

La siguiente ejecución depende de esas condiciones, no de más documentación.
Se puede preparar 006 cuando el responsable lo indique: revalidar primero los
paneles por rol contra datos, permisos, operaciones y pruebas actuales. Organizar
lo existente; consultas pequeñas con tarea/prueba; brechas importantes a su spec
sin bloquear el pulido independiente. 007 conserva despliegue/HTTPS/secretos,
migraciones/recuperación, presupuesto y validación separados. No se inicia ninguno
de esos specs ni se contrata/publica como parte de T084/T085.

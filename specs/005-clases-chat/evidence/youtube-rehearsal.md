# Protocolo del ensayo YouTube — preparado en T036

2026-11-19, America/Lima. **PREPARADO / NO EJECUTADO**. Aplicación y contenido de
prueba; no producción. Este archivo no habilita una emisión, no registra una cuenta
disponible ni acredita SC-003/007. Rigen [contrato](../contracts/video.md),
[G-V005](../video-gate.md) y el consentimiento específico de este ensayo.

Actualización 2026-11-20: el responsable confirma «Todavía no; conservar pendiente y avanzar con el chat». Cuenta/contenido/participación del ensayo real siguen sin confirmar. T037/T038 ya tienen verificación local con proveedor simulado; la comprobación real de R01–R10 no se sustituye por ella.

## Antes de ejecutar T039/T081

- [ ] T037/T038 implementadas; contratos de API/player en verde, CSP y cabeceras
  comprobadas en navegador. No sustituir el proveedor por un doble al observar video.
- [ ] Responsable identifica un entorno de pruebas autorizado y su origen exacto.
  Cuentas/docente/alumno sintéticos con roles/matrícula original válidos. Sin
  reutilizar cuentas, BD o `.env` de producción ni publicar puertos por iniciativa del agente.
- [ ] Titular confirma cuenta habilitada para directos y contenido autorizado de
  prueba, sin alumnos reales en la imagen, audio privado o material de terceros
  no autorizado. Comprobar que la emisión admite el reproductor integrado.
- [ ] Docente, alumno y responsable aceptan participar voluntariamente y observar
  acciones/dificultades sin nombres. Si una persona cubre dos roles, indicarlo.
  Consentimiento de una prueba anterior de materiales no sustituye este acuerdo.
- [ ] Registrar computador/móvil físico, navegador, modalidad teclado/ratón/táctil
  y red con etiquetas anónimas. Una modalidad ausente queda NO OBSERVADA.
- [ ] Titular controla YouTube/OBS e inicia/detiene manualmente. Credenciales,
  streamKey, cookies y enlaces privados no se comparten por chat, logs o Git.
- [ ] Preparar cuentas de alumno ajeno/sin matrícula y visitante, sin acceso a
  datos reales; acordar quién realiza las negativas propias y quién observa.
- [ ] Resolver D13 antes de demo persistente/publicación; un laboratorio aislado
  no acredita respaldo externo acordado. D10/capacidad siguen separados.

No asumir que estas condiciones ya existen. Su falta no bloquea escribir T036,
implementar T037/T038 o continuar US3; sí conserva pendientes las observaciones
que dependan de personas, cuenta, contenido o entorno real.

## Preparación y medición

El titular prepara una fuente ficticia reconocible, por ejemplo una tarjeta con
contador y texto de ensayo; no se genera ni publica señal desde este protocolo.
La cuenta emisora se opera fuera de Academia. El gestor asociará únicamente el ID
mediante la interfaz de gestión, sin URL/HTML/streamKey. Usar etiquetas de referencia
en la evidencia, nunca el ID/enlace real en documentos versionados.

Registrar fecha/zona, versión/commit de web y API, origen saneado, navegador y
dispositivo. Tiempo de observación propuesto: **10 minutos continuos**, objetivo
del ensayo, no un umbral nuevo de aceptación o disponibilidad. Informar duración
real, interrupciones y cobertura si se acorta. Usar tiempos relativos T+ para no
confundir relojes del emisor, proveedor, navegador y reloj autoritativo de la API.

Mantener separados: estado de clase, referencia configurada, player listo,
PLAYING observado y reproducción sostenida visible/audible. Registrar resolución/
calidad y bitrate si se pueden observar; de lo contrario NO OBSERVADO. No inferir
bitrate desde una etiqueta de calidad o fluidez desde un único evento PLAYING.

## Recorridos y resultado esperado

| Paso | Acción y comprobación | Evidencia a registrar |
| --- | --- | --- |
| R01 — preparación | Alumno autorizado abre PREPARED; ve información sin reproducir. Gestor asocia ID válido; no inicia automáticamente clase ni proveedor. | Resultado por rol, estados visibles, ausencia de reproducción previa. |
| R02 — emisión manual | Titular inicia emisión de prueba en YouTube/OBS y gestor inicia clase en Academia. El orden no hace equivalentes ambas acciones. | Tiempos relativos de ambas acciones y quién opera cada sistema. |
| R03 — reproducción real | Alumno consulta LIVE autorizada, lee aviso de enlace compartible y pulsa reproducir. Observar contenido real en aula durante la ventana. | Listo/PLAYING/pausa/buffering, duración, calidad/fallos, ayuda necesaria. Sin dar éxito a un iframe vacío. |
| R04 — origen y cabeceras | Verificar iframe/script oficiales, origin exacto, Referer solo de origen sin ruta/query; CSP permite lo necesario y conserva el resto. | Comprobación saneada; no exportar HAR con cookies, ID o enlaces privados. Error 153/embedding se registra como fallo real. |
| R05 — acceso propio | Visitante/ajeno/sin matrícula intentan obtener una referencia nueva mediante Academia. Cuenta revocada pierde nuevas entregas y player se retira al detectar pérdida. | Estado/código seguro y retiro observado; cero cuerpos/URLs ajenos. API real, sin sustituirla por mocks. |
| R06 — vigencia original | Probar acceso alrededor del fin original cuando sea observable; las pruebas SQL/HTTP cubren −1 μs/fin/+1 μs con reloj aislado. No alterar la matrícula original para acelerar el ensayo humano. | Separar resultado automatizado de observación humana; si la ventana real no está disponible, agendarla o dejar NO OBSERVADO. |
| R07 — referencia conocida | Con consentimiento del titular, observar aparte qué sucede con una referencia externa conocida/compartida tras perder acceso propio. | Comportamiento externo real; no exigir denegación YouTube por matrícula ni presentarlo como protección aprobada. No publicar el enlace. |
| R08 — cambio de referencia/responsable | Cambiar/retirar ID desde gestor actual, comprobar retiro de instancia anterior y nueva autorización. Si se ensaya reasignación, el docente anterior no configura. | Acciones propias frente a operación manual del titular; no afirmar control de una cuenta externa transferida. |
| R09 — finalización | Gestor finaliza Academia: no nueva referencia de reproducción; player se retira al detectar cierre. Titular detiene señal manualmente en proveedor. | Tiempos separados, resultado de cada acción y si la señal continuó entre ambas. No atribuir detención externa al botón de Academia. |
| R10 — logout/error | Logout/cambio de sesión retira player y respuestas tardías. Falla del proveedor/red muestra estado recuperable, sin usar una referencia anterior como vigente. | Resultado real y ayuda; los fallos inducidos se distinguen de fallos espontáneos. |

Durante T081 añadir participación/consulta de chat, moderación por responsable e
historial autorizado al terminar cuando estén implementados. Los recorridos de
video de T039 por sí solos no completan SC-007 ni la historia de chat.

## Registro saneado de resultados

Al ejecutar, crear los resultados previstos por T039: youtube-rehearsal-results.json
y youtube-access-results.md, vinculados al commit probado. Mientras no ocurra,
no rellenarlos con éxitos estimados o con datos del reproductor simulado.

| Campo | Estado actual |
| --- | --- |
| Cuenta/contenido autorizados y consentimiento específico | NO CONFIRMADOS para este ensayo |
| Entorno, commit, fecha/hora y responsables por rol | PENDIENTES de ejecución |
| Dispositivos/modalidades observados | NINGUNO en T036 |
| R01–R10: resultado/ayuda/dificultad | NO EJECUTADOS |
| Duración/calidad/bitrate/interrupciones reales | NO OBSERVADOS |
| Inicio/detención manual externa | NO EJECUTADOS |
| Referencia externa compartida | NO OBSERVADA |
| SC-003/SC-007 y G-V005 | PENDIENTES |

Guardar únicamente etiquetas anónimas por rol, resultados, tiempos, métricas
observables, dificultad/ayuda, incidencias, cobertura y límites. No grabar personas
ni capturar pantalla/datos privados sin autorización adicional específica.
Si algo falla, registrar FALLO; si falta un requisito/medio, PENDIENTE o NO OBSERVADO.

Separar tráfico que atiende Academia (consultas, referencias, chat) del video que
atiende YouTube; registrar costos/recursos observados, sin extrapolar el ensayo
pequeño a 15.000 cuentas o 2.500 concurrentes. Estas metas y S/300 no se acreditan
por reproducción de uno o varios participantes. D10 y despliegue/validación de 007
conservan sus propias decisiones; Cloudflare queda fuera del MVP.

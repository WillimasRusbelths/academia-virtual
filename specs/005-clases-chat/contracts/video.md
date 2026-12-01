# Contrato del ensayo YouTube — 005

Revisión T035: 2026-11-19, America/Lima. Alcance V05/constitución 2.0.0 aprobado
por el responsable. **Contrato implementado en T037–T038; controles propios verificados con proveedor simulado.**
[Evidencia local](../evidence/t037-t038.md); ensayo real y aceptación T039/T040 pendientes.
GET video deshabilitado ya está probado en T030–T033; no es reproducción real.
[Revisión y trazabilidad](../evidence/t034-t035.md). Cloudflare y distribución HLS propia quedan
fuera del MVP. Referencias del proveedor no son secretos ni acceso exclusivo.

## Superficie propia y autorización

Rutas bajo `/api/v1`, JSON estricto 16 KiB, cookie/origen/CSRF existentes.
No OAuth, YouTube Data API, credenciales de emisión o tráfico de video a través
del backend. Emisión y detención en YouTube/OBS son operaciones manuales.

| Método/ruta | Contrato |
| --- | --- |
| GET /classes/sessions/:classId/video-reference | Solo gestor actual. Configuración propia y revisión, incluso histórico permitido; sin credencial externa. |
| PUT /classes/sessions/:classId/video-reference | Solo gestor actual, clase PREPARED/LIVE, grupo no cancelado. `{commandId,expectedRevision,videoId}`; videoId null retira asociación, no detiene YouTube. |
| GET /classes/sessions/:classId/video | Participante con permiso vigente. LIVE configurada devuelve referencia de prueba; no entrega ID en otros estados o sin derecho. |

Permisos: manage-all ADMIN, manage-own TEACHER propio habilitado. Alumno nunca
escribe configuración. Autoridad de referencia no depende de creador original.
PUT compara revisión de referencia independiente de revisión de clase/chat, usa
ledger compartido y clase UPDATE; si cambia genera VIDEO_REFERENCE_CHANGED sin secretos.
Registro actor/fecha/resultado y evento se confirman juntos. Comando repetido no
vuelve a emitir evento; digest distinto produce IDEMPOTENCY_CONFLICT.

`videoId`: null o string de **11 caracteres ASCII `[A-Za-z0-9_-]`**, sin trim o
conversión implícita. La UI solicita solo ID, no URL, HTML, playlist o streamKey.
El backend no visita direcciones del cliente ni certifica existencia/disponibilidad
del ID. Enlace/iframe se construyen exclusivamente desde el ID validado.
Se prueba que queries, `javascript:`, hosts ajenos, rutas y atributos HTML son rechazados.

Vista gestor: `{classId,provider:'YOUTUBE_DEMO',videoId,revision,updatedAt}`.
Sin fila todavía: videoId null, revision `'0'`, updatedAt null; primer cambio efectivo
crea revisión 1. Fila persistida usa revisión positiva; retirar deja videoId null
y aumenta revisión, sin borrar trazabilidad o alterar estado de clase.

GET video, tras autoridad actual y decisión exacta:

- LIVE con ID: `{status:'CONFIGURED',provider:'YOUTUBE_DEMO',videoId,revision,
  checkedAt,externalAccessLimited:true}`. CONFIGURED permite intentar reproducción;
  no afirma señal disponible, video existente o player reproduciendo.
- LIVE sin ID: `{status:'NOT_CONFIGURED'}`, sin referencia.
- PREPARED/FINISHED con contexto autorizado: `{status:'CLASS_NOT_LIVE'}`, sin ID.
- Recurso ajeno/no visible/cancelado o matrícula vencida: NOT_FOUND seguro; sesión
  ausente/revocada: AUTH_REQUIRED. Recurso desconocido es indistinguible de ajeno.

GET video y GET changes son consultas pasivas: no llaman accept ni renuevan
inactividad. La política se fija en servidor por ruta/método, no por flag cliente.
GET de configuración es lectura intencional y PUT sigue aceptación existente.
Todo DTO/lectura/command replay se reautoriza; no almacenar autorización positiva.

### Referencia, resultado sin cambios y replay

La revisión enviada es decimal canónica `'0'` o positiva hasta int64; nunca number,
signo, espacios o conversión implícita. UUID y campos cerrados siguen el contrato
HTTP. PUT responde 200 con `{data:{resource,command}}`; resource es la vista gestor
anterior y command usa el receipt común. Consulta intencional de configuración
y PUT conservan aceptación de actividad; GET video permanece pasivo.

| Situación de una intención nueva | Resultado y persistencia |
| --- | --- |
| No existe fila, expectedRevision `'0'`, videoId null | NO_CHANGE, resource.revision `'0'`, updatedAt null; no crea fila/evento. Receipt appliedRevision null, appliedEventSeq null. |
| No existe fila, expectedRevision `'0'`, ID válido | APPLIED, fila revisión `'1'`, atribución/fecha y un evento. Receipt appliedRevision `'1'` y eventSeq confirmado. |
| Existe revisión r, expectedRevision r, mismo ID o null ya retirado | NO_CHANGE; conserva revisión, updatedBy y updatedAt. Receipt appliedRevision r, appliedEventSeq null. |
| Existe revisión r, expectedRevision r, ID distinto o retirar ID existente | APPLIED, revisión r+1 y un evento; retirar conserva fila con videoId null. |
| Revisión obsoleta, aunque coincida el ID | 409 CLASS_VERSION_CONFLICT; no fila, evento, receipt o auditoría de comando aceptado adicionales. |

Cada intención aceptada, incluso NO_CHANGE, confirma un receipt y una auditoría
sin ID/URL/secretos; replay no duplica ninguno. Cambiar referencia no cambia textos,
estado, revisión de gestión ni fechas de ClassSession. Solo avanza su lastEventSeq
por el evento; el viewVersion de metadatos se mantiene. Se conserva 0010 sin editarla.

Orden: validar cuerpo → autorizar sesión/gestor/grupo actuales y bloquear clase
UPDATE → consultar ledger `(actorId,commandId)` → para intención nueva verificar
PREPARED/LIVE y revisión → aplicar decisión/evento/receipt/auditoría → revalidar
y COMMIT. Mantener orden de locks del coordinador; no abrir otra transacción.
Digest incluye VIDEO_REFERENCE_SET, grupo/clase, expectedRevision y videoId.
Reutilizar commandId con otro contenido/operación/destino produce 409
IDEMPOTENCY_CONFLICT. Reconstruir resource actual autorizado; no guardar DTO/ID
original en el receipt ni restaurar referencia de un comando antiguo.

GET video-reference permite inspección histórica de FINISHED/CANCELLED por gestor
actual; eso no concede reproducción en GET video. **Grupo cancelado deniega
configuración/referencia a todos, también admin**, cuya excepción solo conserva
metadatos de clase y operaciones de cierre. Replay confirmado de PUT puede leerse
tras FINISHED/CANCELLED de clase mientras conserve autoridad de consulta histórica;
no crea una escritura nueva en estado terminal. Tras cancelación de grupo,
reasignación o pérdida de autoridad no se entrega el resultado. GET commands y
el cliente deben reconocer el nuevo tipo de recurso con proyección cerrada.

Errores: cuerpo/ID/revisión inválidos 400 VALIDATION_ERROR; alumno que intenta
configurar 403 FORBIDDEN; destino desconocido/ajeno o sin autoridad actual 404
NOT_FOUND indistinguible; sesión ausente/inválida 401 AUTH_REQUIRED; escritura
nueva en terminal 409 CLASS_STATE_CONFLICT; BD/resultado incierto 503. Aplicar
Origin/CSRF y no-store existentes; 429 conserva Retry-After. Una respuesta incierta
se consulta con el mismo commandId antes de un reintento manual, sin crear otro.

## Reproductor y detección de pérdida de acceso

La UI obtiene ID solo desde GET video autorizado. Construye iframe HTTPS
`https://www.youtube.com/embed/{videoId}` con `enablejsapi=1`, `origin` exacto de la
aplicación, `autoplay=0` y controles del proveedor; no recibe HTML arbitrario.
Usa API IFrame oficial cargada desde `https://www.youtube.com/iframe_api`, con
timeout y carga única. Contenedor responsive de al menos 200×200 cuando visible,
título accesible y acción explícita para reproducir; no cubrir controles del player.
No modificar UI/cookies del proveedor para presentar una protección inexistente.

Reservar alto mínimo 200 px también a 360 px de ancho: aplicar solo aspecto 16:9
puede dejarlo por debajo del mínimo. Conservar controles/teclado del proveedor y
avisos fuera del iframe. No usar overlays para ocultar controles o enlaces.

Eventos oficiales onReady/onStateChange/onError ayudan a distinguir inicialización,
reproducción, pausa, buffering, final de señal/error. onReady no significa que esté
reproduciendo; PLAYING observado tampoco demuestra fluidez prolongada o capacidad.
Error de embedding/origen/referer se muestra recuperable; no degradar a proxy del
video, scraping o descarga de segmentos para evitar restricciones del proveedor.
Tratar 2 (parámetro), 5 (reproducción), 100 (no disponible/privado), 101/150
(embedding rechazado) y 153 (identificación/referer) como fallos del proveedor,
sin convertirlos en error de matrícula o señal disponible. onAutoplayBlocked pide
interacción explícita; no iniciar playVideo desde onReady. Carga/ready de API con
timeout acotado y recuperación manual; callbacks de una instancia destruida se ignoran.

Cada 5 s mientras el aula está visible, revalidar GET video con una solicitud en
vuelo/backoff. Al recibir cambio de referencia o cierre desde delta, retirar el
player antes de consultar otra referencia. Al ocultar página, perder conexión
autoritativa/permiso, recibir 401/404/CLASS_NOT_LIVE, iniciar logout o cambiar
generación, destruir player/iframe y descartar callbacks/respuestas anteriores.
Al volver a la página, reautorizar antes de montarlo; no reconectar automáticamente
después de nuevo login o reusar un ID de otra cuenta.

403 también retira el reproductor. NOT_CONFIGURED, nueva revisión o ID cambiado
invalida la instancia anterior antes de montar otra. Un fallo de red, timeout,
429 o 503 retira el player y muestra estado sin autorización confirmada; no mantiene
una referencia anterior como vigente. Backoff respeta Retry-After y no acumula
consultas; ocultar página cancela consulta/temporizador y volver exige revalidar.
No repetir PUT como efecto de polling ni aumentar actividad con consultas de fondo.

UI: «Video de prueba con YouTube. Su enlace puede compartirse fuera de la plataforma».
No promete corte externo ni control de manifiestos/segmentos. El intervalo de
detección del cliente no sustituye la autorización exacta de cada nueva entrega propia.
El responsable detiene señal manualmente en YouTube al finalizar; finalizar clase
no espera una confirmación automática inexistente ni revierte si la señal continúa.

## CSP, cabeceras y privacidad

Extensión mínima de CSP: `script-src` permite origen HTTPS `https://www.youtube.com`
para API/widget; `frame-src https://www.youtube.com`; script-src sin wildcard,
unsafe-inline o unsafe-eval, manteniendo las restantes directivas. La SPA comparte esa allowlist;
no se agregan otros orígenes ni se carga el proveedor en otras pantallas. La carga ocurre solo
al montar player autorizado, no al entrar a cualquier página. Mantener navegación
y chat funcionales si la carga externa falla. El player requiere identificación
de origen/referer; para iframe se propone `referrerPolicy='strict-origin'`, sin ruta
o query privadas. Revisar la política efectiva y error 153 en navegador real; no
confundir un doble de API con comprobación de cabeceras o reproducción del proveedor.

La base anterior a T038 tenía meta referrer `no-referrer` y carecía de frame-src
para YouTube. T038 implementa la siguiente decisión:
conservar privacidad general y asignar `referrerPolicy='strict-origin'` tanto al
iframe como al script oficial; no usar noreferrer para abrir el ensayo. Comprobar
Referer efectivo solo con el origen de Academia, sin ruta, query o identificadores,
y el parámetro origin construido desde la ubicación confiable, nunca del cuerpo.
YouTube requiere identificación y recomienda strict-origin-when-cross-origin;
strict-origin por elemento es la elección del proyecto para no enviar rutas ni
siquiera al mismo origen. No se presume que origin sustituya Referer en web.
[Requisito oficial](https://developers.google.com/youtube/terms/required-minimum-functionality#api-client-identity-and-credentials),
[política por elemento](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Referrer-Policy#integration_with_html).

T038 verifica scripts/frames y el Referer de la solicitud del script en Chromium con respuestas simuladas. T039 verificará la integración real del proveedor. Para ambos, la allowlist es
una propuesta mínima, no una compatibilidad ya demostrada. Si aparece un recurso
necesario bloqueado, identificarlo y revisar su origen exacto antes de ampliar CSP;
no usar comodines o desactivar políticas. El tráfico dentro del iframe pertenece
al contexto del proveedor; no añadir sus hosts de segmentos como relay del backend.

El video viaja del proveedor al navegador, nunca desde el VPS de Academia como
relay. No usar Google Analytics, chat YouTube o grabación automática como parte
del incremento. Logs propios no incluyen ID/enlace privado de ensayo, cookies,
texto libre o credenciales; el ID no se trata como contraseña de acceso exclusivo.

## Pruebas y respaldo

Unitarias/PG/HTTP/E2E: matriz propia de permisos y exactitud μs, revisión/replay,
set/clear, rechazo de HTML/URL, cambio docente, fin de clase, player tardío/timeout,
logout y CSP. Dobles del player prueban interfaz y teardown, **no YouTube real**.
Prueba humana/autorizada separada confirma emisión/reproducción y limitación de
referencia externa compartida. Cuenta/señal disponibles siguen siendo prerequisitos
reales; no se declara G-V005 pasado por completar este contrato.

Backup conserva solo referencia/revisiones/atribución/eventos; no contiene video,
cuenta YouTube, grabaciones o señales. Tras restore, accesos propios invalidados,
player no se monta sin nueva autorización y no inicia emisión automáticamente.
D13 y acuerdos externos siguen pendientes; no se restaura ni reabre por el borrador.

Fuentes oficiales consultadas para el diseño: [IFrame API](https://developers.google.com/youtube/iframe_api_reference),
[parámetros](https://developers.google.com/youtube/player_parameters).
La [privacidad de YouTube](https://support.google.com/youtube/answer/157177?hl=es)
explica el límite del enlace; no se atribuye autorización por matrícula al proveedor.
Reconsultadas el **2026-11-19** junto al requisito de identificación anterior.
Timeout/backoff, revisión, permisos, no SSRF y decisiones CSP/referrer de Academia
son decisiones propias de integración, no garantías ofrecidas por YouTube.

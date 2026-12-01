# T080 — Observación de gestión, chat y moderación

2026-11-22, America/Lima. **T080 COMPLETADA: ENSAYO CON GUÍA Y LIMITACIONES**.
[Registro final y agregados](t080-results.json). No equivale a aprobar todos los
pasos H01–H12 ni a cerrar SC-007 o la aceptación integral del spec.
El responsable confirmó en esta conversación disponibilidad y consentimiento
específico para 005, con registro de acciones/dificultades sin nombres. Indicó
que usarán esta laptop con ratón y teclado. Es una declaración del responsable;
aclaró inicialmente que faltaban inicio, chat, moderación y finalización. Su
declaración anterior de H01–H12 completos, incluida repetición con teclado, quedó
rectificada tras contrastarla con el estado del laboratorio. No se usa como pase.
Después comunicó «no falló nada» y Windows 11. El segundo contraste corrobora
inicio, cuatro mensajes, silencio y rehabilitación; siguen sin constar ocultación
y finalización en ese checkpoint. El reporte final «listo ahora sí funcionó todo
correcto», tras las instrucciones de H07/H10, coincide con HIDE/FINISH y una clase
FINISHED. Navegador: Google Chrome; coincidencia docente/responsable no comunicada.

El consentimiento de materiales no se reutiliza. No se graba pantalla/audio/video
ni se registran nombres, correos, contraseñas, cookies o contenido personal.
Cualquier participante puede retirarse. Si deja de consentir, detener su recorrido.

## Preparación

Usar un laboratorio temporal nuevo, cuentas ficticias de docente/alumno/admin y
matrícula sintética vigente en el mismo grupo. Entregar las credenciales por un
archivo privado local, nunca por este documento o un commit. La web se liga solo
a loopback; el laboratorio conserva datos mientras dure el ensayo y no se usa
como una demo persistente con D13 sin resolver.

Separar sesiones con perfiles de navegador o ventanas privadas distintas. No usar
dos pestañas del mismo perfil para representar cuentas diferentes. El responsable
de moderación puede ser el docente autorizado; registrar si desempeña ambos roles.
Antes de empezar, el facilitador confirma que cada participante sigue aceptando.

El facilitador lee objetivos y observa, sin indicar cada clic. Si ayuda, anota
qué ayuda dio y en qué paso. Registrar navegador/SO/dispositivo reales y qué pasos
se hicieron con ratón o solo teclado; un viewport emulado no acredita móvil físico.
Los tiempos, si se anotan, son descriptivos y no latencia del servidor ni un umbral
de usabilidad acordado. El recorrido usa textos inventados, no archivos privados.

## Guion de observación

| Paso | Actor y objetivo | Resultado esperado | Resultado humano |
| --- | --- | --- | --- |
| H01 | Docente entra a `/clases` y localiza el grupo de ensayo | Identifica grupo y acción para preparar | Acceso a preparación corroborado; con guía de acceso/guion; modalidad por paso no registrada |
| H02 | Docente prepara una sesión con título ficticio y revisa el estado | PREPARED, sin iniciar automáticamente | CREATE/EDIT y PREPARED corroborados; con guion; modalidad por paso no registrada |
| H03 | Docente inicia explícitamente y trata de iniciar otra del grupo | Una LIVE; conflicto comprensible para la segunda | START corroborado; intento/conflicto de segunda LIVE y ayuda/modalidad sin desglose |
| H04 | Alumno entra a la clase y reconoce el estado del video | Chat disponible; video no configurado, sin confundirlo con emisión | NO OBSERVADO |
| H05 | Alumno envía texto ficticio; docente lo recibe | Confirmación y actualización comprensibles, sin duplicado | Cuatro SEND corroborados; recepción por docente y ayuda/modalidad sin desglose |
| H06 | Alumno desconecta brevemente su ventana y vuelve a entrar | Estado de conexión claro; confirmados recuperados sin reenvío automático | NO OBSERVADO |
| H07 | Responsable oculta un mensaje de ensayo | Se ve ocultación; el original no reaparece al consultar/recargar | LOGRADO CON GUÍA: resultado correcto comunicado tras instrucción de ocultar/recargar; HIDE 1 y ocultos 1 corroborados |
| H08 | Responsable silencia al alumno; alumno intenta enviar y sigue leyendo | Rechazo comprensible del envío nuevo; lectura disponible | MUTE corroborado; lectura/rechazo y ayuda/modalidad sin desglose |
| H09 | Responsable rehabilita al alumno; alumno envía otro texto | Se permite el envío nuevo tras confirmación | UNMUTE y SEND corroborados; orden/ayuda/modalidad sin desglose |
| H10 | Docente finaliza; alumno consulta y trata de enviar | Historial de solo lectura; no nuevo envío ni reapertura | LOGRADO CON GUÍA: resultado correcto comunicado tras instrucción de finalizar/comprobar lectura; FINISH 1 y FINISHED 1 corroborados |
| H11 | Alumno cierra sesión y se vuelve a entrar con el otro rol | No reaparecen borradores o datos de la sesión anterior | NO OBSERVADO |
| H12 | Repetir acceso, navegación de controles y envío usando solo teclado | Foco visible y controles utilizables; registrar ayuda/barreras | NO OBSERVADO |

Para H06 puede cerrarse y reabrirse la ventana del alumno. Si se usa el modo
Offline de DevTools, aplicarlo solo a esa ventana, no detener el servidor ni
modificar el acceso del resto. Registrar qué variante se usó; cerrar ventana no
equivale a observar todos los estados de una caída TCP.

No hay reproducción externa en T080. YouTube/OBS, limitaciones del enlace externo
y detención manual del emisor corresponden a T039/T081. Un mensaje de video no
configurado o una prueba automatizada no cierra esos recorridos.

## Ficha anónima para completar

| Campo | Registro actual |
| --- | --- |
| Fuente del consentimiento | Declaración del responsable en esta conversación, 2026-11-22 |
| Roles previstos | D01 docente; A01 alumno; R01 responsable autorizado |
| Responsable es también docente | NO COMUNICADO; no se infiere quién ocupó cada cuenta |
| Entorno/versión | Laboratorio temporal `classes-human-28aa22320f9a`, base local `0a22bd3`; fuentes actuales montadas, API compilada; web `http://localhost:5173/clases` |
| Dispositivo/modalidad previstos | Esta laptop, ratón y teclado |
| Navegador/SO realmente usados | Google Chrome y Windows 11 comunicados |
| Pasos realizados con solo teclado | NO ACREDITADOS; declaración global anterior rectificada; sin nuevo desglose |
| Móvil físico | NO OBSERVADO |
| Resultados por paso | Flujo de gestión/chat/moderación ejecutado; HIDE y FINISH finales corroborados. H04/H06/H11/H12 y conflicto de H03 sin resultado específico |
| Dificultades y ayuda | No fallos comunicados. CON GUÍA del agente: acceso, guion y pasos de inicio/chat/moderación/cierre; no se acredita ejecución autónoma |
| Incidencias y repetición tras corrección | Primeros reportes globales no coincidían con operaciones pendientes; se guiaron y completaron. Sin cambio de producto durante el ensayo |
| Revisión final con responsable | Resultado correcto comunicado tras completar H07/H10; cierre solicitado previamente |

Para cada paso anotar SIN AYUDA, CON AYUDA, NO LOGRADO o NO OBSERVADO, rol anónimo,
modalidad, dificultad y ayuda concreta. Si el responsable comunica los resultados,
atribuirlos como observación comunicada; no presentarlos como observación directa
del agente. No adjuntar grabaciones ni credenciales.

T080 registra una observación consentida real de gestión/chat/moderación con guía;
queda completada como tarea de ensayo, con los resultados y límites anteriores.
No se convierte el reporte global en aprobación de cada paso o modalidad.
SC-007 permanece parcial: pasos sin resultado específico, teclado/móvil no
acreditados y ensayo audiovisual T081 se conservan en la revisión de aceptación
T085/T086. T080 no sustituye T081, D13 ni la aceptación integral del spec.

## Acceso preparado y comprobado

El 2026-11-22 se creó un esquema nuevo, sin clases previas, con tres cuentas
ficticias y un alumno con matrícula sintética vigente en «Grupo de ensayo T080».
La prueba de preparación pasó (1/1); lint API pasó. La comprobación desde Windows
verificó login, `/me` y grupos para los tres roles, sin guardar cookies o claves en
esta evidencia. Esto acredita preparación técnica, no los pasos H01–H12.

La web publica únicamente `127.0.0.1:5173`. API, BD y correo no publican puertos.
Docker Desktop necesitó una red de acceso adicional para la web; la red de datos
permanece interna. Se verificó el puerto desde Windows después de corregir ese
arranque. No se regeneraron cuentas tras entregar el acceso.

Credenciales en el archivo privado local del laboratorio, fuera de Git y de la web.
Los cuatro servicios de este proyecto quedaron detenidos al cerrar el recorrido,
sin borrar volumen o evidencias. No reutilizar el laboratorio
para producción o como demo persistente sin resolver D13.

## Contraste del recorrido parcial

La lectura técnica, sin recuperar textos ni identidades, mostró una clase
PREPARED, un comando CREATE, uno EDIT y cero mensajes u ocultaciones. Esto
corrobora operaciones parciales y no acredita ayuda, modalidad o usabilidad.
Ante esa diferencia el responsable aclaró: «Falta realizar inicio, chat,
moderación y finalización». H03–H10 permanecen pendientes; H11–H12 necesitan
resultado concreto al terminar. Se conserva el mismo acceso y los datos creados.

En un segundo reporte indicó «no falló nada» y Windows 11. El contraste posterior
mostró dos clases (LIVE 1, CANCELLED 1), CREATE 2, EDIT 1, START 1, CANCEL 1,
SEND 4, MUTE 1 y UNMUTE 1; cuatro mensajes y cero ocultos. No consta FINISH.
La cancelación de la otra sesión no equivale a finalizar la clase en vivo.
Se indicó completar H07 y H10 en la clase LIVE, y comprobar ocultación e historial
de solo lectura desde el alumno. El reporte global no se convierte en resultados
por paso ni acredita recepción, intento rechazado, reconexión o modalidad teclado.

## Cierre del ensayo

Tras las instrucciones específicas de ocultar/recargar y finalizar/comprobar
historial, el responsable comunicó «listo ahora sí funcionó todo correcto».
El contraste final mostró FINISHED 1 y CANCELLED 1; CREATE 2, EDIT 1, START 1,
FINISH 1, CANCEL 1, SEND 4, HIDE 1, MUTE 1 y UNMUTE 1; cuatro mensajes y uno
oculto. No se recuperaron textos ni identidades ni se ejecutaron comandos de
negocio por el agente para completar la prueba. El reporte humano acredita el
resultado comunicado de las comprobaciones finales; los agregados corroboran
las operaciones, no observan directamente la pantalla del alumno.

No hay fallos nuevos comunicados. La ayuda proporcionada queda registrada y
la ausencia de resultados específicos se mantiene explícita en la tabla.

# Alcance del MVP de academia-virtual

<!-- capacity-targets-20261127 -->
> **Aclaración vigente del responsable, 2026-11-27:** objetivo de **2500 usuarios
> concurrentes en matrícula y 500 en clases**, ambos sin acreditar. Prevalece sobre
> la interpretación anterior de 2500 activos agregados. La coincidencia de ambas
> cargas requiere un ensayo conjunto; no se presume aprobada. Los históricos no
> cambian. [Protocolo inicial de matrícula](../load-tests/enrollment/README.md).

**Vigente al 2026-11-15**, según solicitud confirmada y
[constitución 1.2.1](../.specify/memory/constitution.md). Identidad conserva sus
checkpoints y aceptación integral pendiente; oferta [002](../specs/002-oferta-academica/tasks.md)
tiene sus cuatro historias con [puerta automática aprobada](../specs/002-oferta-academica/evidence/automated.md)
y [recuperación aislada verificada](../specs/002-oferta-academica/evidence/recovery.md).
Su observación humana SC-002/T073 y aceptación integral siguen pendientes.
El núcleo local de reservas/matrícula, vencimiento, conciliación y administración
003 está implementado y [verificado en T084](../specs/003-reservas-ordenes-matricula/evidence/acceptance.md).
El [CI configurado T085](../specs/003-reservas-ordenes-matricula/evidence/t085.md) no acredita
ejecución remota; [T086](../specs/003-reservas-ordenes-matricula/evidence/recovery.md)
acredita upgrade y restore aislados. Proveedor real, humanos integrados, operación de
24 horas, video y capacidad objetivo siguen pendientes. [Planificación detallada](planificacion/reservas-capacidad.md) y
[backlog](planificacion/tasks.md). Evidencia histórica de 1000 intacta, T103 ejecución/informe completa.

## Objetivo y restricciones

Construir una academia virtual como trabajo final de curso durante cuatro meses, con
desarrollo local. Se requieren **al menos 15 000 cuentas registradas** y se plantea
**2500 usuarios concurrentes activos**, pendiente de demostrar bajo escenario y rúbrica
D10. Cuentas persistidas, usuarios activos, solicitudes en vuelo/RPS e inventario/tasa
de reservas son magnitudes diferentes. Oferta mantiene capacidad configurada 1–50
por grupo (PA-04). El catálogo 002 conserva capacidad sin disponibilidad calculada;
el recorrido de reserva 003 calcula reservas, ocupación y disponibilidad por separado.

El presupuesto de infraestructura y servicios es **S/300 en total**, destinado al despliegue
y las pruebas necesarias. No financia una operación permanente. Las decisiones de alojamiento
deben considerar duración, transferencia, almacenamiento y pruebas, sin asumir servicios
gratuitos ni precios todavía no comprobados.

## Funcionalidades y estado verificado

| Área | Alcance | Estado y pendientes |
| --- | --- | --- |
| Identidad | Registro, verificación, sesiones, recuperación y administración implementados; un rol y permisos backend. | T104/T108, bootstrap histórico, SMTP real/costo; no aceptación integral. |
| Oferta académica | Cuatro historias implementadas: preparación, publicación/consulta, mantenimiento y grupos propios del docente; horarios America/Lima, capacidad 1–50, revisión docente, retiro previo y cancelación terminal. | T073 humano y T074 integral pendientes; H-CAP-01 corregido automáticamente. PA-01–PA-05/E1 y capacidad 1–50 conservados. 003 añade coordinación de compromisos en sus participantes, sin convertir el catálogo 002 en inventario financiero. |
| Reserva, orden y matrícula | Reserva previa de 24 h exactas, varios cursos todos o ninguno, precio por curso/PEN conservado, orden desglosada/pago total/matrícula por curso/grupo. Una orden con reservas vigentes por alumno y un grupo por curso, sin duplicados vigentes. Prioridad registrada por servidor; elegibilidad visible/docente/revisión/precio/capacidad al confirmar antes de fecha inicial America/Lima. D06 impide conflictos efectivos propios, contiguos permitidos. Vigencia de matrícula hasta fin de fecha final original. Alumno propio, administrador consulta/seguimiento; docente/visitante sin acceso financiero. | Implementado y verificado localmente en 003/T084: reserva, orden, recuperación, vencimiento y administración. Oferta oculta conserva compromisos/plazo y pausa pago/confirmación total. Bloqueantes vigentes o incidencias impiden cambios estructurales/cancelación; textos/docente según reglas aprobadas. Historial no revive. T042 humana favorable solo en computador; T083/T089/T094 pendientes. D02/D10/D13 no aprobadas. |
| Pago | Mercado Pago Checkout Pro / Orders API elegido para sandbox el 2026-11-30. Pago total por orden; solo verificación antes de vencer permite matrícula. Tardío o sin plaza válida: conciliación sin matrícula ni extensión de plazo. | Núcleo local probado con simulación y adaptador sandbox implementado. Validación externa T056–T059/D02 pendiente; ver [guía](api/mercadopago-sandbox.md). Sin configuración no se inicia pago. Economía fuera del incremento y cobros reales bloqueados. |
| Materiales | Acceso a materiales por curso sujeto a autorización. | Formatos, límites, almacenamiento y reglas de publicación. |
| Clase en vivo | Ensayo de emisión OBS → YouTube Live; alumno espectador con chat propio. Aula/referencia autorizadas por Academia, enlace externo compartible. | Calidad, reproducción real, controles propios, límites externos y costo según V05/constitución 2.0.0; Cloudflare fuera del MVP. |
| Paneles | Vistas básicas para cada rol según sus operaciones autorizadas. | Acciones y datos mínimos por panel. |

## Exclusiones de esta etapa y del MVP

T087 sincroniza documentación con la evidencia existente; no ejecuta observación
humana, smokes, cargas ni añade funciones o infraestructura.
Los [smokes de planificación](planificacion/evidence/2026-10-23-smokes.md), el perfil
local 10/25 preparado y la evidencia histórica de carga conservan sus estados.
No se contratan servicios ni se despliega.

Quedan fuera del MVP, salvo modificación explícita del alcance:

- Audio, cámara o transmisión de pantalla de alumnos en las clases.
- Grabación automática, biblioteca de grabaciones y garantías contra copia de pantalla.
- Operación permanente financiada con S/300 o infraestructura no justificada por
  mediciones. Las 15 000 cuentas son población, no un requisito de 15 000 concurrentes.
- Funciones adicionales como exámenes, certificados o aplicaciones móviles nativas.
- Microservicios, Kubernetes, Redis y balanceadores sin una necesidad comprobada.

## Propuesta técnica inicial

Las elecciones siguientes distinguen base técnica e implementación funcional.
Docker Compose, identidad y oferta cuentan con validación local registrada. Los
dominios de reservas/matrícula tienen checkpoint local en 003; las integraciones
externas mantienen sus puertas.

| Componente | Propuesta | Validación necesaria |
| --- | --- | --- |
| Frontend | React, TypeScript y Vite; identidad, oferta y matrícula integradas. | Recorridos E2E locales de identidad/oferta/matrícula comprobados; humanos integrados, reproducción/video y aceptación integral pendientes. |
| Backend | NestJS y TypeScript; monolito modular con identidad/usuarios/autorización/oferta/matrícula. | Reglas, permisos y carreras locales comprobados en T084. Capacidad global no demostrada. |
| Datos | PostgreSQL y Prisma; siete migraciones aditivas hasta 0007. | Cuatro de identidad, 0005 académica y 0006–0007 de matrícula. Upgrade desde 0005 y restore ficticio T086 comprobados; D13 operativo pendiente. |
| Chat | Socket.IO con autorización por clase. | Aislamiento de clases, reconexión y carga definida. |
| Video | OBS del docente → YouTube Live de prueba; referencia versionada y player con aviso de límite externo. | Integración/ensayo propios D07/D08 pendientes; no acredita revocación del enlace YouTube por matrícula. Cloudflare posterior. |
| Entorno local | Docker Compose con PostgreSQL, Mailpit, API y web. | Arranque y verificaciones locales comprobados en `47c8338`; no acredita funcionalidades ni producción. |
| Publicación propuesta | VPS, Nginx/HTTPS y acceso controlado durante apertura de matrícula, manteniendo monolito/PostgreSQL. | D09/D10/D13, costo total y pruebas desde otro equipo; sin despliegue ni contratación. AWS se evaluará después, no se adopta. |

La elección de Mercado Pago para sandbox del 2026-11-30 sustituye Izipay para esta
integración; Izipay había sustituido a Culqi el 2026-09-23. No acredita
contratación ni capacidad ilimitada. La integración del proveedor debe quedar separada
de las reglas de órdenes y matrículas para permitir sustituirlo. Los pendientes y el
contexto de esta decisión se registran en D02 de decisiones pendientes.

El diseño debe conservar límites de módulos que permitan evolucionar sin anticipar
infraestructura distribuida. La viabilidad del ensayo exige emisión autorizada, reproducción real, negativas
de recursos propios y registro de límites externos/tráfico. La protección multimedia
completa se exige antes de anunciar un incremento posterior como video protegido. Esa prueba no demuestra por sí sola la carga combinada ni el objetivo de 2500 activos.

## Evidencia requerida para la capacidad

| Escenario | Carga que debe describirse | Evidencia específica |
| --- | --- | --- |
| Reservas/matrícula | Población ≥15 000 cuentas ficticias; k6 desde otro equipo contra VPS; usuarios activos y peticiones en vuelo medidos; pagos simulados. | Último cupo, reserva de 24 h, reinicios, vencimiento/pago/cancelación, duplicados, latencia/errores, cupos finales y matrícula única según reglas aprobadas. |
| Chat | Clases/grupos, conexiones, mensajes y reconexiones con cliente compatible con Socket.IO. | Autorización, entregas, latencia, errores y recursos consumidos. |
| Video | Emisiones simultáneas con OBS y reproducción real de YouTube Live; calidad, consumidores y protocolo de prueba por validar. | Tráfico observable, fallos, reproducción y acceso; sin extrapolar un ensayo aislado al objetivo agregado de 2500 activos. |

Cada informe debe registrar versión del código, infraestructura, scripts/configuración,
duración, carga alcanzada, latencia, errores, consumo de recursos y consistencia de matrículas
o su no aplicabilidad justificada. Los usuarios virtuales no equivalen automáticamente a
solicitudes por segundo. Abrir páginas no demuestra reproducciones simultáneas.

El escenario de aceptación de 2500 usuarios activos, sus umbrales y duración se acordarán según
la rúbrica del profesor. No se extrapolarán pruebas separadas a una carga combinada sin
medirla. La integración de pagos se validará aparte en el sandbox de la pasarela.

## Orden de trabajo

La primera funcionalidad implementada fue
[identidad, autenticación y acceso por roles](../specs/001-identidad-acceso-roles/spec.md):
acceso de administrador, docente y alumno, sesión y denegación de operaciones ajenas al rol.
La oferta 002 y matrícula 003 incorporan permisos y propiedad en backend. El acceso
a materiales, video y chat requiere todavía sus implementaciones específicas.

La viabilidad del video debe investigarse al inicio del proyecto, antes de cerrar la
arquitectura y contratar alojamiento. Los incrementos siguientes abarcarán integración real de pagos, materiales y clases/chat/paneles,
según dependencias y resultados de esa investigación.

Las decisiones abiertas se mantienen en [decisiones pendientes](decisiones-pendientes.md).

## Alcance audiovisual aprobado V05

Constitución 2.0.0 y [adopción](../specs/005-clases-chat/evidence/video-scope-adoption.md):
YouTube de prueba, permisos propios intactos y límite de enlace compartible explícito.
No se incluye Cloudflare en 005/006/007 ni se acredita prueba real por aprobar el alcance.
Los registros anteriores describen sus checkpoints; validación académica pendiente si
afecta evaluación, sin cambiar metas ≥15.000 cuentas/2.500 activos ni D10/D13.

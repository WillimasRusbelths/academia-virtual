# 05. Restricciones

<!-- capacity-targets-20261127 -->
> **Aclaración vigente del responsable, 2026-11-27:** objetivo de **2500 usuarios
> concurrentes en matrícula y 500 en clases**, ambos sin acreditar. Prevalece sobre
> la interpretación anterior de 2500 activos agregados. La coincidencia de ambas
> cargas requiere un ensayo conjunto; no se presume aprobada. Los históricos no
> cambian. [Protocolo inicial de matrícula](../../load-tests/enrollment/README.md).

> Actualizado 2026-10-23: [requisitos RC, decisiones RA y escenarios RE](../planificacion/reservas-capacidad.md).

Se distinguen obligaciones del proyecto, decisiones
técnicas vigentes y propuestas aún sujetas a validación. Fuentes principales:
[constitución 1.1.0](../../.specify/memory/constitution.md),
[alcance](../alcance-mvp.md), [decisiones](../decisiones-pendientes.md),
[plan de identidad](../../specs/001-identidad-acceso-roles/plan.md) y su actualización R12.

| ID | Tipo | Restricción / decisión respaldada | Estado y consecuencia |
| --- | --- | --- | --- |
| RT01 | Curso y proceso | Trabajo final de cuatro meses, desarrollado por una persona; avanzar por funcionalidades pequeñas mediante Spec Kit, con documentos en español y aceptación verificable. | Constitución I y plan. La rúbrica completa sigue pendiente D10. |
| RT02 | Presupuesto | S/300 **en total** para infraestructura, despliegue y pruebas necesarias; no presupuesto mensual ni financiación de operación permanente. | Constitución y D09. Alojamiento, correo y transferencia de video necesitan estimación sustentada antes de contratar. |
| RT03 | Tecnología y estructura | React/TypeScript/Vite; NestJS/TypeScript como monolito modular; npm workspaces; PostgreSQL 16 y Prisma. | Plan, manifests/lockfile y verificación Docker. Base instalada/probada, sin funciones de negocio. No cambiar de motor ni introducir un proyecto nuevo. |
| RT04 | Entorno y despliegue | Docker Compose como entorno principal con PostgreSQL 16.14, Mailpit, API y web Linux. Publicación futura con Nginx/HTTPS. | Motor Linux y pruebas locales en [verificación Docker](../../ops/docker/verification.md). No acredita producción ni ejecución del workflow remoto. |
| RT05 | Complejidad | No añadir microservicios, Kubernetes, Redis o balanceadores sin necesidad comprobada. Separar ≥15 000 cuentas registradas del objetivo de 2500 activos; dimensionar por mediciones. | Constitución y plan: proceso Nest único, persistencia común por entorno y ejecutor interno para correo. |
| RT06 | Pago externo | Izipay elegida desde 2026-09-23; separar adaptador del proveedor de órdenes/matrículas. Probar carga con pagos simulados y la integración aparte en sandbox, sin cobros reales. | Constitución V–VII y D02. Tarifas, límites, sandbox y Yape pendientes; no se supone integración, disponibilidad ilimitada ni modalidad comercial. |
| RT07 | Correo | Captura local con Mailpit sin envío real; futura salida SMTP por configuración con TLS/remitente/DNS y cuota verificados. | Plan/research R07–R08, con ejecución local mediante Compose. No hay proveedor contratado ni gratuidad garantizada. |
| RT08 | Video y participación | Ensayo OBS → YouTube Live; alumnos espectadores con chat propio, sin audio/cámara/pantalla. V05/constitución 2.0.0 mantiene Cloudflare fuera del MVP. | Probar reproducción real, controles propios de referencia/aula y límites del enlace externo; no prometer revocación multimedia por matrícula o impedir grabaciones. Sin grabación automática. |
| RT09 | Entornos y datos | Separar configuración, secretos y datos de desarrollo, demo y producción; no versionar credenciales; usar datos ficticios y migraciones controladas. | Constitución IX–X. No obliga a mantener servidores permanentes por entorno. Restauración demostrada requerida antes de demo persistente/publicación. |
| RT10 | Alcance y reglas pendientes | Al menos 15 000 cuentas y capacidad de grupo 1–50 (002); un rol por cuenta. Reserva previa al pago de 24 h exactas desde confirmación servidor. Sin exámenes, certificados ni apps nativas. Un pago por orden y matrícula por curso siguen siendo propuestas. | Alcance, identidad y D01–D06/D12. No implementar reservas, reembolsos, vigencia o permisos académicos sin especificarlos; ninguna población prevista acredita concurrencia. |
| RT11 | Aceptación y evidencia | 2500 usuarios concurrentes en matrícula y 500 en clases son objetivos por validar con escenarios reproducibles, criterios y duración acordados con el profesor. | Constitución XI y D10. No se sustituyen pruebas de carga por builds, arranque Docker, páginas abiertas o ensayos de compatibilidad. |

Las versiones puntuales y resultados del entorno se mantienen en
[compatibility.md](../../ops/docker/compatibility.md) y el lockfile. Este documento no fija
versiones diferentes ni declara resueltas la auditoría de dependencias, la
operación recuperable o las condiciones comerciales de las integraciones.

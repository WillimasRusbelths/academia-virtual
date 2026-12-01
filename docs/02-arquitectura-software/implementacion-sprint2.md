# Arquitectura implementada — corte del Sprint 2

Actualización del 2026-11-30: Mercado Pago Checkout Pro / Orders API sustituye
Izipay para el sandbox de presentaciones. Adaptador y enlace de checkout
implementados; pago externo y notificaciones aún pendientes de validación.
Ver [guía actual](../api/mercadopago-sandbox.md). Las menciones a Izipay del corte
anterior se conservan como antecedentes, sin acreditar integración externa.

<!-- capacity-targets-20261127 -->
> **Aclaración vigente del responsable, 2026-11-27:** objetivo de **2500 usuarios
> concurrentes en matrícula y 500 en clases**, ambos sin acreditar. Prevalece sobre
> la interpretación anterior de 2500 activos agregados. La coincidencia de ambas
> cargas requiere un ensayo conjunto; no se presume aprobada. Los históricos no
> cambian. [Protocolo inicial de matrícula](../../load-tests/enrollment/README.md).

Revisión documental: **2026-11-27, America/Lima**. Contrasta código y evidencias
existentes; no ejecuta nuevamente carga, integraciones, recuperación ni observación
humana. Los resultados conservan la fecha y el alcance de sus informes originales.

## Decisiones que se mantienen

Se implementa **un monolito por capas organizado en módulos**, con **Clean Architecture**
para dirigir las dependencias hacia contratos de aplicación y reglas de dominio
(R01). React es la presentación web; NestJS compone un backend; PostgreSQL es la
fuente persistente. Los contenedores Docker no son microservicios. Las carpetas
`apps/api` y `apps/web` corresponden a backend y frontend; esos nombres no definen
el enfoque arquitectónico.

El objetivo del proyecto sigue siendo ≥15 000 cuentas, 2500 usuarios concurrentes
en matrícula y 500 en clases, sin capacidad acreditada. La consigna del Sprint 2 menciona una carga
progresiva hasta 2000 VU: es un ensayo académico pendiente, no una reducción del
objetivo del proyecto ni evidencia de los objetivos por actividad. El histórico T103 de 1000 VU se
conserva, con sus incumplimientos. Presupuesto: S/300 totales, sin contratación nueva.

## Estructura comprobable

```text
apps/
  api/src/
    main.ts                 arranque HTTP y documentación local
    app.module.ts           composición de módulos, contratos y adaptadores
    http/                   transporte, errores, cookies, salud y OpenAPI
    infrastructure/         configuración, pool y protocolos transaccionales
    modules/
      identity/             login, registro, verificación y recuperación
      users/                perfil y administración de cuentas
      authorization/        permisos, resolución y revalidación de sesión
      academic-offering/    cursos, grupos, horarios y publicación
      enrollment/           reservas, órdenes, núcleo de pagos y matrículas
      materials/            intención, bytes, publicación y descarga de archivos
      classes/              gestión, referencia de video, chat y moderación
      mail/                 correo persistido y transporte SMTP
      audit/                trazabilidad de cambios y acciones
  web/src/
    app/                    rutas, sesión, clientes HTTP y marco de navegación
    features/               pantallas y flujos, incluidos paneles por rol
    shared/                 componentes, estilos y contratos reutilizables
```

Los módulos incorporan `entrypoints`, `application`, `domain`, `infrastructure`
y `public` según su responsabilidad; no necesitan una carpeta vacía por capa.
Órdenes, pagos y matrícula son capacidades de `enrollment`, y chat pertenece a
`classes`: los componentes conceptuales no exigen un módulo Nest separado.

## Diagrama actual de ejecución

Las líneas sólidas representan colaboración implementada localmente. Las
discontinuas señalan integración/operación externa aún no acreditada.

```mermaid
flowchart TB
  persona[Alumno / Docente / Administrador] --> web[Frontend React · apps/web]
  subgraph laptop[Entorno local Docker Compose]
    web -->|HTTP JSON y binarios| http[API NestJS · apps/api]
    web <-->|Socket.IO · solo WebSocket| socket[Transporte de chat]
    http --> identidad[Identidad · usuarios · autorización]
    http --> oferta[Oferta académica]
    http --> matricula[Reservas · órdenes · núcleo de pagos · matrícula]
    http --> materiales[Materiales]
    http --> clases[Clases · referencia de video · moderación]
    socket --> clases
    identidad --> datos[Adaptadores y protocolos transaccionales]
    oferta --> datos
    matricula --> datos
    materiales --> datos
    clases --> datos
    datos --> pg[(PostgreSQL · datos y bytes de materiales)]
    identidad --> correo[Entregas persistidas y ejecutor SMTP]
    correo --> pg
    correo --> mailpit[Mailpit · captura local]
    http --> docs[Swagger UI y JSON OpenAPI · desarrollo/test]
  end
  matricula --> mercadoPago[Mercado Pago · adaptador sandbox, validación externa pendiente]
  correo -.-> smtp[SMTP externo · operación pendiente]
  clases -.-> youtube[YouTube Live · ensayo externo pendiente]
  docente[Docente con OBS] -.-> youtube
  youtube -.->|Reproducción externa| web
```

`http`, `socket` y los módulos son partes del mismo backend, no procesos
independientes. La línea a PostgreSQL resume adaptadores; la base de datos no llama
a Izipay, SMTP o YouTube. Los bytes de materiales se persisten en PostgreSQL en el
alcance actual de 004; no hay un almacén de objetos externo implementado.

## Dependencias y ejemplo para la exposición

```mermaid
flowchart LR
  entrada[Entrada HTTP / CLI] --> aplicacion[Casos de uso y contratos]
  aplicacion --> dominio[Reglas de dominio]
  adaptador[Adaptador PostgreSQL / SMTP / Argon2] --> aplicacion
  raiz[AppModule · composición] --> entrada
  raiz --> adaptador
```

Las flechas anteriores son dependencias de código, diferentes de las llamadas
en ejecución del primer diagrama. Ejemplo real de sesión:

| Responsabilidad | Código | Qué demuestra |
| --- | --- | --- |
| Entrada | [LoginController](../../apps/api/src/modules/identity/entrypoints/http/login.controller.ts) | Adapta JSON y transforma el secreto de sesión en cookie HttpOnly |
| Aplicación | [Login](../../apps/api/src/modules/identity/application/login.ts) | Coordina credenciales, límites y persistencia mediante contratos |
| Dominio | [Reglas de acceso](../../apps/api/src/modules/identity/domain/access.ts) | Elegibilidad/caducidad evaluadas con hechos y tiempo recibidos |
| Adaptador | [PostgresSessionStore](../../apps/api/src/modules/identity/infrastructure/session-store.ts) | Implementa persistencia de sesiones; no se llama directamente desde React |
| Composición | [AppModule](../../apps/api/src/app.module.ts) | Inyecta implementaciones y conecta capacidades públicas de módulos |

La cadena de autorización usa [SessionLookup](../../apps/api/src/modules/authorization/application/session-lookup.ts)
y [AccessGuard](../../apps/api/src/modules/authorization/entrypoints/http/access.guard.ts).
No se presenta la regla de caducidad como si fuera todo el algoritmo de login.

## Funcionalidades y límites comprobados

| Área | Estado local y evidencia | Límite que permanece |
| --- | --- | --- |
| Identidad/usuarios | Siete historias con checkpoints; [revisión de identidad](../../specs/001-identidad-acceso-roles/evidence/acceptance.md) | Diez participantes, aceptación integral y hallazgo histórico CLI conservan su estado |
| Oferta | Cuatro historias automatizadas; [aceptación parcial](../../specs/002-oferta-academica/evidence/acceptance.md) | Aceptación humana integral pendiente |
| Reservas/matrícula | Selección, cupos, plazo de 24 h, órdenes, pagos verificados simulados y seguimiento; [T084](../../specs/003-reservas-ordenes-matricula/evidence/acceptance.md) | Izipay sandbox/cobros externos, capacidad y operación no acreditados |
| Materiales | Subida/validación/publicación/descarga, permisos y restore local; [cierre técnico](../../specs/004-materiales-estudio/evidence/final-acceptance.md) | Operación externa, capacidad y modalidades humanas conservan pendientes |
| Clases/chat | HTTP/Socket.IO/PG reales, historial y moderación; [revisión 005](../../specs/005-clases-chat/evidence/final-acceptance.md) | Player/proveedor simulado; YouTube/OBS reales y aceptación integral pendientes |
| Pantallas índigo | Paneles y recorridos de los tres roles; [aceptación local 006](../../specs/006-pulido-aplicacion/evidence/final-acceptance.md) | Aceptación local de pulido, no del MVP completo ni producción |
| Documentación REST | [88 operaciones OpenAPI y Swagger UI](../api/README.md) | No documenta eventos Socket.IO como REST ni integra servicios externos |
| Pruebas y cobertura | [995 API + 905 web](../testing/README.md), cobertura de fuentes TS/TSX | Integración/E2E no están instrumentados en esta medición de cobertura; CI remoto no ejecutado |

## Datos, caché, escala y operación

Se usa un pool PostgreSQL compartido por proceso (10 conexiones en la configuración
local), SQL parametrizado, restricciones, índices y protocolos de bloqueo/revalidación.
El [ajuste del confirmador](../sprint-2/evidence/pool-despacho.md) reutiliza una
conexión del mismo pool durante un lote de hasta ocho decisiones o 250 ms
comprobados entre transacciones; devuelve la conexión al terminar el lote,
quedar vacío o fallar. Cada reserva conserva transacción y token propios;
rollback devuelve la conexión antes de reintentar y shutdown espera el lote.
La mejora es parcial: el ensayo de 100 VU sigue sin aprobar todas sus referencias.
Las decisiones sobre cupo, precio, matrícula, permisos y sesión se toman en el servidor.
Identidad consulta la base primaria sin caché; el transporte protegido devuelve
`Cache-Control: no-store`. Esto no implica desactivar los buffers internos de PostgreSQL.

No se ha incorporado Redis ni un balanceador. El [análisis de BD y escalado](../sprint-2/analisis-bd-cache-escalado.md)
explica las mediciones históricas, la incertidumbre y el criterio para evaluarlos.
Vite sirve de proxy local hacia una API: no es un balanceador probado de múltiples
réplicas ni un despliegue productivo. HTTPS, custodia de respaldos, RPO/RTO,
servicios externos y aceptación de capacidad mantienen sus decisiones pendientes.

Las capturas PNG y editables de Draw.io conservados en `docs/diagramas/` son
referencias de diseño anteriores. Para explicar la implementación vigente se usa
el Mermaid de esta página; una imagen antigua no acredita estados nuevos.

## Evidencia del Sprint 2

El [experimento de lecturas](../sprint-2/evidence/lecturas-bloqueos.md) pasó sus
controles de concurrencia, pero empeoró la carga de 100 VU. Sus cambios de
coordinador y CTE se retiraron del código activo; el paquete conserva el ensayo.
Se recuperaron la estabilización READ y las consultas separadas anteriores,
manteniendo inventario por lote y afinidad acotada del confirmador. La
[instrumentación de préstamos](../sprint-2/evidence/aislamiento-pool.md)
solo opera en el entorno de carga y no modifica las reglas de negocio.

Consultar la [matriz EQ-01–EQ-11](../sprint-2/matriz-validacion.md) y el
[índice de entrega](../sprint-2/README.md). No sumar ejecuciones históricas
superpuestas ni convertir una tarea marcada en aceptación de un atributo de calidad.

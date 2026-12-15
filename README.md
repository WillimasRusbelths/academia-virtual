# AcademiaMedx

[![Validación automática](https://github.com/WillimasRusbelths/academia-virtual/actions/workflows/v00-linux.yml/badge.svg?branch=main)](https://github.com/WillimasRusbelths/academia-virtual/actions/workflows/v00-linux.yml)
[![Despliegue continuo](https://github.com/WillimasRusbelths/academia-virtual/actions/workflows/azure-deploy.yml/badge.svg)](https://github.com/WillimasRusbelths/academia-virtual/actions/workflows/azure-deploy.yml)

Plataforma web de academia virtual para cursos de ciencias de la salud. La academia
fue creada por estudiantes de Medicina Humana de la Universidad Nacional de San Cristóbal
de Huamanga (UNSCH) para acompañar a los ingresantes y al público interesado.

Este repositorio es el trabajo final del curso **Arquitectura de Software** (UNSCH, 2026):
el código, la documentación de arquitectura, las especificaciones y las evidencias de prueba.

**En producción:** <https://academiamedx.lat>

## El problema

La academia gestionaba la matrícula por mensajería, contaba los cupos a mano, verificaba
los pagos revisando comprobantes y compartía los enlaces de las clases sin control de
acceso. El riesgo principal era la **consistencia**: que dos alumnos obtengan el mismo
último cupo, que un pago se registre dos veces o que alguien sin matrícula entre a una
clase. Como los ingresantes se matriculan en pocos días, la plataforma debía soportar
**2500 alumnos a la vez en la matrícula y 500 en clases en vivo**, con un presupuesto
total de **S/ 300**.

## Qué hace

| Rol | Funciones |
|---|---|
| Visitante | Busca cursos, consulta la oferta y crea su cuenta con verificación de correo. |
| Alumno | Reserva cupos por 24 horas, paga su orden (Mercado Pago sandbox), consulta sus matrículas, abre materiales y entra a sus clases con chat en vivo. |
| Docente | Consulta sus grupos, publica materiales y emite clases (video por YouTube Live con OBS). |
| Administrador | Gestiona cursos, grupos, horarios, capacidad y precios; administra cuentas y roles; sigue reservas, matrículas e incidencias de pago. |

## Resultados

| Aspecto | Resultado | Evidencia |
|---|---|---|
| Matrícula | 2500 alumnos simultáneos, 0 errores en 67 458 peticiones, p95 de 171 ms, sin sobreventa ni duplicados (8/8 invariantes SQL) | [informe](specs/003-reservas-ordenes-matricula/evidence/azure-2500-realista.md) · [corrida](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/47727630126) |
| Clases en vivo | 500 alumnos conectados, 0 errores en 25 445 peticiones, entrega de mensajes p95 de 730 ms | [informe](specs/005-clases-chat/evidence/azure-500-realista.md) · [corrida](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/47916922196) |
| Funcionamiento | 18 de 19 requisitos funcionales cumplen; el RF16 (clase en vivo) es parcial hasta el ensayo real con YouTube Live | [escenarios de calidad](docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md) |
| Pruebas unitarias | API 1011/1011 y web 908/908 (30/11/2026); 89,84 % de cobertura en la capa de dominio | [reporte de pruebas](docs/testing/README.md) |
| Entrega continua | 36 pull requests y 332 commits; cada cambio pasa la validación automática y cada fusión en `main` se despliega en Azure | [despliegue continuo](ops/azure/continuous-deployment.md) |

Las pruebas de carga se ejecutaron con k6 desde GitHub Actions contra la plataforma en
Azure. La [estrategia de escalabilidad](docs/infraestructura/escalabilidad.md) explica las
optimizaciones guiadas por mediciones y el camino para crecer.

## Arquitectura

**Monolito modular por capas** con **Arquitectura Limpia** dentro de cada módulo: un único
proceso NestJS con nueve módulos de negocio que colaboran mediante interfaces públicas.
Los servicios externos se conectan por adaptadores, sin entrar en las reglas de negocio.

```mermaid
flowchart TB
    actores["Visitante · Alumno · Docente · Administrador"]
    subgraph presentacion["Capa de presentación"]
        direction LR
        web["Aplicación web (SPA)<br/>React 19 · TypeScript · Vite"]
        rest["API REST<br/>controladores NestJS"]
        gw["Gateway de tiempo real<br/>Socket.IO"]
    end
    subgraph negocio["Capa de lógica de negocio · monolito modular NestJS"]
        direction LR
        subgraph f3[" "]
            direction TB
            m7["Clases y chat"]
            m8["Correo"]
            m9["Auditoría"]
        end
        subgraph f2[" "]
            direction TB
            m4["Oferta académica"]
            m5["Matrícula<br/>reservas · órdenes · pagos"]
            m6["Materiales"]
        end
        subgraph f1[" "]
            direction TB
            m1["Identidad"]
            m2["Usuarios"]
            m3["Autorización"]
        end
    end
    subgraph datos["Capa de datos"]
        direction TB
        prisma["Adaptadores Prisma / pg"] --> db[("PostgreSQL 16<br/>datos y archivos de materiales")]
    end
    subgraph externos["Servicios externos"]
        direction TB
        mp["Mercado Pago<br/>sandbox"]
        yt["YouTube Live<br/>emisión con OBS"]
        smtp["Servidor SMTP<br/>Mailpit en local"]
    end
    actores -->|HTTPS| web
    web -->|HTTP/JSON| rest
    web -->|WebSocket| gw
    rest --> negocio
    gw --> negocio
    negocio --> prisma
    negocio -.->|"adaptadores de pagos, video y correo"| externos
```

- **Por qué un monolito modular:** un solo desarrollador, cuatro meses y S/ 300. Los
  microservicios añadían operación sin resolver ningún driver
  ([estilo arquitectónico](docs/02-arquitectura-software/estilo-arquitectonico.md)).
- **Regla de dependencia verificada:** el dominio no conoce PostgreSQL, Argon2 ni la
  pasarela. Tres suites en [`apps/api/tests/architecture`](apps/api/tests/architecture)
  comprueban las capas, los límites de importación y las políticas de los endpoints
  ([enfoque arquitectónico](docs/02-arquitectura-software/enfoque-arquitectonico.md)).
- **Cambio de pasarela como prueba de mantenibilidad:** Izipay se reemplazó por Mercado Pago
  con un nuevo adaptador del contrato `PaymentGateway`, sin tocar órdenes, reservas ni matrículas.
- **Consistencia en la base de datos:** índice único parcial, restricción `CHECK` de capacidad
  y bloqueo de filas dentro de la transacción de reserva.

Modelo C4: [contexto](docs/04-modelo-c4/01-contexto-del-sistema.md) ·
[contenedores](docs/04-modelo-c4/02-contenedores.md) ·
[componentes](docs/04-modelo-c4/03-componentes.md) ·
[código](docs/04-modelo-c4/04-codigo.md) ·
[diagramas editables](docs/diagramas). Los diagramas C4 se hicieron durante el diseño y
conservan el nombre inicial (Academia Virtual) y la pasarela Izipay.

### Despliegue

Cloudflare atiende el DNS, TLS y la caché de `academiamedx.lat`. Una máquina virtual
Azure D4s_v4 (4 vCPU, 16 GiB) ejecuta Docker Compose: Caddy como proxy inverso, la web
compilada, la API (2 CPU) y PostgreSQL (2 CPU, pool de 10 conexiones).
Detalles en [dominio, DNS y CDN](docs/infraestructura/dominio-dns-cdn.md) y [operación en Azure](ops/azure/README.md).

## Tecnologías

| Capa | Tecnologías |
|---|---|
| Web | React 19, TypeScript, Vite 8 |
| API | NestJS, TypeScript estricto, Socket.IO, Argon2 |
| Datos | PostgreSQL 16, Prisma 7 |
| Pruebas | Vitest, Playwright, k6 |
| Infraestructura | Docker Compose, Caddy, Azure, Cloudflare, GitHub Actions |
| Servicios externos | Mercado Pago (sandbox), YouTube Live con OBS, SMTP |

## Estructura del repositorio

```text
apps/
  api/            API NestJS: src/modules/<módulo>/{domain,application,infrastructure,entrypoints}
  web/            Aplicación React y pruebas de extremo a extremo con Playwright
docs/             Análisis, arquitectura, modelo C4, diagramas, infraestructura y pruebas
specs/            Especificaciones 001–006: spec, plan, tareas y evidencias de cada incremento
load-tests/       Escenarios de carga con k6 (matrícula, clases e identidad)
ops/              Docker local, Azure, recuperación, CI y cobertura
.github/workflows Validación automática, despliegue continuo y ensayos de carga
```

## Ejecución local

Requisitos: Docker Desktop con motor Linux (o Docker Engine con Compose). No hace falta
instalar Node ni PostgreSQL en el equipo.

1. Generar el archivo `.env` con contraseñas y claves aleatorias (no sobrescribe uno existente):

   ```powershell
   docker run --rm --mount "type=bind,source=$PWD,target=/workspace" -w /workspace node:22.23.1-bookworm-slim node ops/docker/configure.mjs
   ```

2. Construir e iniciar los servicios, y aplicar las migraciones:

   ```sh
   docker compose up -d --build
   docker compose exec -T api npm run db:generate
   docker compose exec -T api npm run db:migrate:deploy
   ```

3. Crear el primer administrador con el asistente interactivo:

   ```sh
   docker compose exec api npm run admin:bootstrap --workspace @academia/api
   ```

Web: <http://localhost:5173> · API: <http://localhost:3000/health/live> ·
Swagger UI: <http://localhost:5173/api/docs/> · Mailpit (correo local): <http://localhost:18025>.

La [guía Docker](ops/docker/README.md) explica pruebas, logs, persistencia y solución de problemas.
Para detener sin borrar datos: `docker compose down` (sin `-v`).

## Pruebas

| Comando | Qué ejecuta |
|---|---|
| `npm run test:unit` | Pruebas unitarias de la API (incluidas arquitectura y contratos) y de la web |
| `npm run test:integration` | Integración de la API contra PostgreSQL |
| `npm run test:coverage` | Reporte de cobertura (`npm run coverage:serve` para abrirlo) |
| `npm run lint` | ESLint en ambos proyectos |

Las pruebas de extremo a extremo con Playwright y la integración con PostgreSQL se
ejecutan en cada pull request. Ver [pruebas en GitHub Actions](docs/testing/github-actions.md)
y la [API documentada con OpenAPI](docs/api/README.md) (89 operaciones).

## Proceso de desarrollo

Desarrollo guiado por especificaciones con [GitHub Spec Kit](https://github.com/github/spec-kit),
Scrum para organizar los incrementos y prácticas de Extreme Programming (pull requests
pequeños, integración continua y pruebas automatizadas).

| Incremento | Especificación |
|---|---|
| 001 | [Identidad, acceso y roles](specs/001-identidad-acceso-roles/spec.md) |
| 002 | [Oferta académica](specs/002-oferta-academica/spec.md) |
| 003 | [Reservas, órdenes y matrícula](specs/003-reservas-ordenes-matricula/spec.md) |
| 004 | [Materiales de estudio](specs/004-materiales-estudio/spec.md) |
| 005 | [Clases en vivo y chat](specs/005-clases-chat/spec.md) |
| 006 | [Pulido de la aplicación](specs/006-pulido-aplicacion/spec.md) |

## Documentación

- **Análisis:** [actores](docs/01-analisis-de-sistema/01-actores.md),
  [historias de usuario](docs/01-analisis-de-sistema/02-historias-del-usuario.md),
  [requisitos funcionales](docs/01-analisis-de-sistema/03-requisitos-funcionales.md),
  [atributos de calidad](docs/01-analisis-de-sistema/04-atributos-de-calidad.md),
  [restricciones](docs/01-analisis-de-sistema/05-restricciones.md),
  [drivers](docs/01-analisis-de-sistema/06-driver-arquitectonicos.md),
  [decisiones arquitectónicas](docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) y
  [escenarios de calidad](docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md).
- **Arquitectura:** [estilo](docs/02-arquitectura-software/estilo-arquitectonico.md),
  [enfoque](docs/02-arquitectura-software/enfoque-arquitectonico.md),
  [componentes](docs/02-arquitectura-software/componentes-arquitectonicos.md) y
  [diseño interno de módulos](docs/03-diseno-de-software/diseno-interno/diseno-interno-de-modulos.md).
- **Infraestructura:** [escalabilidad](docs/infraestructura/escalabilidad.md),
  [caché](docs/infraestructura/cache.md) y [dominio, DNS y CDN](docs/infraestructura/dominio-dns-cdn.md).
- **Pagos:** [Mercado Pago sandbox](docs/api/mercadopago-sandbox.md).
- **Historia del proyecto:** [bitácora del README anterior](docs/bitacora-del-proyecto.md) y
  [entrega del Sprint 2](docs/sprint-2/README.md).

## Pendientes conocidos

- Ensayo real de una clase con OBS y YouTube Live, con docente y alumnos (RF16).
- Validar Mercado Pago con credenciales de producción antes de cobrar matrículas reales;
  hoy la plataforma usa el sandbox y no realiza cobros.
- Formalizar la custodia de los respaldos y los objetivos de recuperación.
- Medir la percepción de los usuarios con una encuesta SUS en la primera matrícula real.

## Autor

Williams Rusbelths Quispe Alvitez — Escuela Profesional de Ingeniería de Sistemas, UNSCH.
Curso Arquitectura de Software, docente Mg. Ing. Richard Zapata Casaverde.

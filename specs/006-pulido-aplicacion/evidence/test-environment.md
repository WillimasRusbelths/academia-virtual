# 006 — Entorno aislado del primer panel

2026-11-23, America/Lima. Proyecto nuevo `classes-7d5d7fa3895f`, generado con
`ops/docker/prepare-classes-harness.mjs`. No se reutiliza el laboratorio T080.

- PostgreSQL `16.14-bookworm`, Mailpit `1.31.3`, volumen propio del proyecto.
- Red interna `10.253.60.0/24`, comprobada libre antes de crearla.
- `APP_ENV=test`, origen `http://localhost:5173`, credenciales aleatorias privadas.
- Migración de compatibilidad y comprobación owner/runtime aprobadas; las
  migraciones de aplicación se aplican en un schema `t_classes_fixture_*` nuevo
  por prueba. Cleanup elimina solo su schema; no se truncan datos manuales.
- Imagen de navegador existente `classes-140bf3835fae-browser:t075`, fuentes
  actuales montadas en solo lectura. Sin npm install, dependencias nuevas ni
  compilación con acceso a la red. API compilada antes de las comprobaciones.
- La suite no publica puertos. Capturas expresamente solicitadas, solo de datos
  ficticios: opt-in `POLISH_VISUAL_DIR`. Traces/video y capturas automáticas apagados.

Descriptor privado de pruebas:
`.cache/classes-7d5d7fa3895f/review-harness.json`. No imprimir `private.env` ni
la configuración Compose expandida. Los informes públicos solo incluyen estado,
versiones y conteos saneados. La instalación Windows incompleta no se usó como
evidencia: faltaba socket.io-client y Vite recibió EPERM al lanzar subprocesos.

La revisión navegable es una activación local separada, con nuevo schema y
cuentas ficticias: descriptor privado `preview-harness.json`. Solo web 5173 y
galería 5174 se enlazan a `127.0.0.1`; API, PG y Mailpit siguen sin puertos.
Puente de revisión `10.253.61.0/28`, libre al preparar. El archivo de accesos
es privado; no se inserta en HTML, URL, capturas o este informe. No hay acceso
a producción, proveedor de video/pagos ni cobros reales.

Para detener únicamente esta revisión, usar los argumentos del descriptor
`preview-harness.json` con `docker compose stop --timeout 10`. Conservar volumen
y accesos privados hasta terminar la revisión, sin borrar entornos anteriores.

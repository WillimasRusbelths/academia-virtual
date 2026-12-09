# Clases en vivo externas hasta 500 alumnos

**Aprobado con 500 alumnos y perfil realista** el 2026-12-07: ver
[la evidencia](../../specs/005-clases-chat/evidence/azure-500-realista.md).
No ejecutarlo durante una presentación.

## Qué mide

El mismo escenario que `load-tests/classes` (perfil `realista` por defecto o `estres`),
contra la VM de `azure-load` a través de HTTPS. Cada alumno hace login, abre el
historial de su clase, pide un ticket y se conecta al Socket.IO de avisos
(`/api/v1/classes/socket.io/`). Después consulta `changes` cuando llega un aviso y
algunos alumnos por aula envían mensajes (`LOAD_SENDERS=5`). Las aulas son de 50
alumnos: 500 usuarios forman 10 grupos con una clase en vivo cada uno.

Umbrales (p95): conexión < 3 s, `changes` < 1 s, envío < 1 s, entrega < 3 s; errores
inesperados < 1 %; todos los alumnos autenticados y conectados, ninguna desconexión
temprana. No incluye video ni moderación. No equivale a 500 personas reales.

## Cómo reutiliza el arnés de reservas

`vm.sh` de esta carpeta fija `MEDIX_HARNESS=classes` y delega en
`../azure-enrollment/vm.sh`: el mismo mantenimiento (detener solo los contenedores
demo registrados, restaurarlos siempre, temporizador de emergencia a los 65 minutos),
checkout fijado al SHA de `main`, proyecto, base y claves nuevos por intento, y la
misma pasarela Caddy con token efímero e IP sintética 198.18.x.x por alumno. Cambian:

- poblaciones permitidas: 10, 50, 100, 250 y 500;
- marca de base `classes-load-external:<intento>` y schema `t_load_classes`;
- fixtures de `load-tests/classes/prepare.mjs`, derivadas con HMAC de la semilla
  privada (`contract.mjs`) igual en GitHub y en la VM, distintas de las de reservas;
- recolección (`collect.mjs`): pool, bloqueos, esperas, commits/s, picos de CPU y
  memoria por contenedor y las 15 sentencias SQL más costosas, sin filas ni mensajes.

## Ejecución

Flujo manual **Clases externas - hasta 500** (solo `main`, con el campo de
mantenimiento marcado). Empezar con 10 alumnos y subir a 500 solo si aprueba.
El campo `users` viene en 10 por defecto: elegir 500 explícitamente. El repositorio
debe ser público, porque la VM descarga el código de GitHub sin credenciales.
`finish.mjs` aprueba únicamente con salida 0 de k6, todos los umbrales cumplidos,
el número exacto de alumnos autenticados y conectados, al menos 3 muestras por
contenedor y sin parada de emergencia de la VM.

Recuperación manual por SSH, con el SHA e intento mostrados en los resultados:

```bash
sudo bash /opt/academiamedix-load/releases/<SHA>/load-tests/azure-classes/vm.sh restore load-<RUN_ID>-<ATTEMPT>
```

La VM permanece encendida al terminar: desasignarla desde Azure si no se usará.

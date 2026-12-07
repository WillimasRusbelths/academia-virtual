# Reservas externas hasta 2500 alumnos

Preparación del objetivo, no resultado de capacidad. Este flujo aún debe superar
su primera ejecución externa de 2 VU. No ejecutarlo durante una presentación.

## Qué se prepara

GitHub ejecuta únicamente k6 contra la VM configurada en `azure-load`. La VM usa
un checkout independiente, fijado al SHA de `main`, bajo
`/opt/academiamedix-load/releases/`. No actualiza `/opt/academiamedix` ni conecta
las fixtures a su base. Cada intento tiene proyecto Docker, volumen de PostgreSQL,
claves y población nuevos. La marca de base incluye el identificador del intento;
un destino ocupado o sin esa marca se rechaza. No se borran volúmenes.

Se crean hasta 2500 alumnos con contraseñas diferentes y hash Argon2 original,
sin sesiones prefabricadas. Un curso tiene grupos de hasta 50 plazas, respetando
el límite del producto. Los alumnos hacen login, consultan oferta y resumen,
solicitan una reserva, consultan su confirmación y comprueban el replay de la misma
intención. Después consultan su propia orden cada 2–4 segundos. El estado de
admisión se sondea cada segundo durante un máximo de 30 s, más una petición en
vuelo de hasta 10 s. No es una equivalencia validada de personas usando la web.
No se crean pagos ni matrículas pagadas; no se envían correos reales.

La VM conserva las guardas de ensayo `APP_ENV=test`, origen localhost y correo
capturado. Una pasarela Caddy termina HTTPS y traduce el origen al backend de
ensayo. Cada alumno tiene una IP de cliente sintética exclusiva del rango
198.18.0.0/15, entregada por esa pasarela de confianza. No representa 2500
personas desde una única IP/NAT ni prueba las defensas del perímetro de producción.
Un token efímero limita el acceso al backend. k6 exige el marcador de intento y
SHA correcto antes de enviar cuentas o reservas. No desactiva verificación TLS.

## Mantenimiento y recuperación

El flujo **Reservas externas - hasta 2500** es manual, solo en `main`, y requiere
marcar el campo de mantenimiento. Usa las mismas seis variables de `azure-load`
y la identidad OIDC existente, con permiso de ejecución de comandos en esa VM.
No requiere compartir contraseñas de administrador ni claves SMTP.

Se exige VM encendida, Docker, Git, Python 3, systemd, configuración existente de la demo,
hostname coincidente, certificado y al menos 4 vCPU/12 GiB. La VM actual tiene
4 vCPU/16 GiB. Se construye la imagen antes de interrumpir el sitio. Después se
registran y detienen únicamente los contenedores demo que estaban ejecutándose,
identificados por sus etiquetas de proyecto y servicio. Durante el ensayo la
web de presentación devuelve mantenimiento; su base y volúmenes se conservan.

Un paso `always()` desmonta el proyecto de carga y vuelve a iniciar los mismos
contenedores, esperando su estado de salud. Un temporizador de emergencia intenta
la restauración a los 65 minutos aunque se pierda GitHub. No es protección ante
apagado de la VM o reinicio de systemd. Si falla, el workflow queda fallido; verificar
el login y resolver la restauración antes de presentar. Recuperación manual por
SSH, usando SHA e intento mostrados en los resultados:

```bash
sudo bash /opt/academiamedix-load/releases/<SHA>/load-tests/azure-enrollment/vm.sh restore load-<RUN_ID>-<ATTEMPT>
```

Los scripts solo aceptan identificadores cerrados; nunca seleccionar otra ruta o
eliminar bases para repetir un ensayo. Una repetición de GitHub genera otro intento.
La VM permanece encendida al terminar: desasignarla desde Azure si no se usará.

El checkout público se crea con `umask 077`. Antes de construir la imagen y
montar los scripts, se habilita su lectura para los procesos Docker sin privilegios:
solo archivos versionados de un checkout limpio del SHA esperado. `.git`, claves,
fixtures y configuración privada conservan sus permisos restrictivos. Los archivos
del monitor pertenecen al UID 1000 para que el recolector pueda leerlos.
Si la preparación falla, el resumen indica una fase y el resultado de recuperación;
no publica la respuesta completa del comando remoto, que puede incluir datos privados.

## Cómo lanzarlo

1. Fusionar el PR después de todas las validaciones.
2. Encender la VM y comprobar el login.
3. Abrir Actions → **Reservas externas - hasta 2500** → Run workflow.
4. Primera ejecución: `users=2`, marcar mantenimiento y seleccionar `main`.
5. Comprobar preparación, HTTPS, reservas, invariantes, actividad y restauración.
6. Después seleccionar el objetivo. `2500` sube 50→100→250→500→1000→1500→2000→2500;
   cada rampa dura 120 s y cada meseta 120 s, con descenso de 15 s. La carga dura
   aproximadamente 32 minutos; la preparación y restauración añaden tiempo.
   Para 2 VU se usa rampa de 10 s y meseta de 75 s. Nunca lanza 2500 de golpe.
7. Elegir el perfil con `scenario`:
   - `estres` (por defecto): la rampa anterior, con cada alumno consultando su orden
     cada 2-4 s. Mide el límite del sistema.
   - `realista`: modela el día de matrícula (`arrival.mjs`). Llegada del 40/35/25 % en
     0-2/2-5/5-10 min, pausas humanas en cada paso y 10 min más con todos conectados,
     consultando cada 30-60 s. Con menos de 500 alumnos: 1 min de llegada y 2 de permanencia.
     Activo = respuesta 2xx en los últimos 75 s. Mismos umbrales y parada ante fallo.

Resultado aprobado del perfil realista con 2500 alumnos y comparación con el de estrés:
[evidencia de la corrida 47727630126](../../specs/003-reservas-ordenes-matricula/evidence/azure-2500-realista.md).

## Condiciones de parada y aceptación

El primer error HTTP, de identidad, selección, reserva o replay aborta la carga.
Se conservan referencias provisionales de diagnóstico: login y admisión p95<3 s,
lecturas/resumen p95<1 s, confirmación p95<10 s. Tras los primeros 60 s, fallar un
umbral acumulado aborta. No son ventanas móviles ni aceptación D10 del profesor.
El backend se detiene si la espera histórica máxima de hashing supera 5 s, queda
menos de 128 MiB dentro de su límite de memoria, o el monitor SQL deja de funcionar.
Otro monitor observa OOM/servicios detenidos y margen del host inferior a 256 MiB.

API: 2 CPU/6 GiB, PostgreSQL: 2 CPU/4 GiB, pool 10; Caddy 256 MiB y Mailpit 128 MiB.
Son cuotas nuevas del diagnóstico, distintas de la demo sin esas cuotas y de la
línea base local. Registrar su efecto; no atribuir diferencias solo a Azure.
El muestreo SQL y la instrumentación comparten el pool y añaden trabajo.

El resultado solo aprueba si k6 termina con código 0, todos los alumnos inician
sesión, confirman una reserva y verifican replay, todos los checks/umbrales pasan,
SQL confirma titularidad, plazas, importes, plazo de 86400 s y ausencia de pagos,
y se observan al menos 60 s continuos con todos los usuarios recientes (15 s),
sin huecos de muestreo >2,5 s. Configurar 2500 VU no basta para aprobar.

El generador tiene límite 2 CPU/4 GiB. Se exportan sus recursos y versión. Cada
muestra lleva fase: `init` mientras k6 crea las VU (sin tráfico) y `run` desde que
k6 informa ejecución. Un máximo ≥180 % CPU en `run`, ≥90 % memoria en cualquier
fase, menos de tres muestras `run` o muestras inválidas impiden acreditar el
destino. El pico de `init` no altera ninguna medición y se publica aparte
(`warmupCpuMaxPercent`); muestras sin fase cuentan como `run`. Esta regla conservadora no diagnostica
la causa de lentitud; una ejecución limitada por el generador requiere separarlo
o distribuirlo antes de extraer conclusiones sobre la VM. Este incremento usa
un generador, no implementa reparto entre runners.

## Evidencia

El artefacto de 7 días contiene `target.json`, `k6-summary.json`,
`server-summary.json`, `result.json`, versión y recursos del generador. Incluye
SHA, cuotas, actividad reciente, colas, pool, bloqueos, memoria, CPU y latencias
agregadas. Solo un resultado íntegro con `passed=true` aprueba este perfil de
reservas bajo esas referencias. Fallos y ensayos abortados no se reemplazan por
un éxito posterior.

Manifiestos, cookies, semillas, entornos y logs quedan privados; no se suben como
artefactos. En la VM se conservan bajo `/opt/academiamedix-load/runs/` con acceso
restringido. Revisar espacio antes de repetir muchas veces: no hay purga automática
de volúmenes, imágenes o resultados. El historial anterior de 100 VU incumplió sus
referencias, por lo que es posible que esta rampa aborte mucho antes de 2500.

Incluso un ensayo aprobado no acredita pagos reales, toda la matrícula, 15000
cuentas almacenadas, 500 usuarios de clases, chat, video o la coincidencia de ambos
grupos. Esas pruebas necesitan escenarios y aceptación propios.

## Verificación de preparación (2026-12-03)

El escenario se comprobó con dos alumnos, API y PostgreSQL reales en Docker local,
pasarela HTTPS y CA local de confianza explícita en k6; no se omitió TLS. Hubo
dos logins, dos reservas, dos replays y 71 checks aprobados, sin umbrales fallidos.
SQL confirmó cero duplicados/sobreventa, precio/plazo correctos y ausencia de
pagos/matrículas. Se observó actividad reciente de ambos alumnos durante más
de 60 s. Los intentos previos fallaron en preparación por asignación de IP y
confianza de la CA; no enviaron reservas. Se corrigió el orden de arranque y se
entregó al generador local el certificado público de la CA.

Las guardas de contratos/resultado y las seis pruebas del ciclo de mantenimiento
pasaron. Estas últimas usan Docker/systemd simulados dentro de un contenedor
sin red ni socket Docker. No acreditan la ejecución del agente Run Command,
systemd, certificados públicos o restauración en Azure. La primera prueba externa
debe ser de dos alumnos; este incremento no ejecutó carga en la VM ni 2500 VU.

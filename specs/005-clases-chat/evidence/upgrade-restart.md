# T077 — Actualización desde 0009 y reinicio

2026-11-22, America/Lima. **APROBADO en laboratorio aislado**.
[Resultados y hashes](t077-t078-results.json); [restauración T078](recovery.md).
Fuente `421e869f6a086871447dd08d9c9af9f98db720c1`, base `816ee4c`. Se conserva el manifiesto privado de todas
las fuentes API/recuperación y se verifican sus hashes antes y después del ensayo.

`ops/recovery/rehearse-classes.ps1` crea un proyecto Compose nuevo, una red interna,
cero puertos publicados y volumen propio. Usa la imagen API local indicada en el
JSON, dependencias del mismo lockfile y fuentes/migraciones actuales montadas en
solo lectura; regenera Prisma y compila API. Sin producción, GitHub Actions o push.
No se altera ninguna migración histórica ni código de aplicación.

## Punto previo y actualización

La fase legacy aplica con Prisma únicamente las nueve migraciones hasta 0009.
Prepara cuentas ficticias, matrícula vigente y vencida, finanzas sintéticas y un
PDF publicado por las rutas reales. No existen tablas de clases. Se guarda una
copia cifrada previa a actualizar. La fase upgrade aplica 0010 por `migrate deploy`:
las siete tablas de clases aparecen vacías y todos los datos de tablas anteriores
permanecen iguales, salvo el registro de migración esperado.

Con HTTP y PostgreSQL reales se crean cuatro clases: PREPARED, LIVE, FINISHED y
CANCELLED. Se confirman tres mensajes (uno histórico), una ocultación, un silencio,
referencia de video ficticia y sus eventos/recibos/auditorías. Antes de respaldar
hay 14 cambios, 14 recibos y 14 auditorías. Se comprueba por clase que los eventos
sean contiguos de 1 a lastEventSeq y cada mensaje tenga su evento MESSAGE_SENT.

Se verifican seis restricciones físicas: DDL rechazado al runtime, contador que no
retrocede, terminal que no reabre, texto confirmado inmutable, recibo retenido y
el índice parcial que impide dos LIVE por grupo. Los formatos, constraints,
índices, triggers, funciones, enums, vistas y ACL quedan en el snapshot privado.

## Reinicio real del proceso

Se arranca API con su composición real y workers ajenos pausados. Un cliente
Socket.IO real se conecta; se emite otro ticket sin usar. Al detener el proceso
el socket se cierra. El siguiente proceso tiene PID distinto, rechaza el ticket
anterior y admite uno nuevo. El snapshot al arrancar permanece idéntico.

Historia, tombstones sin texto, silencio, permisos por rol/matrícula y referencia
con revisión 1 siguen presentes. Repetir SEND confirmado devuelve el mismo mensaje
y no añade efectos; repetir el SEND oculto devuelve tombstone. FINISHED y CANCELLED
no arrancan de nuevo. Todas las tablas de clases conservan sus hashes tras las
consultas y replays; las finanzas también se conservan.

## Verificación y repetición

Pasan lint API, tipos del ensayo/soporte y build. Las fases legacy, upgrade y
restart tienen un escenario integral aprobado cada una; no se cuentan sus
aserciones como pruebas independientes. La regresión posterior aprueba los cinco
casos existentes de historial y los seis de privacidad, incluida la vía ordinaria
del soporte de procesos. No se repite ni se atribuye a esta pasada toda T076.

Ejecutar desde PowerShell con Docker iniciado:

```powershell
./ops/recovery/rehearse-classes.ps1 -ApiImage <imagen-api-local-con-dependencias-del-lockfile>
```

El script genera otro proyecto y nunca restaura sobre una BD existente. Si los
rangos automáticos Docker están agotados, admite `-IsolatedSubnet` con una /28
privada 10.x verificada libre frente a Docker y rutas del equipo. En esta pasada
se usó 10.254.240.32/28; no reutilizarla mientras exista su red. El primer intento
no llegó a ejecutar pruebas por agotamiento de rangos. No se eliminaron redes
previas. El script detiene solo sus servicios al terminar y conserva el volumen
y archivos privados con ACL del usuario. No imprimir private.env ni handoff.json.

Se prueban sesiones y referencias propias, sin iframe, OBS, emisión o llamada a
YouTube. Los pagos son hechos sintéticos. El ensayo no acredita capacidad ni D13.
Sigue [T078](recovery.md) para el resultado del respaldo y restauración de esta pasada.

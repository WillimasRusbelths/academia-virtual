# T078 — Respaldo cifrado y restauración aislada de clases

2026-11-22, America/Lima. **APROBADO en laboratorio; D13 externo pendiente**.
[Resultados y hashes](t077-t078-results.json); [preparación T077](upgrade-restart.md).
Fuente `421e869f6a086871447dd08d9c9af9f98db720c1`. Trabajo local, sin publicación ni apertura de tráfico.

## Copia y fallo controlado

Se detienen los procesos escritores y se usa `backup.ps1`: pg_dump custom conjunto
de PostgreSQL 16, cifrado autenticado AES-256-GCM y hashes de bytes planos/cifrados.
La clave binaria queda en un directorio privado distinto al de copias. Las tablas
de clases, mensajes, restricciones, comandos, cambios, auditoría y referencias de
video comparten el dump con identidad, oferta, matrícula y materiales.

Las siete pruebas existentes de cifrado pasan en el laboratorio y en el host:
bytes/nonce, clave incorrecta, alteración de cuerpo/header/tag, truncado y rechazo
de sobrescritura/clave corta. El primer intento adicional en el host fue bloqueado
por el sandbox al crear el proceso (EPERM); el mismo comando pasó con permiso de
proceso. No fue un fallo de cifrado. Las cinco guardas de scripts también pasan:
copia existente, mantenimiento no confirmado, clave errónea, archivo corrupto y
BD destino existente. Las entradas inválidas no crean BD ni dejan dump plano.

Después del backup se confirman cinco decisiones por HTTP. Se intenta aplicar una
migración 0011 deliberadamente inválida, únicamente en la copia privada del runner:
Prisma registra el fallo y la transacción no deja tabla parcial. Las migraciones
del repositorio y su configuración privada permanecen intactas.

## Restauración y cuarentena

`restore-check.ps1` verifica formato/hash, autentica el cifrado y restaura con
pg_restore transaccional en una BD nueva. Rechaza destinos existentes; no usa
clean/create para sustituirlos. Se conservan propietarios y ACL. Antes de invalidar
accesos se comprueba igualdad íntegra del snapshot de datos y catálogo del backup.
Reejecutar migrate deploy no cambia ese estado. Las seis restricciones físicas y
el orden/contador se verifican también en la BD restaurada.

Se ejecuta el CLI existente de invalidación antes de arrancar la API de ensayo:
sesiones revocadas, tokens utilizables revocados y correo pendiente cancelado.
No cambian las demás tablas. Todas las sesiones antiguas fallan; login nuevo
funciona para admin, docente y alumnos; alumno ajeno y matrícula vencida siguen
denegados. El ticket de socket previo es rechazado y uno nuevo se admite.

SEND, HIDE, MUTE y referencia de video repiten sus recibos restaurados sin efectos
nuevos. La referencia conserva su revisión; no se restaura una señal audiovisual.
La API de prueba se liga a loopback dentro del runner; nunca se abre tráfico público.

## Decisiones posteriores perdidas y revisión explícita

Los cinco commandId no existen en el ledger restaurado. La clase que era LIVE
en el backup vuelve a ese estado dentro de cuarentena; una finalización posterior
perdida debe revisarse antes de abrir accesos. El plan sintético del laboratorio es:

| Decisión perdida | Revisión comprobada |
| --- | --- |
| Ocultar el mensaje visible | Reaplicar explícitamente; queda tombstone sin texto |
| Quitar silencio al alumno | Descartar expresamente; conservar silencio |
| Retirar referencia de video | Reaplicar explícitamente; referencia nula |
| Finalizar LIVE | Reaplicar explícitamente; queda FINISHED, rechaza SEND nuevo |
| Cancelar PREPARED | Reaplicar explícitamente; queda CANCELLED |

Cada una de las cuatro reaplicaciones se repite y devuelve replay sin duplicados.
No aparecen mensajes nuevos; el ledger gana exactamente cuatro recibos. Ningún
consumidor reproduce decisiones al arrancar. Las finanzas, PDF y demás tablas
anteriores permanecen iguales, salvo sesiones/tokens/correo invalidados y los
límites de login esperados. Esta revisión es automatizada con hechos ficticios;
no equivale a una decisión humana de recuperación real.

## Resultado y límites

Pasan las cinco fases integrales (legacy, upgrade, restart, postbackup y restore),
once regresiones de historial/privacidad, siete pruebas de cifrado y cinco guardas.
Tipos, lint y build aprobados. Contadores del punto respaldado: cuatro clases,
tres mensajes, una restricción, una referencia y 14 recibos/eventos/auditorías.
Los subconjuntos no se suman como casos adicionales.

Intervalos locales: inicio de backup a detección del fallo,
**40.14 s**; detección del fallo a fin de comprobaciones,
**43.42 s**. Son intervalos del ensayo, con compilación y revisión
automatizada; no son RPO/RTO operativos acordados ni disponibilidad medida.

Volumen y evidencias privadas conservados; servicios del proyecto detenidos.
La copia y su clave están en este equipo, en directorios separados: no hay copia
externa, entrega de custodia o recuperación desde otro equipo acreditadas. T082/D13,
retención/RPO/RTO acordados y restauración operativa real siguen pendientes. No se
aprueban YouTube real, personas, VPS, 15.000 cuentas o 2.500 concurrentes.

Siguiente bloque: **T079**, medición local de recursos y cliente lento. **T080**
requiere participantes y consentimiento específico para el ensayo de 005.

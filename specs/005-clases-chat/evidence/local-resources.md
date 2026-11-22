# T079 — Recursos locales y recuperación de avisos

2026-11-22, America/Lima. **APROBADO LOCALMENTE; SC-008 PARCIAL**.
[Resultados, dimensiones y hashes](t079-results.json).
No acredita capacidad de 2.500 usuarios, población de 15.000 cuentas o costo S/300.

## Entorno y método

API Nest/HTTP/Socket.IO y PostgreSQL reales, en laboratorio Docker separado,
sin puertos publicados, red interna y volumen propio. Node 22.23.1, Vitest 5.0.2,
TypeScript 6.0.3, PostgreSQL 16.14 y Mailpit 1.31.3. El generador comparte laptop
con API/BD: estos tiempos no son un SLA ni resultados de infraestructura externa.
La imagen y hashes de fuente/configuración se verificaron durante el ensayo.
No se modificó código de aplicación, migraciones o datos de otros laboratorios.

Ejecutor: `ops/recovery/rehearse-classes-resources.ps1 -ApiImage <imagen local>`.
El ensayo `apps/api/tests/recovery/classes-resources.spec.ts` y el observador
`apps/api/tests/support/classes-resources.mjs` requieren APP_ENV=test, esquema
aleatorio y marcador de BD propios. Las métricas viajan por IPC privado; no se
añaden rutas de diagnóstico. Claves, cuentas, SQL y cuerpos no se publican.

Se insertan 400 mensajes sintéticos repetitivos de 1.000 caracteres con sus
cambios durables, además de dos mensajes iniciales. Esa inserción SQL prepara
volumen; **no mide throughput HTTP**. Después se ejecutan nueve SEND reales,
31 ocultaciones, un replay y lecturas HTTP autenticadas, con dos actores de socket.

## Límites configurados y observados

| Dimensión | Configurada | Observada |
| --- | --- | --- |
| Conexiones de clase globales | 3.000 | 5 admitidas simultáneamente |
| Conexiones por actor | 4 | Cuatro del alumno; la quinta rechazada RATE_LIMITED |
| Pool API | 10 | Pico 6; espera observada 0; final 6 inactivas |
| Conexiones PostgreSQL | 100 | No se saturó; no equivale al pool API |
| Sincronización del generador | Secuencial | Tres páginas, concurrencia 1 |

El primer alumno pausa la lectura TCP durante ocho SEND y 30 ocultaciones.
No recibe avisos durante la pausa y permanece conectado al reanudar. El generador
ignora deliberadamente los avisos para demostrar recuperación por cursor: obtiene
los 38 cambios en tres páginas de hasta 13, con ocultos sin texto. No se llenó el
buffer físico del sistema operativo con esta carga; no se afirma saturación real.

En una conexión nueva se inyecta por separado `transport.writable=false` durante
dos segundos. La aplicación retira su plaza y cierra la conexión; el inyector
restaura los eventos reales de finalización del transporte. Se observa como máximo
un paquete pendiente Engine.IO (cierre), cero bytes pendientes WS muestreados y
reutilización de la plaza al reconectar. Esto prueba la rama de protección mediante
fallo inyectado, no reproduce todos los comportamientos de una red lenta.

## Medición por ventana

| Trabajo | Duración ms | Pico RSS bytes | Consultas API | Máx. SQL activo | Avisos |
| --- | ---: | ---: | ---: | ---: | ---: |
| Un SEND sin sockets | 267,51 | 159.068.160 | 47 | 1 | 0 |
| Lector pausado: ocho SEND y 30 ocultaciones | 8.675,16 | 172.699.648 | 5.142 | 6 | 122 |
| Recuperación: tres páginas | 432,97 | 172.699.648 | 307 | 3 | 0 |
| Una ocultación con transporte no escribible inyectado | 2.133,31 | 173.092.864 | 185 | 6 | 4 |

Las ventanas hacen trabajos distintos: no se comparan como prueba causal del costo
por socket. Las consultas incluyen transacciones, autorización y revalidación de
conexiones, no solo SELECT de mensajes. Errores SQL observados: cero. Se conserva
el detalle de CPU usuario/sistema, heap, memoria externa, buffers y consultas en
JSON; CPU corresponde al proceso API observado, no a toda la laptop. Los picos son
muestreados cada 25 ms y en eventos del observador, no máximos continuos garantizados.
Los avisos llevan `{}`: 488 bytes de argumentos JSON en la ventana principal, sin
contar framing/protocolo/TLS. No es el tráfico total de red.

Nueve confirmaciones HTTP: mediana 329,76 ms, máximo 805,81 ms. Tres consultas de
recuperación: 185,64 / 75,08 / 58,12 ms; recuperación completa 452,64 ms y reconexión
125,27 ms. Son muestras pequeñas descriptivas; no se fija ni acredita un SLO con ellas.
El replay devuelve el mensaje confirmado original y no crea otro. Al terminar:
cero sockets/transportes, cero espera de pool y cero transacciones abandonadas;
huella financiera sintética conservada. No se demuestra ausencia de fuga a largo plazo.

## Disco, WAL y copia

| Medida | Antes del corpus | Después del corpus | Final |
| --- | ---: | ---: | ---: |
| BD lógica bytes | 11.148.311 | 11.811.863 | 11.901.975 |
| Tablas Class* con índices/TOAST bytes | 253.952 | 917.504 | 1.007.616 |
| Mensajes de la clase | 2 | 402 | 411 |

WAL generado entre la primera y última lectura: 857.616 bytes; no es tamaño de
WAL retenido. El directorio WAL asignado permanece en 32.776 KiB. El clúster pasa
de 64.904 a 67.656 KiB, incluyendo catálogos/otras tablas del fixture. El JSON
separa relaciones, índices, texto lógico, tamaño de BD y muestras del contenedor;
no extrapolar el texto repetitivo a documentos o mensajes reales.

Copia cifrada local ACADBKP1 de 278.430 bytes en 0,757 s, clave fuera del archivo,
hash verificado, sin volcar binario por PowerShell. Esta copia de recursos no se
restauró; el ensayo de restauración de T078 conserva su propia [evidencia](recovery.md).
No se probó disco lleno ni recuperación externa: D13/T082 siguen pendientes.
Servicios de recursos detenidos y volumen/evidencia privada conservados.

## Verificación y límites

Ensayo integral T079 1/1; lint API, tipos del ensayo y build aprobados. Regresión
focalizada de sockets/adaptador y privacidad: 47/47, sin fallos u omitidas,
registrada en el JSON. Antes del pase
hubo fallos del arnés (imports de lint y timeout del inyector). Se corrigió el
evento de finalización Engine.IO: `drain` sin `ready` no liberaba el paquete de
cierre artificial. También se separó el lector pausado de la conexión del fallo.
Esas ejecuciones fallidas se conservaron y no cuentan como aprobadas; no hubo
corrección de producto para acomodar el ensayo.

SC-008 sigue parcial: T083/D10 y la validación combinada del spec 007 requieren
mezcla, duración, latencias/errores acordados, generador/destino autorizados y
presupuesto. Reproducción de video corresponde al proveedor externo; no hubo
YouTube/OBS real ni aceptación humana en esta medición. [T080](human-acceptance.md)
está preparado y parcialmente realizado; faltan ocultación/finalización y registro
humano concreto por paso/modalidad.

Actualización posterior: [T080](human-acceptance.md) quedó registrada como ensayo
real con guía y límites de observación; SC-007 permanece parcial. La medición
T079 y su JSON conservan el estado histórico de su propia ejecución.

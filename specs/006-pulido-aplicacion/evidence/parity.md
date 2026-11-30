# T048 — Paridad de reglas y datos

2026-11-26, America/Lima. **Paridad verificada** tras ejecutar y documentar T047.
[138 comparaciones reconciliadas por caso/proyecto](parity-results.json), 46 por
ancho, cero discrepancias financieras o de capacidad/periodos. La [regresión](automated.md)
conserva los dos fallos API originales y sus verificaciones completas posteriores.

`node ops/specs/check-006-parity.mjs --write` pasa contra `52ed047`:
[resultado estático](session-parity.json). Rutas/guardias y función de permisos
conservadas; cero cambios en backend de producto y cero migraciones cambiadas.
Tres archivos de pruebas API se declaran por separado: seed monotónico, su
regresión con reloj sintético anterior y coordinación del lote de correo.
Los triggers y límites de concurrencia reales permanecen activos.
Nueve contratos/base tienen hash idéntico, incluido
lockfile, esquema, permisos, clientes de dominio, HTTP y sesión.

El fixture `polish-fixture.ts` compara el digest SHA-256 de las 15 tablas de
matrícula antes y después de cada recorrido que lo utiliza. Incluye precios,
reservas, órdenes/ítems, pagos, matrículas/vigencias, incidencias, comandos y
auditoría. Se añadió una comparación independiente de capacidad y fechas de
todos los grupos. Son consultas de infraestructura de pruebas, sin nuevas
consultas o endpoints del producto.

La exportación opcional `POLISH_PARITY_DIR` conserva exclusivamente título de
caso/proyecto, digests y resultado de igualdad; nunca filas, identificadores de
cuentas, cookies o credenciales. Los casos con otros fixtures se reconciliaron
separadamente: reservar o guardar un precio son mutaciones explícitas legítimas,
y no se exige que sus datos permanezcan idénticos al estado anterior al comando.
Las capturas y comprobaciones visuales no prueban integridad de la base de datos.

## Alcance de las comprobaciones

La huella financiera incluye todas las filas y columnas, ordenadas de forma
estable, de `CoursePrice`, `AdmissionSequence`, `DispatchState`,
`ReservationRequest`, `EnrollmentOrder`, `EnrollmentOrderItem`, `SeatReservation`,
`PaymentAttempt`, `ProviderReceipt`, `VerifiedPayment`, `Enrollment`,
`PaymentIncident`, `IncidentFollowUp`, `EnrollmentCommand` y
`EnrollmentAuditEvent`. La comparación independiente incluye ID, capacidad y
fechas de inicio/fin de cada `AcademicGroup`.

No se pretende que toda la BD permanezca idéntica: login, recuperación, tickets,
revocación y cambio de rol tienen efectos sintéticos previstos. Las publicaciones
y reasignaciones por SQL preparan escenarios. Se exige igualdad financiera y de
capacidad/periodos en los recorridos que usan el fixture de pulido.

La partición de los 159 casos aprobados de pulido se verificó por archivo e ID:

| Familia | Casos aprobados | Evidencia de integridad |
| --- | ---: | --- |
| Fixture de pulido | 138, 46 por ancho | Hash financiero y de capacidad/periodos antes/después; reconciliados uno a uno con cada caso/proyecto aprobado |
| Reserva, inventario, contraste y semántica de reserva | 12 | SQL confirma reserva explícita sin matrícula, o ausencia de solicitudes en lecturas/previsualizaciones |
| Conflicto/resultado incierto al guardar precio | 6 | Precio/revisión SQL iguales después de atrás/adelante/recarga; una escritura y cero llamadas al proveedor |
| Calibración del método de contraste | 3 | Sin fixture de dominio; no se presenta como comprobación financiera |

El alumno consulta dos GET existentes acotados a página 1/tamaño 5, el docente
uno, y el panel administrador no lee dominio automáticamente. Las pruebas
comprueban esas solicitudes, sin nuevas consultas agregadas, endpoints o
autopaginación. Los SELECT de huellas pertenecen exclusivamente al harness.

El comprobador exige una comparación por cada caso/proyecto que usa el fixture,
sin duplicados ni artefactos parciales. Los otros 21 casos se mantienen en sus
fixtures explícitos: las escrituras legítimas se verifican con SQL, sin exigir
igualdad antes del comando. No hay discrepancias pendientes en las comparaciones
ejecutadas. Las modalidades humanas/externas conservan sus tareas abiertas.

Recomprobación: `node ops/specs/check-006-parity.mjs` y
`node ops/specs/check-006-evidence.mjs`.

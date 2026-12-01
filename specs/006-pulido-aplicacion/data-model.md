# 006 — Modelo de vistas y estados

2026-11-23. Modelo de diseño; vistas de alumno y estado con implementación inicial
según [evidencia visual](evidence/visual-reference.md). No hay tablas, entidades de
negocio, migraciones o permisos nuevos; estas vistas existen solo en memoria.

## Alcance de presentación

`ViewScope`: accountId, role, sessionGeneration, requestGeneration y señal de
cancelación. La composición recibe los primeros tres desde la sesión; una
consulta local incrementa el último. Una respuesta se acepta solo si ambos
alcances siguen vigentes y el componente no fue retirado.

Cambio de cuenta/rol, refresh, logout, suspensión o desmontaje → abortar lecturas,
retirar vistas y descartar respuestas tardías. Un aborto no confirma el resultado
de una escritura de dominio. Nunca se persiste identidad/datos en navegación.

## Panel por rol

| Vista | Campos mínimos | Origen y reglas |
| --- | --- | --- |
| Identidad del marco | displayName, roleLabel | Sesión validada actual; sin correo/UUID visible innecesario |
| Alumno: matrícula | id, courseName, groupName, groupId, state, periodStart/End, confirmedAt, validUntil | Proyección propia de 003; estado del servidor, nunca reclasificado por reloj cliente |
| Alumno: orden | id, courseNames (de sus ítems), state, expiresAt, paymentState | Orden propia; nombres conservados en el snapshot, sin datos del proveedor ni botón nuevo de pago. Enlazar al detalle para consultar/pagar según reglas existentes |
| Docente: grupo | id, courseName, name, state, periodStart/End, schedule, capacity | Grupo asignado de 002; capacity es máximo, nunca matrícula/ocupación/disponibilidad |
| Admin: acceso | label, href, description | Destino existente según rol; sin inferir cantidades o cargar todos los listados |
| Enlace a recurso | label, href, scope | Ruta interna generada por composición con ID validado; no URL suministrada por contenido libre |

Los IDs son referencias internas de navegación, no claves de autorización.
No copiar texto de chat, referencias de video, incidentes privados o cuerpos de
mensajes al panel. Importes y estados financieros permanecen en sus vistas de
dominio; el panel no calcula dinero o disponibilidad.

## Página parcial

`PagePreview<T>`: items (0–5), page=1, pageSize=5, total autorizado, evaluated
como resultado de esa consulta y destination del listado completo. El dominio
puede devolver total del conjunto: no dividirlo en categorías no consultadas.
Etiqueta: «Vista parcial» y «Ver todas mis matrículas/órdenes/grupos».
No prometer orden cronológico de futuras clases; mantener el orden del dominio.
Un curso repetido en otros grupos/períodos sigue como registros separados.

Si total=0 e items=[]: vacío válido. Si total>0 y página vacía: vista sin elementos,
ofrecer abrir listado/consultar; no inventar filas. Respuestas incoherentes respecto
al contrato actual se rechazan como error recuperable, no como vacío.

## Estado de cada sección de lectura

| Estado | Datos visibles | Acción/entrada |
| --- | --- | --- |
| IDLE / SUSPENDED | Ninguno | Sesión aún no válida, consultándose o retirada |
| LOADING | Ninguno | Consulta intencional en alcance actual; texto de estado |
| READY | Página validada | Ver detalle/listado o consultar manualmente |
| EMPTY | Ningún registro | Explicación y destino válido; total cero confirmado |
| ERROR | Ninguno | Error seguro local; reintentar solo lectura de esa sección |
| DENIED | Ninguno | 401 retira sesión según cliente; 403/404 retiran sección/recurso sin revelar destino ajeno |
| DISPOSED | Ninguno | Abortada/retirada; no acepta nuevas actualizaciones |

Las secciones son independientes: error de órdenes no falsifica matrículas
vacías, pero pérdida de sesión retira ambas. Reintentar incrementa generación
local y limpia primero la vista anterior. Nunca reintenta POST/PUT ni renueva
la sesión periódicamente. Logout fallido conserva el resultado incierto visible;
los datos retirados no se restauran desde la memoria anterior. Reanudar consultas
protegidas requiere sesión nuevamente confirmada o recuperación explícita.

## Estados de interacción de dominio

Confirmación, envío, conflicto, incertidumbre, NO_CHANGE/replay y resultado se
conservan en los controladores existentes. El marco común solo presenta título,
estructura/avisos y navegación, sin convertir estados funcionalmente distintos
en un genérico SUCCESS o reiniciar intenciones al recibir un aviso de fondo.

Chat mantiene cursor/tombstones/confirmaciones; materiales mantienen revisión,
estado/preparación/hash; reservas/pagos mantienen su intención/digest/fechas;
clases mantienen revisiones y transición explícita. No se modelan de nuevo en 006.

## Navegación y página

`NavigationItem`: label, href, roles permitidos, patrón de coincidencia exacto
o descendiente por segmento; `aria-current=page` únicamente para el destino activo.
Una ruta pública no dispara lecturas académicas. Datos de una página retirada
no se guardan en history.state, fragmentos, query o almacenamiento persistente.

`Page`: título único h1, id estable del main, acciones y contenido. Un main por
pantalla; breadcrumb/nav con nombres distintos. El foco inicial en título no
compite con diálogos y no vuelve a saltar por consultar chat/paginación de fondo.

`Gap`: necesidad, dato/permiso ausente, dominio dueño, alternativa del panel y
estado fuera de alcance. Q006-01/Q006-02 y brechas del inventario siguen sin implementarse.

# 006 — Decisiones de diseño

2026-11-23, America/Lima. Revisión local para planificación, base `e2b5840`.
No es prueba de producto ejecutada. Se inspeccionaron código y lockfile existentes;
no se adoptan proveedores, librerías o técnicas externas nuevas.

## R01 — Mantener la pila y el router

**Decisión**: React/CSS y router actual; tokens comunes sin nueva dependencia UI.
**Razón**: los 32 patrones, políticas de ruta y fixtures ya están integrados;
el objetivo es presentación/navegación, no migrar la plataforma.
**Alternativas**: nueva librería de componentes/router descartada por cambio de
foco, diálogos y pruebas sin necesidad demostrada; CSS independiente por pantalla
descartado porque conserva inconsistencias.
Fuentes: [paquete web](../../apps/web/package.json),
[router](../../apps/web/src/app/router.tsx), [CSS base](../../apps/web/src/shared/ui/layout.css).

## R02 — Componer fuera de las features

**Decisión**: `app` adapta clientes de matrícula/oferta a puertos y DTO mínimos de
`features/dashboard`. `shared/ui` solo presenta propiedades; no lee sesión/clientes.
**Razón**: las [fronteras](../../ops/lint/import-boundaries.mjs) prohíben imports
laterales de features y dependencias de shared hacia app/features.
**Alternativas**: importar matrícula/oferta desde perfil o dashboard, o mover
clientes de negocio a shared, descartadas por violar esas fronteras.
Fuentes: [composición actual](../../apps/web/src/app/App.tsx),
[adaptadores](../../apps/web/src/app/http.ts).

## R03 — Lecturas pequeñas y existentes

**Decisión**: dos lecturas paginadas para alumno, una para docente, admin solo
enlaces. Pedir página 1/tamaño 5, admitidos por los contratos de paginación
actuales; usar el total de cada respuesta solo con su significado exacto.
**Razón**: no necesita agregados ni iterar páginas. Errores de una sección no
convierten otras en vacías. Los estados vienen del dominio, no del reloj cliente.
**Alternativas**: fanout de sesiones/chats por grupo, suma de páginas, conteos
vigentes/históricos o nueva consulta global descartados por alcance/costo y semántica.
El límite es de solicitudes y filas devueltas: la lectura heredada de matrículas
reúne el conjunto propio antes de paginar. No se promete costo SQL constante ni
se cambia esa consulta en 006; registrar el riesgo en mediciones futuras de 007.
Fuentes: [cliente matrícula](../../apps/web/src/features/enrollment/api.ts),
[cliente oferta](../../apps/web/src/features/academic-offering/api.ts),
[proyección matrícula](../../apps/api/src/modules/enrollment/application/queries.ts).

## R04 — Alcance de sesión y lecturas intencionales

**Decisión**: usar `SessionProvider.generation/signal`, identidad/rol y alcance
local de montaje/consulta; abortar y descartar también por generación. Mientras
la sesión está consultándose, no mostrar ni volver a consultar datos protegidos.
Cada petición local recibe señal; no invocar cancelación global para retirar
solo una sección. Sin polling ni refresh de sesión iniciado por el panel.
**Razón**: refresh/logout retiran alcance incluso si logout falla; el usuario
puede seguir presente en memoria mientras `loading` es true. La API sigue autorizando.
**Alternativas**: caché global/localStorage, solo abortar sin comprobar generación
o confiar en ocultar enlaces, descartadas por contaminación y respuestas tardías.
Fuente: [sesión](../../apps/web/src/app/session.tsx).

## R05 — Un solo main y propiedad del foco

**Decisión**: marco global con header/nav, sin main exterior. Cada página tiene
un main único/título y destino de salto; navegación móvil es un disclosure no
modal. El cambio de página enfoca el título desde la página; el marco no compite.
Actualizaciones de fondo del chat no mueven foco ni reanuncian todo el historial.
**Razón**: oferta/matrícula/materiales/clases ya tienen main y gestión local de
confirmaciones/foco. Un envoltorio adicional generaría regiones/foco duplicados.
**Alternativas**: main anidado o modal móvil global descartados; conversión por
familias con pruebas limita el riesgo de romper diálogos existentes.
Fuentes: [oferta](../../apps/web/src/features/academic-offering/offering-state.tsx),
[matrícula](../../apps/web/src/features/enrollment/view.tsx),
[moderación](../../apps/web/src/features/classes/moderation.tsx).

## R06 — Accesibilidad verificable y evidencia separada

**Decisión**: medir tokens/estados renderizados, foco/teclado y reflujo, y recorrer
con lector de pantalla; automatización no sustituye observación consentida.
Texto 200% se prueba por aumento real de tamaño, no solo reduciendo el viewport.
Contraste no se acredita únicamente por variables CSS sin comprobar estilos finales.
**Razón**: la [suite previa](../../apps/web/tests/e2e/accessibility.spec.ts) cubre
identidad y sirve de base, no acredita todas las pantallas nuevas.
**Alternativas**: snapshots visuales o emulación contados como ensayo humano,
descartados. Sin captura/grabación de personas o datos privados por defecto.

## R07 — Mantener la separación de aceptación

**Decisión**: harness aislado existente para pruebas propias, YouTube doble para
regresión; emisión real/D13/D10 permanecen pendientes de sus escenarios.
**Razón**: [aceptación 005](../005-clases-chat/evidence/final-acceptance.md) y
constitución distinguen control propio, señal externa, humanos y carga/costo.
**Alternativas**: dar 005 por aceptado al pulirlo o iniciar 007/Cloudflare,
descartadas por exceder autorización y evidencia.

No quedan preguntas bloqueantes de diseño. Los detalles de componentes propuestos
y pruebas se convertirán en tareas antes de implementar; no se ejecutó investigación
remota ni se afirma una revisión independiente adicional completada.

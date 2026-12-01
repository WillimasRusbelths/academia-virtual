# Mercado Pago: demostración con pagos simulados

Decisión del responsable del proyecto, 2026-11-30: utilizar Checkout Pro con
Orders API para dos presentaciones académicas. Izipay queda como antecedente;
esta decisión no habilita cobros reales ni acredita capacidad de concurrencia.

## Configuración y arranque

La aplicación de Mercado Pago debe ser Checkout Pro / API de Orders, entorno
Prueba, Perú. Guardar Access Token y Public Key en `.env.mercadopago.local`
(ignorado por Git). Usar `.env.mercadopago.local.example` como referencia.
El Access Token solo lo utiliza el backend. Checkout Pro redirige al comprador;
la web no necesita exponer la Public Key para este flujo.

Desde PowerShell, en la raíz y con Docker Desktop iniciado:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ops/payments/start-sandbox.ps1
```

El script verifica por GET que la cuenta sea `test_user` de Perú, conserva el ID
del vendedor y crea el proyecto Docker `academia-mercadopago`. La demo utiliza
su propio volumen y cuentas ficticias; no modifica los datos de la revisión Indigo.
Se puede añadir `-SkipBuild` en arranques posteriores sin cambios de código, o
`-Stop` para detener la demo conservando sus datos.

- Web: http://localhost:5175/login
- Swagger: http://localhost:5175/api/docs/
- API directa: http://localhost:3005
- Accesos ficticios: `.cache/mercadopago-demo/accesos.txt`, archivo privado local.

## Presentación al profesor

1. Iniciar sesión con el alumno de laboratorio del archivo privado.
2. Reservar el curso demo de S/ 125.00 y abrir su orden en Mis órdenes.
3. Iniciar el pago y pulsar **Abrir Mercado Pago (prueba)**.
   Abrir el enlace en una ventana de incógnito e ingresar con una cuenta
   **Comprador de prueba de Perú**, distinta del vendedor, creada en Cuentas de
   prueba del panel Developers. No usar un correo inventado como invitado:
   en este ensayo produjo el error de incompatibilidad entre partes reales y de prueba.
4. Completar el checkout exclusivamente con la tarjeta y los datos de prueba
   mostrados en el panel Prueba de Mercado Pago. No usar tarjeta personal.
5. Volver a la academia y actualizar el estado. El backend consulta a la pasarela
   y confirma la matrícula solo si el pago está acreditado y la reserva sigue válida.
6. Comprobar la matrícula y que actualizar/repetir la solicitud no crea otro cobro.
7. Para la otra presentación usar el segundo alumno. Un alumno ya matriculado no
   debe volver a comprar el mismo curso; esto es una regla del sistema.

La consulta técnica se ejecuta cada 15 segundos, en lotes de hasta dos intentos.
La confirmación puede necesitar más de un ciclo. El regreso del navegador nunca
prueba el pago. Cerrar el checkout no significa rechazo: se mantiene pendiente.
El botón **Recuperar enlace de pago** consulta la misma operación sin crear otra.

En la comprobación inicial se creó una orden sandbox y se recuperó su enlace
desde la API y un navegador de prueba. Al visitar el checkout con ese navegador
automatizado, Mercado Pago respondió HTTP 403. La causa no está confirmada.
Posteriormente el responsable abrió el checkout en su navegador y completó el
pago con comprador y tarjeta de prueba. Una consulta autenticada confirmó
la orden `processed`, la transacción `processed/accredited` y PEN 125.00.
El worker aplicó el pago y la consulta HTTP de la academia devolvió `ENROLLED`.
Quedan pendientes el escenario rechazado y las notificaciones externas en staging.

## Notificaciones y límites de esta demo

El endpoint es `POST /api/v1/enrollment/mercadopago/webhook?data.id=...`.
Requiere el secreto de Webhooks en `MP_SANDBOX_WEBHOOK_SECRET` y verifica firma,
antigüedad, vendedor y modo prueba. Sin secreto permanece inhabilitado.
Mercado Pago necesita una URL HTTPS accesible públicamente para enviar notificaciones;
la demo local funciona por consulta de estado y no recibe webhooks externos.
Su entrega real, duplicados y reinicio deben comprobarse al desplegar staging.

El backend limita las operaciones a cuentas de prueba y órdenes `ORDTST`.
La configuración sandbox se rechaza en `production` y en suites `test`.
No se guardan tarjetas, client_token ni respuestas completas de Mercado Pago.
Ante timeout no se repite el POST: se busca por referencia estable en los últimos
29 días. Una operación más antigua requiere conciliación; ausencia o error no
se interpretan como rechazo definitivo sin cargo.

No declarar D02 completamente validada hasta registrar pago aprobado y rechazado,
matrícula resultante, idempotencia y evidencia de notificaciones en staging.
Las pruebas de carga siguen utilizando simulación local, sin llamar a la pasarela.

## Evidencia del incremento

[Resumen sin secretos](evidence/mercadopago-sandbox.json), 2026-11-30:
62 pruebas de API/arquitectura/contratos y 37 de web aprobadas; compilaciones API
y web correctas. Regresión PostgreSQL: 157 de 158 casos pasaron en la primera
ejecución. Se actualizó la expectativa del caso PA22b para incluir la referencia
persistida del proveedor; sus dos variantes pasaron al repetir. No se repitió
toda la suite. La orden sandbox se creó y el enlace se recuperó sin duplicar
el intento, tanto desde API como desde navegador. El HTTP 403 del navegador
automatizado se conserva como antecedente; la compra manual con comprador de
prueba y la matrícula posterior ya fueron verificadas.

Referencias oficiales: [crear una order](https://www.mercadopago.com.pe/developers/es/reference/online-payments/checkout-pro/create-order/post),
[consultar una order](https://www.mercadopago.com.pe/developers/es/reference/online-payments/checkout-pro/get-order/get),
[notificaciones](https://www.mercadopago.com.pe/developers/es/docs/checkout-pro-orders/notifications).

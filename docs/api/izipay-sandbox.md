# Integración pendiente del sandbox de Izipay

Antecedente: el 2026-11-30 el responsable eligió [Mercado Pago](mercadopago-sandbox.md)
para implementar el sandbox de las presentaciones. Esta guía conserva el estado
de Izipay en la revisión anterior.

Estado revisado el 2026-11-29: el responsable aún no tiene cuenta ni credenciales.
La integración externa no está implementada ni validada. No se realizaron llamadas
a Izipay, cobros, registros de comercio ni despliegues durante esta revisión.

## Obtener el acceso

Solicitar a Izipay acceso de pruebas para una integración web de un proyecto
académico. Confirmar qué producto habilitarán y si pueden facilitarlo sin un
comercio afiliado; no se presume aprobación, gratuidad ni acceso automático.
La documentación de [credenciales de Punto Web](https://developers.izipay.pe/credentials/)
indica que el equipo de soporte entrega el acceso al panel. Su sección de
desarrolladores contiene código de comercio, clave API, clave hash y llave RSA.
El [panel sandbox](https://sandbox-panel.izipay.pe/) es de acceso, no una
garantía de alta de una cuenta académica.

Texto sugerido para solicitarlo, sin enviarlo automáticamente:

> Estoy desarrollando una academia virtual como proyecto universitario, con
> frontend React y backend NestJS. Necesito acceso al sandbox para integrar
> checkout, validar notificaciones y consultar operaciones, sin cobros reales.
> ¿Pueden habilitar un entorno académico y confirmar el producto, credenciales,
> tarjetas de prueba vigentes y requisitos de la URL de notificaciones?

Confirmar si el acceso corresponde a Punto Web o Mi Cuenta Web antes de elegir
SDK, endpoints y firma. Guardar las claves privadamente cuando exista la
configuración del adaptador; no pegarlas en chat, documentación ni Git.

## Punto de partida comprobado en el repositorio

| Parte | Situación actual |
| --- | --- |
| Contrato externo | `enrollment/public/payments.ts` define `PaymentGateway`, iniciación, recuperación y evidencia auténtica normalizada |
| Intentos | `application/payments.ts` y `infrastructure/payment-attempts.ts` conservan identidad estable y estados inciertos; la red queda fuera de las transacciones |
| Recepción y conciliación | Existen recibos, verificación atómica y recuperación internas; falta conectarlas con autenticación y consulta del proveedor real |
| Composición | `EnrollmentModule` registra gateway/configuración como `null`; el pago devuelve indisponibilidad sin crear un intento externo |
| Respuesta HTTP | La iniciación devuelve ID y estado, sin datos para abrir un checkout |
| Configuración | No se encontraron nombres de variables Izipay en los archivos `.env` revisados ni en el entorno del proceso; no se imprimieron sus valores |

## Implementación después de confirmar el producto

1. Añadir configuración explícita de sandbox, validada en el servidor, y adaptador
   del producto habilitado. Conservar los pagos externos deshabilitados por defecto.
2. Obtener autorización del checkout desde backend usando importe, moneda y
   referencia de la orden persistida. No aceptar dinero calculado por el navegador.
3. Integrar el formulario oficial en la vista del alumno y ajustar contratos HTTP,
   OpenAPI y política de contenido. No recopilar tarjetas en el backend propio.
4. Recibir y autenticar las notificaciones según el protocolo confirmado, guardar
   evidencia mínima recuperable y conectar la verificación/conciliación existente.
5. Comprobar consulta y recuperación de operaciones inciertas. No asumir
   idempotencia externa, ausencia de cobro tras timeout ni éxito por callback del navegador.
6. Probar aprobación, rechazo, firma inválida, entrega duplicada, desconexión y
   pago tardío, incluyendo invariantes de cupos, propietario y matrícula única.
7. Guardar evidencia de transacciones sandbox reales, sin secretos ni tarjetas.
   Las pruebas locales simuladas no cierran este requisito.

Para Punto Web, el [inicio rápido oficial](https://developers.izipay.pe/web-core/quickstart/)
sitúa la generación del token en backend y usa un SDK de checkout en el navegador.
La [especificación de notificaciones](https://developers.izipay.pe/web-core/notifications/)
describe la entrega POST y su firma. Estos enlaces orientan el análisis, pero
no eligen el producto antes de que Izipay confirme el acceso del proyecto.

El ensayo completo de notificaciones puede necesitar una URL HTTPS accesible
por Izipay. Eso permite preparar un entorno de integración limitado antes del
despliegue general; no significa que la aplicación esté lista para producción.

Después se prepara staging y se ejecuta carga con el generador separado del
servidor. La carga masiva conserva pagos simulados; las comprobaciones de Izipay
se ejecutan aparte en sandbox. D02, capacidad D10 y operación D13 permanecen
pendientes hasta tener sus propias evidencias.

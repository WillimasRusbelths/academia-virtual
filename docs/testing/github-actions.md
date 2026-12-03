# Mostrar y ejecutar las validaciones en GitHub Actions

El nuevo flujo manual **Reservas externas - hasta 2500** prepara una rampa de
reservas contra un entorno aislado en la VM, con mantenimiento temporal y
restauración. Su primera prueba externa debe ser de dos alumnos. Consultar
[requisitos, alcance y recuperación](../../load-tests/azure-enrollment/README.md).
Preparar este flujo no demuestra capacidad de 2500 usuarios ni matrícula pagada.

Un workflow es el proceso completo; contiene trabajos (jobs), y cada trabajo
contiene pasos (steps). Una matriz genera trabajos similares, como los grupos E2E.

```text
GitHub Actions
├── Validación automática (push/PR a main o manual)
│   ├── Calidad del código
│   │   ├── Comprobaciones de sandbox y despliegue con Node
│   │   ├── Lint
│   │   ├── Compilación y tipos
│   │   └── Auditoría informativa de dependencias
│   ├── Pruebas unitarias
│   │   ├── API/web, arquitectura y contratos
│   │   ├── Generar reportes de cobertura
│   │   └── Guardar artefacto de cobertura
│   ├── Pruebas de integración
│   │   ├── API y PostgreSQL
│   │   └── Argon2 y correo SMTP temporal
│   └── E2E (matriz con 17 trabajos, 15 familias)
│       ├── Acceso, registro, recuperación, administración, etc.
│       ├── Matrícula
│       ├── Materiales y clases
│       └── Pulido en tres tamaños de pantalla
├── Mercado Pago sandbox (manual)
│   └── Verificar vendedor y orden de prueba
└── Carga con k6 (manual)
    └── Matrícula: diagnóstico aislado de 2/50/100 VU
```

También se mantienen **Preparacion de Azure** (configuración, pruebas de scripts,
compilación y proxy) y **Despliegue de AcademiaMedix** (publicación condicionada a
ambas validaciones de `main` y a la activación explícita de Azure). Renombrar la
validación automática actualiza su disparador de despliegue; no activa Azure.

## Comprobar conexión con Azure antes de la carga

Antes del ensayo externo existe **Conexion con Azure para carga**
(`azure-load-preflight.yml`), de ejecución manual y solo desde `main`. Utiliza el
entorno `azure-load`, OIDC y las variables `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`,
`AZURE_SUBSCRIPTION_ID`, `AZURE_RESOURCE_GROUP`, `AZURE_VM_NAME` y `APP_ORIGIN`.
La identidad requiere lectura de la VM y de su estado, con alcance sobre ese
recurso. La comprobación puede ejecutarse con la VM desasignada: consulta sus
metadatos y estado, sin encenderla, desplegar ni ejecutar scripts dentro de ella.
No ejecuta k6 ni valida HTTPS, SMTP, permisos de Run Command o capacidad.

La credencial federada debe coincidir con el sujeto OIDC del repositorio y el
entorno `azure-load`. En repositorios que usan sujetos inmutables, el formato es
`repo:PROPIETARIO@ID_PROPIETARIO/REPOSITORIO@ID_REPOSITORIO:environment:azure-load`.
Consultar la [referencia de OIDC de GitHub](https://docs.github.com/en/actions/reference/security/oidc)
antes de configurar el sujeto; no asumir el formato anterior sin identificadores.
No se necesitan secretos SMTP, Mercado Pago, cuentas de administrador o claves SSH
en este workflow. Un resultado verde solo confirma autenticación y acceso de lectura;
el entorno aislado y los escenarios externos de matrícula/clases siguen pendientes.

## Primera comprobación HTTPS externa con k6

El workflow manual **k6 externo - comprobacion publica** usa `azure-load` y exige
que la VM configurada esté en ejecución. GitHub ejecuta solamente k6 contra
`APP_ORIGIN`; no levanta API ni PostgreSQL en el runner. La primera rampa está
fijada en dos usuarios: 5 s de subida, 30 s de meseta y 5 s de bajada, más el
margen de finalización. Solo consulta `/login` y `/health/ready`, comprueba el
contenido y verifica TLS sin seguir redirecciones. No modifica datos ni utiliza
cuentas, SMTP, Mercado Pago o video. Umbrales provisionales de esta comprobación:
cero errores HTTP/checks fallidos, al menos una iteración y p95 inferior a 2 s
para cada lectura. Un resultado verde no acredita reservas, matrícula ni clases.

Los artefactos `azure-k6-public-RUN-INTENTO` conservan métricas agregadas p95/p99,
versión y muestras de recursos del generador, origen y estado de la VM. El SHA
registrado identifica el código del runner; no se presenta como SHA comprobado
del producto desplegado. El workflow no inicia ni desasigna la VM: encenderla
antes del ensayo y detenerla desde Azure al terminar la sesión. La preparación
del entorno aislado y los recorridos autenticados de 2500/500 siguen pendientes.

## Validación automática

Abrir **Actions → Validación automática → ejecución del commit**. Seleccionar el
trabajo en el lateral y después su paso para localizar fallos. Los trabajos de
calidad, unitarias e integración aparecen como cajas independientes. E2E conserva
la caja de matriz; **Show all jobs** muestra los grupos y su resultado individual.

Los tres trabajos usan la acción local `prepare-test-environment` para no duplicar
la preparación. Cada llamada crea un entorno propio, con credenciales efímeras y
datos sintéticos. La acción no convierte estos trabajos en una matriz.

En **Artifacts**, descargar `cobertura-vitest-<run>-<intento>`. Incluye HTML/LCOV de
API y web, resultados de las pruebas y resumen JSON. La cobertura corresponde al
alcance unitario/arquitectura/contratos; no se presenta como cobertura de E2E.

## Mercado Pago sandbox

El workflow consulta al proveedor real **solo mediante GET**. No crea órdenes,
no procesa tarjetas, no cobra dinero y no modifica la base de AcademiaMedix.
Es distinto de las pruebas automáticas de pagos con transportes simulados.

Después de integrar el workflow en `main`, crear el entorno de GitHub
**mercadopago-sandbox** en **Settings → Environments** y limitarlo a `main`:

- Secret de entorno `MP_SANDBOX_ACCESS_TOKEN`: token del vendedor de prueba.
- Variable de entorno `MP_SANDBOX_SELLER_ID`: ID de ese vendedor.

No copiar el archivo privado de la laptop al repositorio. La Public Key no se
necesita para esta consulta. El workflow usa las credenciales únicamente en el
paso de consulta, después de construir la imagen, y no las exporta como artefactos.

Abrir **Actions → Mercado Pago sandbox → Run workflow**, seleccionar `main`:

- `account`, sin `order_id`: comprueba que la cuenta sea del vendedor `test_user`
  de Perú. No acredita un pago.
- `approved`, con un ID `ORDTST...` de una orden existente: exige evidencia de
  acreditación mediante el mismo adaptador que utiliza la aplicación.
- `rejected`, con otro ID `ORDTST...`: exige fallo terminal sin importe cobrado.

Una orden pendiente o evidencia insuficiente falla si se esperaba aprobación o
rechazo. No se convierte la incertidumbre en un resultado aprobado. Crear el pago
de prueba se hace previamente desde la web. El workflow no acredita por sí mismo
que el webhook público haya actualizado la matrícula; esa validación sigue aparte.

El artefacto `mercadopago-sandbox-<run>` guarda solo el resultado agregado, sin
token, identificador de orden, datos de comprador ni respuesta completa del proveedor.

## Carga con k6

Después de integrar en `main`, abrir **Actions → Carga con k6 → Run workflow**.
Empezar con `2` VU. Los únicos perfiles existentes habilitados son `2`, `50` y
`100`; ampliar progresivamente solo después de revisar el ensayo anterior.

El workflow construye la API y usa el escenario de `load-tests/enrollment/` en un
proyecto Docker nuevo: PostgreSQL, correo temporal, API y k6 sin puertos públicos.
Genera cuentas ficticias, inicia sesión, reserva y comprueba repetición idempotente,
titularidad, precio, plazo y ausencia de sobreventa. No invoca Mercado Pago ni video.
Las guardas del escenario y los umbrales existentes se conservan; un fallo de k6 o
de invariantes SQL hace fallar el trabajo. Detiene solo sus servicios al terminar.

El artefacto `k6-matricula-<run>` contiene resumen k6, invariantes SQL, configuración
agregada y alcance del ensayo. No se publican fixtures, cookies, contraseñas o logs
privados. Los artefactos de los workflows manuales se conservan siete días.

**Este diagnóstico comparte runner con la API. No acredita 2500 usuarios de
matrícula ni 500 en clases.** El escenario de clases y la medición externa contra
el despliegue se prepararán por separado. No se ofrece un selector de 2500/500 sin
el escenario y la infraestructura que permitan medirlos correctamente.

Referencias: [ejecución manual de workflows](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)
y [umbrales de k6](https://grafana.com/docs/k6/latest/using-k6/thresholds/).

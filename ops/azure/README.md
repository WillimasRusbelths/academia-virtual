# AcademiaMedix: demostracion en Azure

Estado: desplegado en una VM de Azure. Estos archivos no crean recursos de Azure; la VM se preparo con los pasos de esta guia.

Dominio publico: `https://academiamedx.lat`, detras del CDN de Cloudflare. Configuracion, verificacion y reversion en [docs/infraestructura/dominio-dns-cdn.md](../../docs/infraestructura/dominio-dns-cdn.md).

Las comprobaciones locales y sus limites estan en [validation.json](validation.json). El workflow `Preparacion de Azure` verifica configuracion en Linux y construye la imagen web; no despliega ni consume credito Azure.

Se propone una VM Ubuntu 24.04 LTS x64 con Docker Compose: Caddy sirve la web compilada y HTTPS; API y PostgreSQL solo se comunican por redes privadas. La base nueva es `medix_demo`, con TLS y roles separados. No se cargan alumnos, clases, sesiones ni pagos locales. No se agrega Redis ni un balanceador: su necesidad depende de las mediciones. Caddy actua como proxy hacia una sola API.

Esta topologia no ofrece alta disponibilidad. El disco persistente conserva la base entre reinicios, pero no sustituye un respaldo. No se ha acreditado capacidad de 2500 usuarios de matricula y 500 de clases.

## 1. Crear la VM desde el portal

En [Azure Portal](https://portal.azure.com/), abrir **Maquinas virtuales → Crear → Maquina virtual de Azure**. Seleccionar:

- Suscripcion **Azure for Students** y grupo nuevo `rg-academiamedix-demo`.
- Nombre `vm-academiamedix-demo`, Ubuntu Server 24.04 LTS, arquitectura x64.
- Region habilitada para tu suscripcion. Revisar cuota y precio antes de crear.
- Para comenzar la demostracion, un tamano con al menos 2 vCPU y 4 GiB de RAM; no es una estimacion de capacidad para la carga objetivo. Evitar Spot para la presentacion. Si solo hay opciones fuera del credito disponible, detener la creacion y revisar otra region/tamano.
- Autenticacion por clave SSH. Guardar el archivo privado fuera del repositorio.
- Disco persistente Standard SSD. Configurar apagado automatico para evitar dejar computo encendido.
- IP publica Standard estatica. En el grupo de seguridad permitir 80 y 443 desde Internet; 22 solo desde tu IP. No abrir 3000, 5432 ni 5173.
- Revisar el costo estimado, saldo y fecha de vencimiento del credito estudiantil. Configurar alerta de presupuesto; una alerta no detiene gastos.

En el recurso **IP publica → Configuracion → Etiqueta DNS**, elegir un nombre disponible, por ejemplo `academiamedix-demo-<sufijo>`. Copiar el **FQDN completo que muestra Azure**: sera la direccion temporal. No adivinar el sufijo, pues puede depender de la configuracion regional/DNS. El DNS debe resolver a la IP de la VM antes de iniciar Caddy.

[Guia oficial de VM](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/quick-create-portal) · [IP publica y DNS](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/public-ip-addresses).

## 2. Preparar Ubuntu

Conectarse desde PowerShell con `ssh -i RUTA_A_CLAVE azureuser@FQDN_DE_AZURE`. Dentro de Ubuntu, instalar Git, Python 3, OpenSSL y Docker Engine con su complemento Compose siguiendo [la instalacion oficial de Docker para Ubuntu](https://docs.docker.com/engine/install/ubuntu/). Compose debe admitir `env_file.format: raw` (2.30 o posterior).

Clonar el repositorio publico en `/opt/academiamedix` y seleccionar un commit revisado. Antes de desplegar, comprobar que el resultado de **Validación automática** para ese commit en GitHub Actions sea satisfactorio. No usar una rama movil como prueba de lo que se desplego.

```bash
sudo git clone --branch release/academiamedix-sprint2 https://github.com/WillimasRusbelths/academia-virtual.git /opt/academiamedix
cd /opt/academiamedix
sudo git checkout --detach SHA_COMPLETO_REVISADO
sudo git status --short
```

No copiar `.env`, `.env.test`, `.env.mercadopago.local`, volumenes ni `.cache` de la laptop.

## 3. Correo y configuracion privada

Se requiere un proveedor SMTP autenticado con puerto 587 + STARTTLS o 465 + TLS, y un remitente autorizado por ese proveedor. Es necesario para verificar al primer administrador y recuperar contrasenas. No usar Mailpit en esta VM publica. La disponibilidad gratuita y validacion del remitente dependen del proveedor elegido; falta configurar este servicio antes de desplegar.

```bash
cd /opt/academiamedix
sudo python3 ops/azure/prepare.py \
  --hostname FQDN_DE_AZURE \
  --acme-email TU_CORREO \
  --smtp-host HOST_SMTP \
  --smtp-port 587 \
  --smtp-user USUARIO_SMTP \
  --mail-from REMITENTE_AUTORIZADO
```

La clave SMTP y el token de Mercado Pago se solicitan con entrada oculta. No enviarlos por chat ni guardarlos en Actions. Se generan claves nuevas y certificados privados bajo `/etc/academiamedix`; el programa se niega a sobrescribir una configuracion existente. Los certificados internos de PostgreSQL duran 180 dias; renovar antes del vencimiento. HTTPS publico lo renueva Caddy mientras DNS/puertos sean accesibles.

Se usa `APP_ENV=demo`: permite sandbox de Mercado Pago y conserva las restricciones de HTTPS, cookies seguras, SMTP y TLS de base de datos. No son cobros reales. En la configuracion de webhooks del proveedor, usar `https://FQDN/api/v1/enrollment/mercadopago/webhook` y el secreto correspondiente si se habilitan notificaciones. No establecer una URL de retorno hasta verificar que exista la ruta de la aplicacion.

## 4. Desplegar y crear el administrador

```bash
cd /opt/academiamedix
sudo bash ops/azure/deploy.sh
```

Construye imagenes con etiqueta del commit, valida configuracion, inicializa la base vacia, aplica migraciones y arranca servicios. Nunca ejecuta fixtures ni elimina volumenes. Si falla una migracion, se detiene: revisar y corregir sin borrar la base. Las actualizaciones de esquema no tienen rollback automatico; respaldar antes de actualizar una base usada.

Solo despues de comprobar HTTPS y SMTP, crear el primer administrador por SSH:

```bash
cd /opt/academiamedix
sudo env MEDIX_RELEASE="$(git rev-parse HEAD)" docker compose \
  --env-file /etc/academiamedix/compose.env -f ops/azure/compose.yml \
  exec api npm run admin:bootstrap --workspace @academia/api
```

El asistente solicita los datos y una contrasena provisional oculta; no existe contrasena predeterminada. Usar tu correo real autorizado, verificarlo y establecer la contrasena definitiva. El bootstrap rechaza la creacion si ya existe administrador. No publicar ese acceso ni usar la cuenta de prueba de la laptop.

Comprobar desde otra conexion `https://FQDN/login`, `/health/ready`, verificacion por correo, acceso admin, creacion de oferta y pago sandbox. Confirmar que no aparecen alumnos/clases de prueba anteriores. Swagger interactivo permanece disponible en desarrollo; no se habilita publicamente en `demo`.

## 5. Operacion, respaldo y evidencia

Antes de cada actualizacion, respaldar PostgreSQL con `pg_dump -Fc` ejecutado dentro del contenedor y guardar el archivo fuera del repositorio y fuera de la VM. Proteger tambien las claves de `/etc/academiamedix`: el correo cifrado depende de ellas. Verificar la restauracion en una instancia aislada antes de considerar el respaldo util. No restaurar sesiones/tokens activos sin aplicar el procedimiento de invalidacion existente en `ops/recovery`.

Registrar commit de `/etc/academiamedix/deployed-sha`, region, tamano de VM, disco, version PostgreSQL, tiempo de prueba y resultados. Ejecutar la carga desde otra maquina con fixtures de carga separados de la demostracion, pagos simulados y video simulado. Seguir `load-tests/` y los escenarios del Sprint 1; no dirigir carga contra Mercado Pago ni YouTube. Medir latencias p95/p99, errores, CPU/RAM, conexiones/consultas de PostgreSQL y recursos del generador. Escalar o introducir cache/balanceador solo tras identificar el cuello de botella.

Actions valida el codigo. El [despliegue automatico con OIDC](continuous-deployment.md) esta preparado y desactivado hasta configurar la VM y su identidad. Despues de activarlo, actualiza solo el commit de `main` con ambas validaciones aprobadas y comprueba HTTPS. Las credenciales de pagos y SMTP permanecen en la VM. El primer administrador sigue creandose por SSH.

Al terminar la demostracion, detener y **desasignar** la VM desde Azure. Discos e IP pueden seguir consumiendo credito; revisar todos los recursos. Borrar el grupo elimina tambien datos: hacerlo solo cuando ya no se necesiten y existan respaldos.

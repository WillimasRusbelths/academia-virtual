# Despliegue automatico de AcademiaMedix

El workflow [azure-deploy.yml](../../.github/workflows/azure-deploy.yml) esta **activo desde el 2026-12-09**: cada fusion en `main` que supera las validaciones se despliega sola en la VM de Azure. No crea maquinas ni recursos; la VM, DNS/HTTPS, SMTP y configuracion privada se describen en [README.md](README.md). La evidencia del criterio 12 (CI/CD) esta al final de esta pagina.

El flujo es:

1. Los cambios llegan a `main` mediante el PR revisado.
2. `Validación automática` y `Preparacion de Azure` validan ese commit. Los PR siguen usando entornos aislados; no acceden a la VM.
3. Cuando ambos workflows pasan, se comprueba que el commit siga siendo la version actual de `main`. Un PR, fork, SHA antiguo, workflow incorrecto o intento fallido posterior no autoriza desplegar.
4. GitHub obtiene una identidad temporal de Azure mediante OIDC, limitada a la VM de demostracion. No utiliza claves SSH ni una contrasena Azure almacenada.
5. Azure Run Command obtiene el commit exacto del repositorio publico. Construye las imagenes en la VM, respalda PostgreSQL, valida el respaldo, aplica migraciones y actualiza los contenedores. Conserva los datos y nunca ejecuta fixtures ni crea administradores.
6. Actions exige confirmacion de la VM para ese SHA y verifica por HTTPS `/health/ready` y `/login`. Un fallo conserva el estado fallido del despliegue; no se anuncia como publicado correctamente.

Este proyecto sigue usando `APP_ENV=demo` para Mercado Pago sandbox. La automatizacion publica la demostracion del curso; no habilita cobros reales ni acredita la carga de 2500/500 usuarios.

## Configuracion inicial, una sola vez

La rama con los workflows debe integrarse primero en `main`. Crear el entorno **Settings → Environments → New environment → `azure-demo`** en GitHub. Limitar sus ramas de despliegue a `main`. No activar un requisito de aprobacion manual si se desea publicacion completamente automatica. El OIDC usa el nombre del entorno, que debe coincidir exactamente.

En Azure, crear una **identidad administrada asignada por el usuario** en el mismo grupo de recursos de la VM. Configurar una credencial federada para GitHub con estos valores:

| Campo | Valor |
| --- | --- |
| Emisor | `https://token.actions.githubusercontent.com` |
| Sujeto | `repo:WillimasRusbelths/academia-virtual:environment:azure-demo` |
| Audiencia | `api://AzureADTokenExchange` |

Asignar a esta identidad **Virtual Machine Contributor** con alcance limitado al recurso de la VM. No asignar Owner ni permisos sobre toda la suscripcion. Run Command ejecuta como root: solo codigo revisado de `main` puede llegar a ese paso.

Ejemplo para una terminal con Azure CLI autenticada, una vez creada la VM:

```bash
medix_group=rg-academiamedix-demo
medix_vm=vm-academiamedix-demo
medix_identity=id-academiamedix-github
az identity create --resource-group "$medix_group" --name "$medix_identity"
az identity federated-credential create --resource-group "$medix_group" \
  --identity-name "$medix_identity" --name github-azure-demo \
  --issuer https://token.actions.githubusercontent.com \
  --subject repo:WillimasRusbelths/academia-virtual:environment:azure-demo \
  --audiences api://AzureADTokenExchange
medix_vm_id=$(az vm show --resource-group "$medix_group" --name "$medix_vm" --query id --output tsv)
medix_principal=$(az identity show --resource-group "$medix_group" --name "$medix_identity" --query principalId --output tsv)
az role assignment create --assignee-object-id "$medix_principal" --assignee-principal-type ServicePrincipal \
  --role 'Virtual Machine Contributor' --scope "$medix_vm_id"
```

En **GitHub → Settings → Environments → azure-demo → Environment variables**, completar:

| Variable | Contenido |
| --- | --- |
| `AZURE_CLIENT_ID` | Client ID de la identidad administrada |
| `AZURE_TENANT_ID` | Tenant ID de la identidad |
| `AZURE_SUBSCRIPTION_ID` | Suscripcion Azure for Students seleccionada |
| `AZURE_RESOURCE_GROUP` | Grupo que contiene la VM |
| `AZURE_VM_NAME` | Nombre de la VM |
| `APP_ORIGIN` | `https://` + FQDN real, sin barra final ni ruta |

Son identificadores de conexion, no claves de pagos ni SMTP. Las credenciales de negocio permanecen en `/etc/academiamedix` de la VM. Mantener el agente Azure de la VM activo y su salida HTTPS habilitada; GitHub no necesita acceso SSH publico.

Solo cuando VM, DNS, SMTP y configuracion privada esten preparados, crear la **variable del repositorio** `AZURE_DEPLOY_ENABLED=true` en Settings → Secrets and variables → Actions → Variables. Este interruptor es de configuracion inicial; no requiere confirmacion en cada despliegue. Si esta ausente o es `false`, el workflow omite el acceso a Azure.

Para iniciar el primer despliegue, **Actions → Despliegue de AcademiaMedix → Run workflow**, elegir `main` e introducir el SHA completo actual de `main`, que debe tener ambos workflows aprobados. El primer administrador se crea despues mediante el asistente SSH existente. Para actualizaciones posteriores basta integrar el siguiente PR en `main`.

## Operacion y limites

- Los despliegues se serializan y la VM usa un bloqueo adicional. Si `main` cambia antes de comenzar, la version antigua se omite sin contactar Azure (la ejecucion queda verde con el despliegue omitido) y se espera la validacion nueva. Un lanzamiento manual con un SHA antiguo si falla.
- Las fuentes por commit quedan en `/opt/academiamedix-deploy/releases/SHA`; el checkout manual anterior no se modifica. Los volumenes conservan el proyecto `academiamedix-demo`.
- Los respaldos previos se guardan con permisos privados en `/etc/academiamedix/backups`. No se envian a GitHub. Copiarlos fuera de la VM, proteger las claves y verificar restauracion sigue siendo necesario; no hay borrado automatico y debe vigilarse el espacio de disco.
- El log detallado queda privado en `/var/log/academiamedix/deploy-SHA.log`. Run Command solo recibe la confirmacion final, porque limita la salida. Si falla, revisar el log por SSH; no copiar archivos privados a un issue o al chat.
- No existe rollback automatico de migraciones. Si falla un cambio de esquema o de salud, corregirlo y publicar un nuevo commit validado. No borrar volumenes ni restaurar datos sin revisar el procedimiento de recuperacion.
- La VM debe estar encendida. El flujo no la crea ni la enciende. Compilar en la VM consume sus recursos y las actualizaciones pueden producir una interrupcion breve; programar la demostracion y la carga fuera de un despliegue.
- Cancelar Actions no cancela necesariamente Run Command en Azure. Esperar a que termine o revisar su estado antes de reintentar. El bloqueo impide dos migraciones simultaneas.
- La comprobacion externa verifica salud y contenido publico; no prueba un correo, una matricula o un pago real. Los recorridos completos siguen usando datos aislados en CI.

## Evidencia del criterio 12 (CI/CD)

**CI:** cada PR y cada push a `main` ejecutan `Validación automática` ([v00-linux.yml](../../.github/workflows/v00-linux.yml)) y `Preparacion de Azure` ([azure-package.yml](../../.github/workflows/azure-package.yml)): calidad del código, pruebas unitarias, de integración con PostgreSQL y 17 grupos E2E con Playwright, más el empaquetado para Azure.

**CD:** cuando las dos validaciones de un commit de `main` pasan, `Despliegue de AcademiaMedix` lo publica en la VM sin intervención.

| Fecha (UTC) | Corrida | Commit | Qué demuestra |
|---|---|---|---|
| 2026-12-09 04:38 | [48229948579](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/48229948579) | `e0b1a85` | Primer despliegue, lanzado a mano con el SHA verificado: correcto |
| 2026-12-09 05:17 | [48234894495](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/48234894495) | `5008bec` | Un commit que `main` ya había reemplazado se omite en verde, sin tocar Azure (PR #32) |
| 2026-12-11 02:12 | [48696353423](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/48696353423) | `6de9658` | CI del PR #33: las 22 comprobaciones pasan, sin acceso a la VM |
| 2026-12-11 02:31–02:54 | [48698775572](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/48698775572) | `3fb653a` | Al fusionar el PR #33, `Validación automática` vuelve a pasar sobre `main` (23 min) |
| 2026-12-11 02:32 | [48698861024](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/48698861024) | `3fb653a` | Terminó primero `Preparacion de Azure`: el flujo comprueba que falta la otra validación y no despliega |
| 2026-12-11 02:54–02:56 | [48701727898](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/48701727898) | `3fb653a` | **Despliegue automático al fusionar:** con ambas validaciones aprobadas, publica en la VM y verifica `/health/ready` y `/login` por HTTPS |

Las corridas en rojo del 2026-12-09 (04:44 y 05:02) son anteriores al PR #32. La validación roja de `5008bec` ([48233840056](https://github.com/WillimasRusbelths/academia-virtual/actions/runs/48233840056)) se debió a la prueba E2E intermitente NM02, corregida en el PR #33. En ese caso el flujo no desplegó, como corresponde.

Referencias: [OIDC de Azure Login](https://github.com/Azure/login), [federacion de identidad administrada](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-create-trust-user-assigned-managed-identity), [Run Command](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/run-command).

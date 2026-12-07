#!/usr/bin/env bash
# Solo lo invoca el workflow manual de clases externas. Mismo ciclo de mantenimiento, recuperacion
# y guardas que reservas externas (azure-enrollment/vm.sh), con el arnes de clases.
set -euo pipefail
MEDIX_HARNESS=classes exec /bin/bash "$(cd "$(dirname "$0")" && pwd)/../azure-enrollment/vm.sh" "$@"

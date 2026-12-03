"""Lectura del checkout publico para Docker; no cambia permisos de datos privados."""
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import sys

BASE = Path('/opt/academiamedix-load/releases')


def prepare(directory):
    root = Path(directory)
    if (root.parent != BASE or not re.fullmatch(r'[a-f0-9]{40}', root.name)
            or root.resolve() != root or root.is_symlink()):
        raise ValueError('Checkout publico fuera del directorio autorizado.')

    def git(*args):
        return subprocess.check_output(['git', '-C', str(root), *args])

    if git('rev-parse', 'HEAD').decode().strip() != root.name or git('status', '--porcelain').strip():
        raise ValueError('Se exige checkout limpio de la revision esperada.')
    paths = git('ls-files', '-z').split(b'\0')
    files, directories = [], {root}
    for entry in filter(None, paths):
        relative = PurePosixPath(os.fsdecode(entry))
        if relative.is_absolute() or any(p in ('.', '..', '.git') for p in relative.parts):
            raise ValueError('Ruta versionada no permitida.')
        item = root.joinpath(*relative.parts)
        mode = item.lstat().st_mode
        if not stat.S_ISREG(mode):
            raise ValueError('El checkout de carga no admite enlaces ni archivos especiales.')
        parent = item.parent
        while True:
            if parent.is_symlink() or not parent.is_dir():
                raise ValueError('Directorio versionado no permitido.')
            directories.add(parent)
            if parent == root:
                break
            parent = parent.parent
        files.append((item, 0o755 if mode & stat.S_IXUSR else 0o644))
    if not files:
        raise ValueError('Checkout publico vacio.')
    # Validar todo antes de tocar permisos; .git, runs y configuracion quedan privados.
    for item in directories:
        item.chmod(0o755)
    for item, mode in files:
        item.chmod(mode)
    return len(files)


if __name__ == '__main__':
    try:
        prepare(sys.argv[1])
    except Exception:
        print('No se habilito la lectura del checkout publico. Detalles omitidos.', file=sys.stderr)
        sys.exit(1)

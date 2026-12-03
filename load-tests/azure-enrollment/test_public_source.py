import importlib.util
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('public_source', Path(__file__).with_name('public_source.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class SourcePermissionsTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.base.chmod(0o755)
        self.releases = self.base / 'releases'
        self.releases.mkdir(mode=0o755)
        self.sha = 'a' * 40
        self.root = self.releases / self.sha
        old_mask = os.umask(0o077)
        try:
            (self.root / 'load-tests').mkdir(parents=True)
            (self.root / 'package.json').write_text('{"name":"public-fixture"}')
            (self.root / 'load-tests' / 'serve.mjs').write_text('export {};')
            (self.root / 'run.sh').write_text('#!/bin/sh\nexit 0\n')
            (self.root / 'run.sh').chmod(0o700)
            (self.root / '.git').mkdir()
            self.private = self.base / 'private.env'
            self.private.write_text('synthetic=not-public\n')
        finally:
            os.umask(old_mask)
        self.paths = b'package.json\0load-tests/serve.mjs\0run.sh\0'
        self.base_patch = patch.object(module, 'BASE', self.releases)
        self.base_patch.start()
        self.addCleanup(self.base_patch.stop)
        self.git_patch = patch.object(module.subprocess, 'check_output', side_effect=self.git)
        self.git_patch.start()
        self.addCleanup(self.git_patch.stop)

    def git(self, args):
        return {('rev-parse', 'HEAD'): (self.sha + '\n').encode(),
                ('status', '--porcelain'): b'', ('ls-files', '-z'): self.paths}[tuple(args[3:])]

    def test_root_umask_checkout_becomes_readable_without_exposing_private_files(self):
        self.assertEqual(stat.S_IMODE((self.root / 'package.json').stat().st_mode), 0o600)
        def read_as_container_user():
            # El bind de Docker expone este directorio sin los ancestros privados del host.
            def drop():
                os.setgid(65534)
                os.setuid(65534)
            return subprocess.run([sys.executable, '-c',
                'from pathlib import Path; import sys; Path(sys.argv[1]).read_text()',
                str(self.root / 'load-tests' / 'serve.mjs')],
                preexec_fn=drop, capture_output=True).returncode
        self.assertNotEqual(read_as_container_user(), 0)
        self.assertEqual(module.prepare(self.root), 3)
        self.assertEqual(read_as_container_user(), 0)
        self.assertEqual(stat.S_IMODE((self.root / 'package.json').stat().st_mode), 0o644)
        self.assertEqual(stat.S_IMODE((self.root / 'run.sh').stat().st_mode), 0o755)
        self.assertEqual(stat.S_IMODE(self.private.stat().st_mode), 0o600)
        self.assertEqual(stat.S_IMODE((self.root / '.git').stat().st_mode), 0o700)

    def test_escape_and_symlinks_are_rejected_before_permissions_change(self):
        for entry in (b'../private.env\0', b'/etc/passwd\0', b'.git/config\0'):
            self.paths = entry
            with self.assertRaises(ValueError):
                module.prepare(self.root)
        (self.root / 'link').symlink_to(self.private)
        self.paths = b'link\0'
        with self.assertRaises(ValueError):
            module.prepare(self.root)
        self.assertEqual(stat.S_IMODE(self.private.stat().st_mode), 0o600)

    def test_dirty_or_wrong_revision_does_not_change_source_permissions(self):
        for value in (b' M package.json', b'?? private.env'):
            with patch.object(module.subprocess, 'check_output', side_effect=[(self.sha+'\n').encode(), value]):
                with self.assertRaises(ValueError):
                    module.prepare(self.root)
        with patch.object(module.subprocess, 'check_output', return_value=b'b'*40+b'\n'):
            with self.assertRaises(ValueError):
                module.prepare(self.root)
        self.assertEqual(stat.S_IMODE((self.root / 'package.json').stat().st_mode), 0o600)


if __name__ == '__main__':
    unittest.main()

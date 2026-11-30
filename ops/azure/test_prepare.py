"""Pruebas de separacion de secretos y manejo literal de claves SMTP."""
import base64
from pathlib import Path
import tempfile
import unittest
import os
from unittest.mock import patch
from urllib.parse import urlparse
from prepare import configuration, hostname, single_line, write_env
from prepare import main


class ConfigurationTests(unittest.TestCase):
    def test_separate_roles_keys_and_new_database(self):
        api, db = configuration("medix.example.org", "smtp.example.org", 587, "sender", "fake$#'\"password", "sender@example.org")
        runtime, owner = (urlparse(api[name]) for name in ("DATABASE_URL", "MIGRATION_DATABASE_URL"))
        self.assertEqual(runtime.path, "/medix_demo")
        self.assertEqual(runtime.query, "sslmode=verify-full")
        self.assertNotEqual(runtime.username, owner.username)
        self.assertNotEqual(runtime.password, owner.password)
        self.assertEqual(runtime.password, db["MEDIX_RUNTIME_PASSWORD"])
        self.assertEqual(owner.password, db["MEDIX_OWNER_PASSWORD"])
        keys = [base64.b64decode(api[name]) for name in ("MAIL_PAYLOAD_KEY", "RATE_HMAC_KEY")]
        self.assertEqual([len(key) for key in keys], [32, 32])
        self.assertNotEqual(*keys)
        self.assertFalse(any(name.startswith("TEST_") for name in api))

    def test_raw_env_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as temporary:
            target = Path(temporary) / "private.env"
            write_env(target, {"SMTP_PASSWORD": "fake$#'\"value"})
            self.assertEqual(target.read_text(), "SMTP_PASSWORD=fake$#'\"value\n")
            with self.assertRaises(FileExistsError):
                write_env(target, {"SMTP_PASSWORD": "replacement"})

    def test_reject_injection_or_url_instead_of_hostname(self):
        for value in ("https://medix.example.org", "example.org/path", "example.org\nBAD=1", "a..org", "-a.example.org"):
            with self.assertRaises(ValueError):
                hostname(value)
        for value in ("", "x\ny", "x\ry", "x\0y"):
            with self.assertRaises(ValueError):
                single_line(value)

    @unittest.skipUnless(os.name == "posix" and hasattr(os, "geteuid") and os.geteuid() == 0,
                         "Requiere Linux y root para verificar permisos reales")
    def test_linux_preparation_and_no_key_replacement(self):
        with tempfile.TemporaryDirectory() as temporary:
            target = Path(temporary) / "private"
            argv = ["prepare.py", "--hostname", "medix.example.org", "--acme-email", "admin@example.org",
                    "--smtp-host", "smtp.example.org", "--smtp-user", "test", "--mail-from", "admin@example.org",
                    "--output", str(target)]
            with patch("sys.argv", argv), patch("getpass.getpass", return_value="fake$secret"), patch("builtins.input", return_value="n"):
                main()
                original = (target / "api.env").read_bytes()
                with self.assertRaises(SystemExit):
                    main()
                self.assertEqual((target / "api.env").read_bytes(), original)
            self.assertEqual((target / "api.env").stat().st_mode & 0o777, 0o600)
            self.assertEqual((target / "tls/server.key").stat().st_uid, 999)
            self.assertEqual((target / "tls/server.key").stat().st_mode & 0o777, 0o600)


if __name__ == "__main__":
    unittest.main()

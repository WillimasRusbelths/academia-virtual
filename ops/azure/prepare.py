"""Configuracion inicial privada de una VM Ubuntu. No crea recursos Azure ni usuarios."""
import argparse
import base64
import getpass
import os
from pathlib import Path
import re
import secrets
import subprocess


def hostname(value):
    if len(value) > 253 or not re.fullmatch(r"[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?", value):
        raise ValueError("Hostname invalido")
    if "." not in value or any(not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label) for label in value.split(".")):
        raise ValueError("Hostname invalido")
    return value


def single_line(value):
    if not value or any(char in value for char in "\r\n\x00"):
        raise ValueError("Valor vacio o multilinea")
    return value


def email(value):
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
        raise ValueError("Correo invalido")
    return value


def write_env(filename, values):
    # Compose env_file format:raw conserva $, # y comillas de las claves SMTP.
    content = "".join(f"{key}={single_line(value)}\n" for key, value in values.items())
    with open(filename, "x", encoding="utf-8", newline="\n") as handle:
        os.chmod(filename, 0o600)
        handle.write(content)


def configuration(site, smtp_host, smtp_port, smtp_user, smtp_password, sender):
    owner, runtime, postgres = (secrets.token_hex(32) for _ in range(3))
    keys = [base64.b64encode(secrets.token_bytes(32)).decode("ascii") for _ in range(2)]
    api = {
        "DATABASE_URL": f"postgresql://medix_runtime:{runtime}@db:5432/medix_demo?sslmode=verify-full",
        "MIGRATION_DATABASE_URL": f"postgresql://medix_owner:{owner}@db:5432/medix_demo?sslmode=verify-full",
        "MAIL_MODE": "smtp", "MAIL_FROM": email(sender), "MAIL_KEY_ID": "azure-demo-v1",
        "MAIL_PAYLOAD_KEY": keys[0], "RATE_HMAC_KEY": keys[1], "DB_POOL_MAX": "10",
        "SMTP_HOST": hostname(smtp_host), "SMTP_PORT": str(smtp_port),
        "SMTP_SECURE": "true" if smtp_port == 465 else "false",
        "SMTP_REQUIRE_TLS": "true", "SMTP_USER": single_line(smtp_user),
        "SMTP_PASSWORD": single_line(smtp_password),
    }
    database = {"POSTGRES_PASSWORD": postgres, "POSTGRES_DB": "postgres",
                "MEDIX_OWNER_PASSWORD": owner, "MEDIX_RUNTIME_PASSWORD": runtime}
    return api, database


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hostname", required=True, type=hostname)
    parser.add_argument("--acme-email", required=True, type=email)
    parser.add_argument("--smtp-host", required=True, type=hostname)
    parser.add_argument("--smtp-port", type=int, choices=[465, 587], default=587)
    parser.add_argument("--smtp-user", required=True)
    parser.add_argument("--mail-from", required=True, type=email)
    parser.add_argument("--output", default="/etc/academiamedix")
    args = parser.parse_args()
    if os.name != "posix" or os.geteuid() != 0:
        parser.error("Ejecutar con sudo en la VM Ubuntu, no en la laptop")
    target = Path(args.output).resolve()
    # No regenerar claves sobre una instalacion existente.
    if target.exists():
        parser.error("El directorio ya existe: no se modifico ninguna clave")
    password = getpass.getpass("Clave SMTP (oculta): ")
    api, database = configuration(args.hostname, args.smtp_host, args.smtp_port,
                                  args.smtp_user, password, args.mail_from)
    if input("¿Configurar Mercado Pago sandbox? [s/N]: ").strip().lower() == "s":
        token = getpass.getpass("Access Token sandbox (oculto): ")
        seller = input("ID del vendedor de prueba: ").strip()
        if not re.fullmatch(r"[A-Za-z0-9_-]{20,500}", token) or not re.fullmatch(r"\d{1,24}", seller):
            parser.error("Datos sandbox invalidos; no se creo configuracion")
        api.update(MP_SANDBOX_ACCESS_TOKEN=token, MP_SANDBOX_SELLER_ID=seller)
        webhook = getpass.getpass("Secreto de webhook (oculto; Enter para configurar despues): ")
        if webhook:
            if not re.fullmatch(r"[A-Za-z0-9_-]{16,256}", webhook):
                parser.error("Secreto webhook invalido")
            api["MP_SANDBOX_WEBHOOK_SECRET"] = webhook
    os.umask(0o077)
    target.mkdir(parents=True, mode=0o700)
    tls = target / "tls"
    tls.mkdir(mode=0o755)
    # CA privada independiente; certificado con nombre DNS interno verificado.
    commands = [
        ["openssl", "req", "-x509", "-newkey", "rsa:3072", "-nodes", "-days", "365", "-subj", "/CN=AcademiaMedix Demo CA", "-keyout", str(tls / "ca.key"), "-out", str(tls / "ca.crt"), "-addext", "basicConstraints=critical,CA:TRUE"],
        ["openssl", "req", "-newkey", "rsa:3072", "-nodes", "-subj", "/CN=db", "-keyout", str(tls / "server.key"), "-out", str(tls / "server.csr")],
    ]
    (tls / "server.ext").write_text("subjectAltName=DNS:db\nextendedKeyUsage=serverAuth\n", encoding="ascii")
    commands.append(["openssl", "x509", "-req", "-in", str(tls / "server.csr"), "-CA", str(tls / "ca.crt"), "-CAkey", str(tls / "ca.key"), "-CAcreateserial", "-days", "180", "-out", str(tls / "server.crt"), "-extfile", str(tls / "server.ext")])
    for command in commands:
        subprocess.run(command, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    # UID 999 de postgres:16.14-bookworm; API solo recibe ca.crt.
    os.chown(tls / "server.key", 999, 999)
    os.chmod(tls / "server.key", 0o600)
    os.chmod(tls, 0o755)
    for name in ("ca.crt", "server.crt"):
        os.chmod(tls / name, 0o644)
    write_env(target / "api.env", api)
    write_env(target / "database.env", database)
    write_env(target / "compose.env", {"MEDIX_CONFIG_DIR": str(target), "MEDIX_HOST": args.hostname, "ACME_EMAIL": args.acme_email})
    print("Configuracion privada creada. No se crearon cuentas ni datos de demostracion.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError):
        raise SystemExit("Preparacion incompleta. Revisar archivos privados en la VM; valores omitidos.") from None

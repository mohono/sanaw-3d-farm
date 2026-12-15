"""Install the farm route on the English Recall host. Run via deploy.sh --setup."""
from os import chown, link
from pathlib import Path
from subprocess import check_output, run
from tempfile import TemporaryDirectory

HOST = "91-107-173-6.sslip.io"
ROOT = Path("/srv/sanaw-virtual-farm")
CONFIG = Path("/etc/caddy/Caddyfile")
ORIGINAL = HOST + """ {
    encode zstd gzip
    reverse_proxy 127.0.0.1:8080
}"""
UPDATED = HOST + """ {
    encode zstd gzip
    @farm path /sanaw-virtual-farm /sanaw-virtual-farm/*
    handle @farm {
        root * /srv
        file_server
    }
    handle {
        reverse_proxy 127.0.0.1:8080
    }
}"""


def fetch(path):
    return check_output(["curl", "-fsS", "--max-time", "15", "--resolve",
                         f"{HOST}:443:127.0.0.1", f"https://{HOST}{path}"])


def install():
    current = CONFIG.read_text()
    if UPDATED in current:
        return
    if current.count(ORIGINAL) != 1 or "/sanaw-virtual-farm" in current:
        raise SystemExit("Unexpected Caddy routes. Review the server configuration.")

    index = (ROOT / "index.html").read_bytes()
    fetch("/app/")
    with TemporaryDirectory(dir=CONFIG.parent) as tmp:
        candidate = Path(tmp) / "Caddyfile"
        candidate.write_text(current.replace(ORIGINAL, UPDATED))
        run(["caddy", "validate", "--config", candidate, "--adapter", "caddyfile"], check=True)
        if CONFIG.read_text() != current:
            raise SystemExit("Caddy configuration changed during validation.")
        metadata = CONFIG.stat()
        chown(candidate, metadata.st_uid, metadata.st_gid)
        candidate.chmod(metadata.st_mode & 0o777)
        backup = CONFIG.with_name("Caddyfile.before-farm")
        link(CONFIG, backup)
        candidate.replace(CONFIG)
        try:
            run(["systemctl", "reload", "caddy"], check=True)
            if fetch("/sanaw-virtual-farm/") != index:
                raise RuntimeError("Caddy returned a different farm build.")
            fetch("/app/")
        except BaseException:
            backup.replace(CONFIG)
            run(["systemctl", "reload", "caddy"], check=True)
            raise


if __name__ == "__main__":
    install()

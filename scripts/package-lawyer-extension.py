"""Build or verify the restricted lawyer download with manifest.json at the root."""
import argparse
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
src = root / "extensao-advogado"
version = json.loads((src / "chrome/manifest.json").read_text("utf-8"))["version"]
destination = root / "distribuicao" / f"Audita-Peticoes-{version}.zip"
files = {name: src / name for name in (
    "1-INSTALAR-AUDITA.cmd", "COMECE-AQUI.txt", "codex/instalar.mjs",
    "codex/host.mjs", "codex/localizar.mjs", "codex/LEIAME.txt",
)}
for name in (
    "manifest.json", "acao-visual.js", "audita.png", "circunscricoes.js",
    "observacao.js", "painel.css", "painel.html", "painel.js", "portal-df.js",
    "portal.js", "tribunais.js", "visao.js", "worker.js",
):
    files[name] = src / "chrome" / name


def content(path):
    if path.suffix == ".png":
        return path.read_bytes()
    return path.read_text("utf-8").replace("\n", "\r\n").encode("utf-8")


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--check", action="store_true")
if not parser.parse_args().check:
    with ZipFile(destination, "w") as archive:
        for name, path in files.items():
            archive.writestr(ZipInfo(name), content(path), compress_type=ZIP_DEFLATED)
with ZipFile(destination) as archive:
    if sorted(archive.namelist()) != sorted(files):
        raise SystemExit("Lista de arquivos incorreta")
    for name, path in files.items():
        if archive.read(name) != content(path):
            raise SystemExit(f"Arquivo divergente: {name}")
print(f"{destination.name} OK ({len(files)} arquivos)")

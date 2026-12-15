"""Prepare a bounded, CC BY sample from the published Kolibri Studio channel."""
import hashlib
import json
import shutil
import sqlite3
import subprocess
import sys
from pathlib import Path

CHANNEL = "95a52b386f2c485cb97dd60901674a98"
NODES = (
    "b54125674f214cc19a1044f5c6840c1f",  # PhET video
    "be264c76001042cc8ddd53662ceb17a3",  # Learning Equality document
    "6b121b70bef04879a0d6e7e568ff8d6c",  # Learning Equality exercise
    "b4a264695b534111a27615aae998e4d4",  # Learning Equality HTML5
)
BASE = "https://studio.learningequality.org/content"


def fetch(url, dest):
    dest.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["curl", "-fLsS", "--max-time", "60", "--max-filesize", "20000000",
                    url, "-o", str(dest)], check=True)


def main(root):
    root.mkdir(parents=True, exist_ok=False)
    data = root / "KOLIBRI_DATA"
    db = data / "content" / "databases" / (CHANNEL + ".sqlite3")
    fetch(f"{BASE}/databases/{CHANNEL}.sqlite3", db)
    connection = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    manifest = []
    for node in NODES:
        title, kind, license_name, owner = connection.execute(
            "select title,kind,license_name,license_owner from content_contentnode where id=?", (node,)
        ).fetchone()
        if license_name != "CC BY" or owner not in ("PhET", "Learning Equality"):
            raise ValueError(f"Unexpected license for {node}")
        files = connection.execute(
            "select distinct l.id,l.extension,l.file_size from content_file f "
            "join content_localfile l on l.id=f.local_file_id where f.contentnode_id=?", (node,)
        ).fetchall()
        for digest, ext, size in files:
            if len(digest) != 32 or not digest.isalnum() or not ext.isalnum() or size > 20000000:
                raise ValueError("Unexpected file metadata")
            relative = Path("storage") / digest[0] / digest[1] / f"{digest}.{ext}"
            dest = data / "content" / relative
            if not dest.exists():
                fetch(f"{BASE}/{relative.as_posix()}", dest)
            if dest.stat().st_size != size or hashlib.md5(dest.read_bytes()).hexdigest() != digest:
                raise ValueError(f"Checksum mismatch for {relative}")
        manifest.append(dict(id=node, title=title, kind=kind, license=license_name, owner=owner))
    connection.close()
    (root / "attribution.json").write_text(json.dumps(manifest, indent=2))
    shutil.make_archive(str(root), "zip", root)
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve())

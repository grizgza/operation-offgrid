"""Build the disposable 5H.1 example hook wheel. Does not install or run it."""
import argparse
import base64
import csv
import hashlib
import io
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("output_directory", type=Path)
args = parser.parse_args()
here = Path(__file__).resolve().parent
repo = here.parents[2]
branding = repo / "admin/public/branding"
dist = "offgrid_theme-0.1.0.dist-info"
files = {
    "offgrid_theme/__init__.py": b"",
    "offgrid_theme/kolibri_plugin.py": (here / "kolibri_plugin.py").read_bytes(),
    f"{dist}/METADATA": b"Metadata-Version: 2.1\nName: offgrid-theme\nVersion: 0.1.0\n",
    f"{dist}/WHEEL": b"Wheel-Version: 1.0\nGenerator: offgrid-assessment\nRoot-Is-Purelib: true\nTag: py3-none-any\n",
    f"{dist}/entry_points.txt": b"[kolibri.plugins]\noffgrid_theme = offgrid_theme\n",
}
for mode in ("light", "dark"):
    files[f"offgrid_theme/static/offgrid_theme/icon-{mode}.png"] = (
        branding / f"operation-offgrid-icon-{mode}.png"
    ).read_bytes()
records = io.StringIO(newline="")
writer = csv.writer(records, lineterminator="\n")
for name, data in files.items():
    digest = base64.urlsafe_b64encode(hashlib.sha256(data).digest()).rstrip(b"=").decode()
    writer.writerow((name, f"sha256={digest}", len(data)))
writer.writerow((f"{dist}/RECORD", "", ""))
files[f"{dist}/RECORD"] = records.getvalue().encode()
output = args.output_directory / "offgrid_theme-0.1.0-py3-none-any.whl"
with ZipFile(output, "x", ZIP_DEFLATED) as wheel:
    for name, data in files.items():
        wheel.writestr(name, data)
print(output)

import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET

root = Path(__file__).resolve().parents[1]
config = json.loads((root / "docs.json").read_text())
errors = []
pages = [p for g in config["navigation"]["groups"] for p in g["pages"]]
for page in pages:
    path = root / (page + ".mdx")
    if not path.is_file():
        errors.append(f"Missing page: {page}")
        continue
    source = path.read_text()
    if not source.startswith("---\n"):
        errors.append(f"Missing frontmatter: {page}")
    for link in re.findall(r'(?:href|src)="(/[^"]+)"', source):
        target = link.split("#")[0].split("?")[0].lstrip("/")
        if target and not (root / target).is_file() and target not in pages:
            errors.append(f"{page}: unresolved {link}")
for asset in [config["favicon"], *config["logo"].values()]:
    path = root / asset.lstrip("/")
    if not path.is_file():
        errors.append(f"Missing configured asset: {asset}")
for path in (root / "logo").glob("*.svg"):
    try:
        ET.parse(path)
    except ET.ParseError as exc:
        errors.append(f"{path.name}: {exc}")
if errors:
    raise SystemExit("\n".join(errors))
print(f"Static checks passed for {len(pages)} pages and configured logo assets.")

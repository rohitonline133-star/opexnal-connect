"""Build deterministic train/validation text files from approved local documents."""
from __future__ import annotations
import argparse, hashlib, random
from pathlib import Path

EXTENSIONS = {".txt", ".md"}

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, help="Folder containing approved .txt/.md files")
    parser.add_argument("--out-dir", default="data/prepared")
    parser.add_argument("--validation-fraction", type=float, default=0.1)
    parser.add_argument("--seed", type=int, default=1337)
    args = parser.parse_args()
    if not 0.05 <= args.validation_fraction <= 0.30:
        parser.error("validation-fraction must be between 0.05 and 0.30")
    root = Path(args.input).resolve()
    if not root.is_dir(): parser.error("input must be an existing directory")
    docs: dict[str, str] = {}
    for path in sorted(root.rglob("*")):
        if path.is_symlink() or not path.is_file() or path.suffix.lower() not in EXTENSIONS: continue
        try: content = path.read_text(encoding="utf-8").strip()
        except (UnicodeDecodeError, OSError) as exc: raise SystemExit(f"Cannot read UTF-8 corpus file {path}: {exc}")
        if len(content) < 40: continue
        docs.setdefault(hashlib.sha256(content.encode("utf-8")).hexdigest(), content)
    if len(docs) < 2: parser.error("need at least two distinct approved documents of 40+ characters")
    items = list(docs.values()); random.Random(args.seed).shuffle(items)
    split = max(1, min(len(items) - 1, round(len(items) * (1 - args.validation_fraction))))
    out = Path(args.out_dir); out.mkdir(parents=True, exist_ok=True)
    (out / "train.txt").write_text("\\n\\n".join(items[:split]), encoding="utf-8")
    (out / "validation.txt").write_text("\\n\\n".join(items[split:]), encoding="utf-8")
    print(f"Prepared {split} train and {len(items) - split} validation documents (deduplicated).")
    print("Review source rights and remove personal/sensitive data before training.")

if __name__ == "__main__": main()

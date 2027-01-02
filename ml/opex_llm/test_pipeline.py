"""End-to-end smoke test for corpus preparation, tiny training and checkpoint inference."""
import subprocess, sys, tempfile, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent

class OpexPipelineTests(unittest.TestCase):
    def test_prepare_train_and_generate(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp); source = base / "raw"; source.mkdir()
            (source / "one.txt").write_text("Opexnal builds independent language models. " * 12, encoding="utf-8")
            (source / "two.md").write_text("Training and validation documents must remain separate. " * 12, encoding="utf-8")
            (source / "duplicate.txt").write_text((source / "one.txt").read_text(encoding="utf-8"), encoding="utf-8")
            prepared = base / "prepared"
            subprocess.run([sys.executable, str(ROOT / "prepare_corpus.py"), "--input", str(source), "--out-dir", str(prepared)], check=True, capture_output=True, text=True)
            train, val = prepared / "train.txt", prepared / "validation.txt"
            self.assertTrue(train.exists() and val.exists())
            self.assertNotEqual(train.read_text(encoding="utf-8"), val.read_text(encoding="utf-8"))
            checkpoint = base / "tiny.pt"
            subprocess.run([sys.executable, str(ROOT / "train.py"), "--data", str(train), "--validation-data", str(val),
                "--out", str(checkpoint), "--steps", "2", "--batch-size", "2", "--block-size", "8",
                "--width", "16", "--layers", "1", "--heads", "2", "--eval-interval", "1"],
                check=True, capture_output=True, text=True, timeout=120)
            self.assertTrue(checkpoint.is_file())
            generated = subprocess.run([sys.executable, str(ROOT / "generate.py"), "--checkpoint", str(checkpoint),
                "--prompt", "Opex", "--new-tokens", "2"], check=True, capture_output=True, text=True, timeout=120)
            self.assertTrue(generated.stdout.strip())

if __name__ == "__main__": unittest.main()

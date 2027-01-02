"""Train OPEX LLM from random initialization on a UTF-8 text corpus."""
from __future__ import annotations
import argparse, json, math, random
from pathlib import Path
import torch
from model import OpexGPT

def get_batch(data, batch_size, block_size, device):
    if data.numel() <= block_size + 1: raise ValueError("corpus must contain more bytes than block_size + 1")
    starts = torch.randint(0, data.numel() - block_size - 1, (batch_size,))
    x = torch.stack([data[i:i + block_size] for i in starts])
    y = torch.stack([data[i + 1:i + block_size + 1] for i in starts])
    return x.to(device), y.to(device)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--data", required=True); p.add_argument("--out", default="artifacts/opex-gpt-small.pt")
    p.add_argument("--steps", type=int, default=5000); p.add_argument("--batch-size", type=int, default=16)
    p.add_argument("--block-size", type=int, default=256); p.add_argument("--width", type=int, default=256)
    p.add_argument("--layers", type=int, default=6); p.add_argument("--heads", type=int, default=8)
    p.add_argument("--learning-rate", type=float, default=3e-4); p.add_argument("--eval-interval", type=int, default=250)
    p.add_argument("--seed", type=int, default=1337); a = p.parse_args()
    if min(a.steps, a.batch_size, a.eval_interval) < 1: p.error("steps, batch-size and eval-interval must be positive")
    random.seed(a.seed); torch.manual_seed(a.seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    raw = Path(a.data).read_text(encoding="utf-8")
    encoded = torch.tensor(list(raw.encode("utf-8")), dtype=torch.long)
    if encoded.numel() < (a.block_size + 2) * 2: p.error("corpus too small; add more text or reduce block-size")
    split = int(encoded.numel() * 0.9); train_data, val_data = encoded[:split], encoded[split:]
    if val_data.numel() <= a.block_size + 1: p.error("validation split too small; provide a larger corpus")
    model = OpexGPT(block_size=a.block_size, width=a.width, layers=a.layers, heads=a.heads).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=a.learning_rate)
    @torch.no_grad()
    def estimate(data):
        model.eval(); vals = [model(*get_batch(data, a.batch_size, a.block_size, device))[1].item() for _ in range(10)]
        model.train(); return sum(vals) / len(vals)
    for step in range(1, a.steps + 1):
        model.train(); x, y = get_batch(train_data, a.batch_size, a.block_size, device)
        _, loss = model(x, y); optimizer.zero_grad(set_to_none=True); loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); optimizer.step()
        if step == 1 or step % a.eval_interval == 0 or step == a.steps:
            vl = estimate(val_data); tl = estimate(train_data)
            print(json.dumps({"step": step, "train_loss": round(tl, 4), "val_loss": round(vl, 4),
                              "perplexity": round(math.exp(min(vl, 20)), 2), "device": str(device)}), flush=True)
    out = Path(a.out); out.parent.mkdir(parents=True, exist_ok=True)
    config = {"vocab_size": 256, "block_size": a.block_size, "width": a.width, "layers": a.layers, "heads": a.heads, "dropout": 0.1}
    torch.save({"format": "opex-gpt-v1", "config": config, "model_state": model.cpu().state_dict(),
                "training": {"steps": a.steps, "seed": a.seed, "corpus_bytes": encoded.numel()}}, out)
    print(f"Saved trained OPEX weights to {out}")
if __name__ == "__main__": main()

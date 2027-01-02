"""Train OPEX LLM from random initialization on an approved UTF-8 text corpus."""
from __future__ import annotations
import argparse, json, math, random
from pathlib import Path
import torch
from model import OpexGPT

def encode_file(path: str) -> torch.Tensor:
    text = Path(path).read_text(encoding="utf-8")
    return torch.tensor(list(text.encode("utf-8")), dtype=torch.long)

def get_batch(data: torch.Tensor, batch_size: int, block_size: int, device: torch.device):
    if data.numel() <= block_size + 1:
        raise ValueError("corpus must contain more bytes than block_size + 1")
    starts = torch.randint(0, data.numel() - block_size - 1, (batch_size,))
    x = torch.stack([data[i:i + block_size] for i in starts])
    y = torch.stack([data[i + 1:i + block_size + 1] for i in starts])
    return x.to(device), y.to(device)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--data", required=True, help="training UTF-8 corpus")
    p.add_argument("--validation-data", help="separate held-out validation corpus")
    p.add_argument("--out", default="artifacts/opex-gpt-small.pt")
    p.add_argument("--steps", type=int, default=5000)
    p.add_argument("--batch-size", type=int, default=16)
    p.add_argument("--block-size", type=int, default=256)
    p.add_argument("--width", type=int, default=256)
    p.add_argument("--layers", type=int, default=6)
    p.add_argument("--heads", type=int, default=8)
    p.add_argument("--learning-rate", type=float, default=3e-4)
    p.add_argument("--eval-interval", type=int, default=250)
    p.add_argument("--seed", type=int, default=1337)
    a = p.parse_args()
    if min(a.steps, a.batch_size, a.eval_interval, a.block_size, a.width, a.layers, a.heads) < 1:
        p.error("steps, batch-size, eval-interval and model dimensions must be positive")
    if a.width % a.heads: p.error("width must be divisible by heads")
    if a.learning_rate <= 0: p.error("learning-rate must be positive")
    random.seed(a.seed); torch.manual_seed(a.seed)
    if torch.cuda.is_available(): torch.cuda.manual_seed_all(a.seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    train_data = encode_file(a.data)
    if a.validation_data:
        val_data = encode_file(a.validation_data)
    else:
        if train_data.numel() < (a.block_size + 2) * 2:
            p.error("corpus too small; add more text or reduce block-size")
        split = int(train_data.numel() * 0.9)
        train_data, val_data = train_data[:split], train_data[split:]
    if train_data.numel() <= a.block_size + 1 or val_data.numel() <= a.block_size + 1:
        p.error("both train and validation corpora must exceed block-size + 1 bytes")
    model = OpexGPT(block_size=a.block_size, width=a.width, layers=a.layers, heads=a.heads).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=a.learning_rate)
    @torch.no_grad()
    def estimate(data):
        model.eval()
        values = [model(*get_batch(data, a.batch_size, a.block_size, device))[1].item() for _ in range(10)]
        model.train()
        return sum(values) / len(values)
    for step in range(1, a.steps + 1):
        model.train(); x, y = get_batch(train_data, a.batch_size, a.block_size, device)
        _, loss = model(x, y); optimizer.zero_grad(set_to_none=True); loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); optimizer.step()
        if step == 1 or step % a.eval_interval == 0 or step == a.steps:
            train_loss, val_loss = estimate(train_data), estimate(val_data)
            print(json.dumps({"step": step, "train_loss": round(train_loss, 4),
                "val_loss": round(val_loss, 4), "perplexity": round(math.exp(min(val_loss, 20)), 2),
                "device": str(device)}), flush=True)
    output = Path(a.out); output.parent.mkdir(parents=True, exist_ok=True)
    config = {"vocab_size": 256, "block_size": a.block_size, "width": a.width,
              "layers": a.layers, "heads": a.heads, "dropout": 0.1}
    torch.save({"format": "opex-gpt-v1", "config": config, "model_state": model.cpu().state_dict(),
        "training": {"steps": a.steps, "seed": a.seed, "train_bytes": train_data.numel(),
                     "validation_bytes": val_data.numel(), "device": str(device)}}, output)
    print(f"Saved trained OPEX weights to {output}")

if __name__ == "__main__": main()

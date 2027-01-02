"""Generate text with a locally trained OPEX LLM checkpoint."""
import argparse, torch
from model import OpexGPT

def main():
    p = argparse.ArgumentParser(description=__doc__); p.add_argument("--checkpoint", required=True)
    p.add_argument("--prompt", default="Opexnal"); p.add_argument("--new-tokens", type=int, default=120)
    p.add_argument("--temperature", type=float, default=0.8); p.add_argument("--top-k", type=int, default=40)
    a = p.parse_args()
    if a.new_tokens < 0: p.error("new-tokens cannot be negative")
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    ckpt = torch.load(a.checkpoint, map_location=device, weights_only=True)
    if ckpt.get("format") != "opex-gpt-v1": raise ValueError("unsupported checkpoint format")
    model = OpexGPT(**ckpt["config"]).to(device); model.load_state_dict(ckpt["model_state"]); model.eval()
    prompt = torch.tensor([list(a.prompt.encode("utf-8"))], dtype=torch.long, device=device)
    output = model.generate(prompt, a.new_tokens, a.temperature, a.top_k)
    print(bytes(output[0].tolist()).decode("utf-8", errors="replace"))
if __name__ == "__main__": main()

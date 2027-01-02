"""CPU smoke tests for the from-scratch OPEX GPT architecture."""
import unittest
import torch
from model import OpexGPT

class OpexGPTTests(unittest.TestCase):
    def setUp(self):
        torch.manual_seed(7)
        self.model = OpexGPT(block_size=16, width=32, layers=1, heads=4, dropout=0.0).eval()
    def test_forward_and_loss(self):
        tokens = torch.randint(0, 256, (2, 8))
        logits, loss = self.model(tokens, tokens)
        self.assertEqual(tuple(logits.shape), (2, 8, 256))
        self.assertTrue(torch.isfinite(loss).item())
    def test_causal_attention_does_not_read_future_tokens(self):
        first = torch.tensor([[1, 2, 3, 4, 5]])
        changed_future = torch.tensor([[1, 2, 3, 99, 100]])
        with torch.no_grad():
            a, _ = self.model(first)
            b, _ = self.model(changed_future)
        torch.testing.assert_close(a[:, :3, :], b[:, :3, :], rtol=1e-5, atol=1e-6)
    def test_rejects_context_longer_than_block_size(self):
        with self.assertRaises(ValueError):
            self.model(torch.zeros((1, 17), dtype=torch.long))

if __name__ == "__main__":
    unittest.main()

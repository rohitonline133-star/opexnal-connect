import pytest

from training.encoding import encode_assistant_only


class FakeTokenizer:
    pad_token_id = 0

    def apply_chat_template(self, *args, **kwargs):
        return {
            "input_ids": [10, 11, 12, 13, 14],
            "attention_mask": [1, 1, 1, 1, 1],
            "assistant_masks": [0, 0, 1, 1, 1],
        }


def test_only_assistant_tokens_receive_training_labels():
    encoded = encode_assistant_only(
        FakeTokenizer(),
        [{"role": "user", "content": "hello"}, {"role": "assistant", "content": "hi"}],
        max_length=7,
    )
    assert encoded["input_ids"] == [10, 11, 12, 13, 14, 0, 0]
    assert encoded["labels"] == [-100, -100, 12, 13, 14, -100, -100]
    assert encoded["attention_mask"] == [1, 1, 1, 1, 1, 0, 0]


def test_rejects_templates_without_assistant_masks():
    class NoMaskTokenizer:
        pad_token_id = 0

        def apply_chat_template(self, *args, **kwargs):
            return {"input_ids": [1, 2], "attention_mask": [1, 1]}

    with pytest.raises(ValueError, match="assistant"):
        encode_assistant_only(NoMaskTokenizer(), [], max_length=4)


def test_rejects_conversation_without_assistant_tokens():
    class UserOnlyTokenizer:
        pad_token_id = 0

        def apply_chat_template(self, *args, **kwargs):
            return {
                "input_ids": [1, 2],
                "attention_mask": [1, 1],
                "assistant_masks": [0, 0],
            }

    with pytest.raises(ValueError, match="no assistant tokens"):
        encode_assistant_only(UserOnlyTokenizer(), [], max_length=4)

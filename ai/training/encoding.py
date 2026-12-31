"""Assistant-only chat-template encoding for supervised fine-tuning."""
from __future__ import annotations


def encode_assistant_only(tokenizer, conversation, max_length: int) -> dict[str, list[int]]:
    """Encode a conversation while masking user/system and padding tokens.

    The tokenizer's chat template must mark assistant spans with generation
    blocks. Fail closed rather than silently training on user prompts.
    """
    if max_length < 2:
        raise ValueError("max_length must be at least 2")
    try:
        encoded = tokenizer.apply_chat_template(
            conversation,
            tokenize=True,
            add_generation_prompt=False,
            return_dict=True,
            return_assistant_tokens_mask=True,
        )
    except (TypeError, ValueError, KeyError) as exc:
        raise ValueError(
            "The selected tokenizer chat template must support assistant generation masks."
        ) from exc

    input_ids = list(encoded.get("input_ids", []))
    attention = list(encoded.get("attention_mask", [1] * len(input_ids)))
    assistant_mask = encoded.get("assistant_masks")
    if assistant_mask is None:
        assistant_mask = encoded.get("assistant_mask")
    if assistant_mask is None:
        raise ValueError("Tokenizer did not return assistant span masks.")
    assistant_mask = list(assistant_mask)

    if not input_ids or len(input_ids) != len(attention) or len(input_ids) != len(assistant_mask):
        raise ValueError("Tokenizer returned inconsistent or empty token masks.")

    input_ids = input_ids[:max_length]
    attention = attention[:max_length]
    assistant_mask = assistant_mask[:max_length]
    labels = [
        token if attended and is_assistant else -100
        for token, attended, is_assistant in zip(input_ids, attention, assistant_mask)
    ]
    if not any(label != -100 for label in labels):
        raise ValueError("Conversation contains no assistant tokens marked for training.")

    pad_id = tokenizer.pad_token_id
    if pad_id is None:
        raise ValueError("Tokenizer must define a pad_token_id (set it to EOS if appropriate).")
    padding = max_length - len(input_ids)
    input_ids.extend([pad_id] * padding)
    attention.extend([0] * padding)
    labels.extend([-100] * padding)
    return {"input_ids": input_ids, "attention_mask": attention, "labels": labels}

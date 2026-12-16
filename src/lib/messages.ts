import { supabase } from "@/integrations/supabase/client";
import { authClient } from "@/lib/auth-client";
import type { Database } from "@/integrations/supabase/types";
import type { FeedAuthor } from "@/lib/posts";
import { apiUrl } from "@/lib/api-client";

const IS_DEV_ENVIRONMENT =
  import.meta.env?.DEV ??
  (typeof process !== "undefined" && process.env["NODE_ENV"] !== "production");

export type MessageRow = Database["public"]["Tables"]["messages"]["Row"];
export type Message = MessageRow;

export type ConversationSummary = {
  id: string;
  lastMessageAt: string;
  lastMessage: string | null;
  others: FeedAuthor[];
  unread: boolean;
};

async function messagesApiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(authClient.getAuthHeader());
  new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  const response = await fetch(apiUrl(path), { ...init, headers, cache: "no-store" });
  const payload = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok)
    throw new Error(payload.error || `Messaging API request failed (${response.status}).`);
  return payload;
}

export async function listConversations(userId: string): Promise<ConversationSummary[]> {
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== userId) {
    throw new Error("Verified authentication is required to list conversations.");
  }
  const payload = await messagesApiRequest<{
    conversations?: Array<{
      id: string;
      last_message_at: string;
      last_message: string | null;
      unread: boolean;
      others: FeedAuthor[];
    }>;
  }>("/api/v1/messages/conversations");
  return (payload.conversations || []).map((conversation) => ({
    id: conversation.id,
    lastMessageAt: conversation.last_message_at,
    lastMessage: conversation.last_message,
    others: conversation.others || [],
    unread: Boolean(conversation.unread),
  }));
}

export type OpenConversationResult =
  | { conversationId: string; requestId?: never }
  | { requestId: string; conversationId?: never };

export type MessageRequestSummary = {
  id: string;
  initial_message: string;
  created_at: string;
  sender: FeedAuthor;
};

/** Open an existing conversation or submit a first-contact request for recipient approval. */
export async function openDirectConversation(
  userId: string,
  otherId: string,
  initialMessage = "",
): Promise<OpenConversationResult> {
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== userId) {
    throw new Error("Verified authentication is required to open a conversation.");
  }
  const payload = await messagesApiRequest<{
    conversation?: { id?: string };
    request?: { id?: string; status?: string };
  }>("/api/v1/messages/conversations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ recipientId: otherId, initialMessage }),
  });
  if (payload.conversation?.id) return { conversationId: payload.conversation.id };
  if (payload.request?.id) return { requestId: payload.request.id };
  throw new Error("The API did not return a conversation or message request.");
}

export async function listMessageRequests(): Promise<MessageRequestSummary[]> {
  const payload = await messagesApiRequest<{ requests?: MessageRequestSummary[] }>(
    "/api/v1/messages/requests",
  );
  return payload.requests || [];
}

export async function respondToMessageRequest(
  requestId: string,
  action: "accept" | "decline",
): Promise<string | null> {
  const payload = await messagesApiRequest<{
    conversation?: { id?: string };
    success?: boolean;
  }>(`/api/v1/messages/requests/${encodeURIComponent(requestId)}/${action}`, {
    method: "POST",
  });
  return payload.conversation?.id || null;
}

export async function getMessages(conversationId: string): Promise<MessageRow[]> {
  const payload = await messagesApiRequest<{ messages?: MessageRow[] }>(
    `/api/v1/messages/${encodeURIComponent(conversationId)}`,
  );
  return payload.messages || [];
}

export async function getConversationPeers(
  conversationId: string,
  userId: string,
): Promise<FeedAuthor[]> {
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== userId) {
    throw new Error("Verified authentication is required to load conversation members.");
  }
  const payload = await messagesApiRequest<{ members?: FeedAuthor[] }>(
    `/api/v1/messages/${encodeURIComponent(conversationId)}/members`,
  );
  return payload.members || [];
}

export type SendMessagePayload = {
  conversationId: string;
  sender: { id: string; username?: string; avatar_url?: string | null };
  text: string;
};

export type SentMessageResult = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  text: string;
  created_at: string;
};

export async function sendMessage(
  conversationIdOrPayload: string | SendMessagePayload,
  senderId?: string,
  body?: string,
): Promise<SentMessageResult> {
  const convId =
    typeof conversationIdOrPayload === "object"
      ? conversationIdOrPayload.conversationId
      : conversationIdOrPayload;
  const textBody =
    typeof conversationIdOrPayload === "object" ? conversationIdOrPayload.text : body || "";
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.id || (senderId && senderId !== data.user.id)) {
    throw new Error("Verified authentication is required to send a message.");
  }
  const payload = await messagesApiRequest<{ message?: Omit<SentMessageResult, "text"> }>(
    `/api/v1/messages/${encodeURIComponent(convId)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: textBody.trim() }),
    },
  );
  if (!payload.message) throw new Error("The API did not return the sent message.");
  return { ...payload.message, text: payload.message.body };
}

export async function deleteMessage(messageId: string, requestingUserId?: string) {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.id || (requestingUserId && requestingUserId !== data.user.id)) {
    throw new Error("Verified authentication is required to delete a message.");
  }
  await messagesApiRequest<{ success: boolean }>(
    `/api/v1/messages/${encodeURIComponent(messageId)}`,
    { method: "DELETE" },
  );
}

export async function markConversationRead(conversationId: string, userId: string) {
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== userId) {
    throw new Error("Verified authentication is required to mark a conversation read.");
  }
  await messagesApiRequest<{ success: boolean }>(
    `/api/v1/messages/${encodeURIComponent(conversationId)}/read`,
    { method: "POST" },
  );
}

/** Local-only reaction state is development-only; production reactions use the API below. */
const LOCAL_MESSAGE_REACTIONS_KEY = "opexnal_message_reactions";
const memoryMessageReactions: Record<string, string> = {};

export function getMessageReactions(): Record<string, string> {
  if (!IS_DEV_ENVIRONMENT || typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCAL_MESSAGE_REACTIONS_KEY);
    return raw ? JSON.parse(raw) : memoryMessageReactions;
  } catch {
    return memoryMessageReactions;
  }
}

export function setMessageReaction(messageId: string, emoji: string) {
  if (!IS_DEV_ENVIRONMENT) return;
  memoryMessageReactions[messageId] = emoji;
  if (typeof window === "undefined") return;
  try {
    const current = getMessageReactions();
    current[messageId] = emoji;
    localStorage.setItem(LOCAL_MESSAGE_REACTIONS_KEY, JSON.stringify(current));
  } catch {
    // Development-only convenience state.
  }
}

export async function fetchMessageReactions(conversationId: string) {
  const payload = await messagesApiRequest<{
    reactions?: Array<{ message_id: string; emoji: string }>;
  }>(`/api/v1/messages/${encodeURIComponent(conversationId)}/reactions`);
  return Object.fromEntries(
    (payload.reactions || []).map((reaction) => [reaction.message_id, reaction.emoji]),
  );
}

export async function updateMessageReaction(messageId: string, emoji: string) {
  await messagesApiRequest<{ reaction: { message_id: string; emoji: string } | null }>(
    `/api/v1/messages/${encodeURIComponent(messageId)}/reaction`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emoji }),
    },
  );
}

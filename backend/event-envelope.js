const EVENT_TYPE = /^[a-z][a-z0-9]*(\.[a-z][a-z0-9_-]*)+$/;
const REQUIRED_FIELDS = ["id", "type", "occurredAt", "version", "payload"];
const ISO_DATE_TIME =
  /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:\\d{2})$/;

/**
 * Validate the cross-language event envelope contract.
 * Throws TypeError with a stable, non-sensitive validation message.
 */
export function parseEventEnvelope(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("Event envelope must be an object.");
  }
  const keys = Object.keys(value).sort();
  const expected = [...REQUIRED_FIELDS].sort();
  if (keys.length !== expected.length || keys.some((key, index) => key !== expected[index])) {
    throw new TypeError("Event envelope fields do not match the shared contract.");
  }
  if (typeof value.id !== "string" || value.id.length < 1 || value.id.length > 128) {
    throw new TypeError("Event id must contain 1 to 128 characters.");
  }
  if (typeof value.type !== "string" || value.type.length > 160 || !EVENT_TYPE.test(value.type)) {
    throw new TypeError("Event type must be a valid namespaced identifier.");
  }
  if (
    typeof value.occurredAt !== "string" ||
    !ISO_DATE_TIME.test(value.occurredAt) ||
    !Number.isFinite(Date.parse(value.occurredAt))
  ) {
    throw new TypeError("Event occurredAt must be an ISO-8601 date-time with timezone.");
  }
  if (!Number.isSafeInteger(value.version) || value.version < 1) {
    throw new TypeError("Event version must be a positive safe integer.");
  }
  if (!value.payload || typeof value.payload !== "object" || Array.isArray(value.payload)) {
    throw new TypeError("Event payload must be an object.");
  }
  return Object.freeze({
    id: value.id,
    type: value.type,
    occurredAt: value.occurredAt,
    version: value.version,
    payload: value.payload,
  });
}

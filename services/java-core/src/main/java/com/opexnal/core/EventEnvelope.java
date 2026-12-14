package com.opexnal.core;

import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;

/** Shared event contract validation for JVM services. */
public record EventEnvelope(String id, String type, String occurredAt, int version, Map<String, Object> payload) {
    private static final Pattern EVENT_TYPE = Pattern.compile("^[a-z][a-z0-9]*(\\.[a-z][a-z0-9_-]*)+$");

    public EventEnvelope {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(type, "type");
        Objects.requireNonNull(occurredAt, "occurredAt");
        Objects.requireNonNull(payload, "payload");
        if (id.isBlank() || id.length() > 128) throw new IllegalArgumentException("invalid event id");
        if (!EVENT_TYPE.matcher(type).matches() || type.length() > 160) throw new IllegalArgumentException("invalid event type");
        if (version < 1) throw new IllegalArgumentException("version must be positive");
        try { Instant.parse(occurredAt); } catch (DateTimeParseException ex) { throw new IllegalArgumentException("occurredAt must be ISO-8601", ex); }
    }
}
package com.opexnal.core;

import static org.junit.jupiter.api.Assertions.*;
import java.util.Map;
import org.junit.jupiter.api.Test;

class EventEnvelopeTest {
    @Test void acceptsValidEnvelope() {
        assertDoesNotThrow(() -> new EventEnvelope("evt-1","post.created","2026-12-14T12:00:00Z",1,Map.of("postId","p1")));
    }
    @Test void rejectsInvalidType() {
        assertThrows(IllegalArgumentException.class, () -> new EventEnvelope("evt-1","Post Created","2026-12-14T12:00:00Z",1,Map.of()));
    }
}
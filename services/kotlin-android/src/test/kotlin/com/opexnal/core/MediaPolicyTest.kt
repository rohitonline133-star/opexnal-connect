package com.opexnal.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class MediaPolicyTest {
    @Test fun acceptsWebpImage() = assertNull(MediaPolicy.validate(MediaCandidate("image/webp", 1024)))
    @Test fun rejectsExecutableMime() = assertEquals("unsupported media type", MediaPolicy.validate(MediaCandidate("application/x-msdownload", 1024)))
}
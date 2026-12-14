import XCTest
@testable import OpexnalCore

final class MediaPolicyTests: XCTestCase {
    func testAcceptsJpeg() { XCTAssertNil(MediaPolicy.validate(mimeType: "image/jpeg", sizeBytes: 1024)) }
    func testRejectsUnknownMime() { XCTAssertEqual(MediaPolicy.validate(mimeType: "application/octet-stream", sizeBytes: 1024), "unsupported media type") }
}
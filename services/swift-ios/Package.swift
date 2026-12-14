// swift-tools-version: 5.9
import PackageDescription
let package = Package(
    name: "OpexnalCore",
    products: [.library(name: "OpexnalCore", targets: ["OpexnalCore"])],
    targets: [
        .target(name: "OpexnalCore"),
        .testTarget(name: "OpexnalCoreTests", dependencies: ["OpexnalCore"])
    ]
)
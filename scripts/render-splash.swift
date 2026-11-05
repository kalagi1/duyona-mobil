// Render the splash layout with the unchanged brand artwork and bundled font.
// Run from the repository root: swift scripts/render-splash.swift
import AppKit
import CoreText

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let logoURL = root.appendingPathComponent("image.png")
let fontURL = root.appendingPathComponent("app/assets/fonts/TAN-Pearl-Regular.ttf")
CTFontManagerRegisterFontsForURL(fontURL as CFURL, .process, nil)
guard let logo = NSImage(contentsOf: logoURL),
      let font = NSFont(name: "TAN-PEARL-Regular", size: 24) else {
    fatalError("The Duyona logo or bundled font could not be loaded.")
}
let canvas = NSSize(width: 160, height: 128)
let color = NSColor(srgbRed: 163.0/255, green: 74.0/255, blue: 56.0/255, alpha: 1)
func render(scale: Int, path: String) throws {
    let pixels = NSSize(width: canvas.width * CGFloat(scale), height: canvas.height * CGFloat(scale))
    guard let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(pixels.width), pixelsHigh: Int(pixels.height), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0),
          let context = NSGraphicsContext(bitmapImageRep: bitmap) else { fatalError("Cannot create splash canvas") }
    bitmap.size = canvas
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = context
    context.cgContext.scaleBy(x: CGFloat(scale), y: CGFloat(scale))
    context.imageInterpolation = .high
    // Original 500px asset includes its own transparent padding. Visible mark is ~77px wide.
    logo.draw(in: NSRect(x: 36, y: 38, width: 88, height: 88))
    let text = NSAttributedString(string: "Duyona", attributes: [.font: font, .foregroundColor: color])
    let size = text.size()
    text.draw(at: NSPoint(x: (canvas.width - size.width) / 2, y: 17))
    NSGraphicsContext.restoreGraphicsState()
    guard let data = bitmap.representation(using: .png, properties: [:]) else { fatalError("Cannot encode splash") }
    let target = root.appendingPathComponent(path)
    try FileManager.default.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
    try data.write(to: target)
}
try render(scale: 3, path: "assets/images/duyona-splash-lockup.png")
let native = "ios/Duyona/Images.xcassets/SplashScreenLogo.imageset/"
if FileManager.default.fileExists(atPath: root.appendingPathComponent(native).path) {
    try render(scale: 1, path: native + "image.png")
    try render(scale: 2, path: native + "image@2x.png")
    try render(scale: 3, path: native + "image@3x.png")
}
print("Splash artwork rendered: 160 × 128 pt, 77 pt symbol, 24 pt wordmark.")

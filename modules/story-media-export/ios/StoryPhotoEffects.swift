import CoreImage
import ImageIO
import UniformTypeIdentifiers
import Vision

enum StoryPhotoEffects {
    static var portraitAvailable: Bool {
        #if targetEnvironment(simulator)
        return false
        #else
        return !VNGeneratePersonSegmentationRequest.supportedRevisions.isEmpty
        #endif
    }

    static func image(_ uri: String) throws -> CIImage {
        let url = try StoryEncoder.localURL(uri)
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceThumbnailMaxPixelSize: 2048
              ] as CFDictionary) else {
            throw StoryExportError("Fotoğraf okunamadı.")
        }
        return CIImage(cgImage: image)
    }

    static func apply(_ uri: String, _ effect: String) throws -> [String: Any] {
        let original = try image(uri)
        let result: CIImage
        switch effect {
        case "enhance":
            result = original.autoAdjustmentFilters(options: [.enhance: true, .redEye: false]).reduce(original) { image, filter in
                filter.setValue(image, forKey: kCIInputImageKey)
                return filter.outputImage ?? image
            }
        case "low-light":
            result = original.applyingFilter("CIHighlightShadowAdjust", parameters: ["inputShadowAmount": 0.65])
        case "portrait":
            guard portraitAvailable else { throw StoryExportError("Portre efekti bu cihazda kullanılamıyor.") }
            let request = VNGeneratePersonSegmentationRequest()
            request.qualityLevel = .balanced
            try VNImageRequestHandler(ciImage: original).perform([request])
            guard let pixels = request.results?.first?.pixelBuffer else {
                throw StoryExportError("Portre için kişi algılanamadı.")
            }
            let mask = fitMask(CIImage(cvPixelBuffer: pixels), to: original.extent)
            guard hasForeground(mask) else { throw StoryExportError("Portre için kişi algılanamadı.") }
            let blurred = original.clampedToExtent().applyingFilter("CIGaussianBlur", parameters: [kCIInputRadiusKey: 22]).cropped(to: original.extent)
            result = original.applyingFilter("CIBlendWithMask", parameters: [kCIInputBackgroundImageKey: blurred, kCIInputMaskImageKey: mask])
        default:
            throw StoryExportError("Fotoğraf efekti desteklenmiyor.")
        }
        return try write(result.cropped(to: original.extent), png: false)
    }

    static var cutoutAvailable: Bool {
        #if targetEnvironment(simulator)
        return false
        #else
        if #available(iOS 17.0, *) {
            return !VNGenerateForegroundInstanceMaskRequest.supportedRevisions.isEmpty
        }
        return false
        #endif
    }

    static func cutout(_ uri: String) throws -> [String: Any] {
        guard #available(iOS 17.0, *), cutoutAvailable else {
            throw StoryExportError("Arka plan kaldırma bu cihazda kullanılamıyor.")
        }
        let original = try image(uri)
        let handler = VNImageRequestHandler(ciImage: original)
        let request = VNGenerateForegroundInstanceMaskRequest()
        try handler.perform([request])
        guard let observation = request.results?.first, !observation.allInstances.isEmpty else {
            throw StoryExportError("Fotoğrafta ayrılabilecek bir nesne bulunamadı.")
        }
        let pixels = try observation.generateMaskedImage(ofInstances: observation.allInstances, from: handler, croppedToInstancesExtent: true)
        return try write(CIImage(cvPixelBuffer: pixels), png: true)
    }

    static func fitMask(_ mask: CIImage, to extent: CGRect) -> CIImage {
        mask.transformed(by: CGAffineTransform(scaleX: extent.width / mask.extent.width, y: extent.height / mask.extent.height))
    }

    static func hasForeground(_ mask: CIImage) -> Bool {
        let maximum = mask.applyingFilter("CIAreaMaximum", parameters: [kCIInputExtentKey: CIVector(cgRect: mask.extent)])
        var pixel = [UInt8](repeating: 0, count: 4)
        CIContext().render(maximum, toBitmap: &pixel, rowBytes: 4, bounds: CGRect(x: 0, y: 0, width: 1, height: 1), format: .RGBA8, colorSpace: nil)
        return pixel[0] > 127
    }

    static func write(_ image: CIImage, png: Bool) throws -> [String: Any] {
        let context = CIContext()
        guard let rendered = context.createCGImage(image, from: image.extent, format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)) else {
            throw StoryExportError("Fotoğraf işlenemedi.")
        }
        let type = png ? UTType.png : UTType.jpeg
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString).appendingPathExtension(png ? "png" : "jpg")
        guard let destination = CGImageDestinationCreateWithURL(url as CFURL, type.identifier as CFString, 1, nil) else {
            throw StoryExportError("Fotoğraf dosyası oluşturulamadı.")
        }
        CGImageDestinationAddImage(destination, rendered, png ? nil : [kCGImageDestinationLossyCompressionQuality: 0.95] as CFDictionary)
        guard CGImageDestinationFinalize(destination) else {
            try? FileManager.default.removeItem(at: url)
            throw StoryExportError("Fotoğraf kaydedilemedi.")
        }
        return ["uri": url.absoluteString, "width": rendered.width, "height": rendered.height]
    }
}

import AVFoundation
import CoreImage
import ImageIO
import UniformTypeIdentifiers

private let canvas = CGRect(x: 0, y: 0, width: 1080, height: 1920)
private let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!
private final class AnimatedImage {
  let source: CGImageSource
  let ends: [Double]
  let duration: Double
  let size: CGSize
  private var cachedIndex = -1
  private var cachedImage: CIImage?
  init(url: URL) throws {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, [kCGImageSourceShouldCache: false] as CFDictionary), CGImageSourceGetType(source) as String? == UTType.gif.identifier else { throw StoryExportError("GIF çözümlenemedi; sabit görsele dönüştürülmedi.") }
    self.source = source
    let count = CGImageSourceGetCount(source)
    guard count > 1 && count <= 3000 else { throw StoryExportError("Hareketli GIF gerekli.") }
    var ends: [Double] = []; var duration = 0.0
    for index in 0..<count {
      let properties = CGImageSourceCopyPropertiesAtIndex(source, index, nil) as? [CFString: Any]
      let gif = properties?[kCGImagePropertyGIFDictionary] as? [CFString: Any]
      let raw = gif?[kCGImagePropertyGIFUnclampedDelayTime] as? Double ?? gif?[kCGImagePropertyGIFDelayTime] as? Double ?? 0.1
      duration += raw < 0.02 ? 0.1 : raw; ends.append(duration)
    }
    guard let image = CGImageSourceCreateImageAtIndex(source, 0, nil), image.width * image.height <= 4_194_304 else { throw StoryExportError("GIF çözünürlüğü çok büyük.") }
    size = CGSize(width: image.width, height: image.height); self.ends = ends; self.duration = duration
  }
  func image(at time: Double) throws -> CIImage {
    let local = time.truncatingRemainder(dividingBy: duration)
    let index = ends.firstIndex(where: { $0 > local }) ?? ends.count - 1
    if index == cachedIndex, let cachedImage { return cachedImage }
    guard let frame = CGImageSourceCreateImageAtIndex(source, index, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary) else { throw StoryExportError("GIF karesi çözümlenemedi.") }
    let image = CIImage(cgImage: frame); cachedIndex = index; cachedImage = image; return image
  }
}
private struct RenderLayer { let plan: StoryExportLayer; let still: CIImage?; let gif: AnimatedImage? }
final class StoryEncoder {
  let plan: StoryExportPlan
  let token: ExportCancellation
  let progress: (Double) -> Void
  let context = CIContext(options: [.cacheIntermediates: false, .workingColorSpace: colorSpace, .outputColorSpace: colorSpace])
  static var outputDirectory: URL { FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("duyona-stories-v1/exports", isDirectory: true) }
  init(plan: StoryExportPlan, token: ExportCancellation, progress: @escaping (Double) -> Void) { self.plan = plan; self.token = token; self.progress = progress }
  static func localURL(_ value: String) throws -> URL {
    guard let url = URL(string: value), url.isFileURL, FileManager.default.fileExists(atPath: url.path) else { throw StoryExportError("Yerel medya dosyası bulunamadı.") }; return url
  }
  private func placed(_ image: CIImage, size: CGSize, transform: StoryPlacement, contain: Bool) -> CIImage {
    let rect = image.extent
    let scale = (contain ? min(size.width / rect.width, size.height / rect.height) : max(size.width / rect.width, size.height / rect.height)) * transform.scale
    return image.transformed(by: CGAffineTransform(translationX: -rect.midX, y: -rect.midY)).transformed(by: CGAffineTransform(scaleX: scale, y: scale)).transformed(by: CGAffineTransform(rotationAngle: -transform.rotation)).transformed(by: CGAffineTransform(translationX: transform.x * 1080, y: (1 - transform.y) * 1920))
  }
  private func composed(_ background: CIImage?, layers: [RenderLayer], time: Double) throws -> CIImage {
    var result = CIImage(color: CIColor(red: 18.0 / 255, green: 18.0 / 255, blue: 18.0 / 255)).cropped(to: canvas)
    if let background { result = background.composited(over: result) }
    for layer in layers {
      if let start=layer.plan.startMs,time*1000<start {continue}
      if let end=layer.plan.endMs,time*1000>=end {continue}
      let animation = layer.plan.animation
      let frame = animation?.frame(time * 1000, durationMs: plan.durationMs)
      if animation != nil && frame == nil { continue }
      var overlay = layer.still
      if layer.plan.kind == "image", overlay == nil, let url = URL(string: layer.plan.uri) {
        overlay = CIImage(contentsOf: url)
      }
      if let gif = layer.gif, let t = layer.plan.transform, let w = layer.plan.width, let h = layer.plan.height {
        overlay = placed(try gif.image(at: max(0, time - (animation?.startMs ?? 0) / 1000)),
                         size: CGSize(width: w * 1080, height: h * 1920), transform: t, contain: true)
      }
      guard var image = overlay else { continue }
      if let frame {
        image = image.transformed(by: CGAffineTransform(translationX: 0, y: -frame.offset * canvas.height))
        if frame.opacity < 1 {
          image = image.applyingFilter("CIColorMatrix", parameters: ["inputAVector": CIVector(x: 0, y: 0, z: 0, w: frame.opacity)])
        }
      }
      result = image.composited(over: result)
    }
    return result.cropped(to: canvas)
  }
  private func jpeg(_ image: CIImage, to url: URL) throws {
    try context.writeJPEGRepresentation(of: image, to: url, colorSpace: colorSpace, options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.94])
  }
  func run() async throws -> [String: Any] {
    try token.check(); try plan.filter?.validate(); try plan.cameraEffect?.validate(); progress(0)
    guard (!plan.layers.isEmpty || plan.cameraEffect != nil && plan.sourceUri != nil && plan.mime == "video/mp4"), plan.layers.count <= 93, plan.maxBytes > 0, plan.maxBytes <= 31_457_280, ["image/jpeg", "video/mp4"].contains(plan.mime) else { throw StoryExportError("Export planı geçersiz.") }
    var layers: [RenderLayer] = []; var gifPixels = 0.0; var gifCount = 0
    for layer in plan.layers {
      if let start=layer.startMs,let end=layer.endMs {guard start.isFinite,end.isFinite,start>=0,end>start else{throw StoryExportError("Geçersiz altyazı zamanlaması.")}}
      if let animation = layer.animation {
        let effects = ["none", "fade", "slide"]
        guard plan.mime == "video/mp4", effects.contains(animation.enter), effects.contains(animation.exit),
              animation.startMs.isFinite, (0...60000).contains(animation.startMs),
              animation.endMs.map({ $0.isFinite && $0 > animation.startMs && $0 <= 60000 }) ?? true else {
          throw StoryExportError("Geçersiz katman animasyonu.")
        }
      }
      try token.check(); let url = try Self.localURL(layer.uri)
      if layer.kind == "image" {
        guard let image = CIImage(contentsOf: url, options: [.applyOrientationProperty: true]), image.extent.size == canvas.size else { throw StoryExportError("Sahne görüntüsü 1080×1920 olmalı.") }
        layers.append(RenderLayer(plan: layer, still: layer.startMs == nil ? image : nil, gif: nil))
      } else if layer.kind == "gif" {
        guard let t = layer.transform, let w = layer.width, let h = layer.height, [t.x,t.y,t.scale,t.rotation,w,h].allSatisfy({ $0.isFinite }), t.scale > 0, w > 0, h > 0 else { throw StoryExportError("GIF konumu geçersiz.") }
        let gif = try AnimatedImage(url: url); gifCount += 1; gifPixels += gif.size.width * gif.size.height
        guard gifCount <= 6 && gifPixels <= 8_388_608 else { throw StoryExportError("Bu sahnede çok fazla büyük GIF var. GIF sayısını veya boyutunu azalt.") }
        layers.append(RenderLayer(plan: layer, still: nil, gif: gif))
      } else { throw StoryExportError("Desteklenmeyen export katmanı.") }
    }
    if gifCount > 0 && plan.mime != "video/mp4" { throw StoryExportError("GIF animasyonu yalnızca video olarak korunabilir.") }
    try FileManager.default.createDirectory(at: Self.outputDirectory, withIntermediateDirectories: true)
    let output = Self.outputDirectory.appendingPathComponent(UUID().uuidString).appendingPathExtension(plan.mime == "video/mp4" ? "mp4" : "jpg")
    let cover = output.deletingPathExtension().appendingPathExtension("cover.jpg")
    do {
      if plan.mime == "image/jpeg" {
        guard plan.sourceUri == nil && plan.music == nil else { throw StoryExportError("Video sabit görsele dönüştürülemez.") }
        try jpeg(composed(nil, layers: layers, time: 0), to: output); progress(0.9)
      } else { try await encodeVideo(to: output, cover: cover, layers: layers) }
      try token.check(); var result = try await Self.inspect(output)
      guard let bytes = result["bytes"] as? Int, bytes <= plan.maxBytes else { throw StoryExportError("Çıktı backend dosya sınırını aşıyor. Daha kısa bir video seç.") }
      guard result["width"] as? Int == 1080, result["height"] as? Int == 1920 else { throw StoryExportError("Çıktı çözünürlüğü doğrulanamadı.") }
      if plan.mime == "video/mp4" { result["coverUri"] = cover.absoluteString }; progress(1); return result
    } catch { try? FileManager.default.removeItem(at: output); try? FileManager.default.removeItem(at: cover); throw error }
  }
  private func encodeVideo(to output: URL, cover: URL, layers: [RenderLayer]) async throws {
    var asset: AVAsset? = try plan.sourceUri.map { AVURLAsset(url: try Self.localURL($0)) }
    if let effect = plan.cameraEffect, effect.mode == "video", effect.speed != 1, let original = asset {
      asset = try await StoryCameraTimeline.retimed(original, speed: effect.speed)
    }
    let sourceVideo = try await asset?.loadTracks(withMediaType: .video).first
    if asset != nil && sourceVideo == nil { throw StoryExportError("Video izi bulunamadı.") }
    let sourceDuration = try await asset?.load(.duration) ?? CMTime(seconds: plan.durationMs / 1000, preferredTimescale: 600)
    guard sourceDuration.seconds.isFinite, sourceDuration.seconds > 0 else { throw StoryExportError("Geçersiz kaynak süresi.") }
    let boomerang = plan.cameraEffect?.mode == "boomerang"
    let forwardFrames = boomerang ? max(2, Int(floor(min(2, sourceDuration.seconds) * 30))) : 0
    let boomFrames = max(0, forwardFrames * 2 - 2)
    let duration = boomerang ? CMTime(value: Int64(boomFrames), timescale: 30) : sourceDuration
    if plan.cameraEffect != nil && (!sourceDuration.seconds.isFinite || sourceDuration.seconds <= 0 || duration.seconds > 60.1) { throw StoryExportError("Kamera videosunun süresi sınırı aşıyor.") }
    let boomGenerator: AVAssetImageGenerator? = boomerang ? asset.map { AVAssetImageGenerator(asset: $0) } : nil
    boomGenerator?.appliesPreferredTrackTransform = true
    boomGenerator?.maximumSize = CGSize(width: 1920, height: 1920)
    // Camera timestamps need not land on exact 1/30 boundaries (29.97/variable fps).
    // Choose the closest source frame while keeping the output cadence fixed at 30 fps.
    boomGenerator?.requestedTimeToleranceBefore = CMTime(value: 1, timescale: 30)
    boomGenerator?.requestedTimeToleranceAfter = CMTime(value: 1, timescale: 30)
    let seconds = duration.seconds
    guard seconds.isFinite, seconds > 0 else { throw StoryExportError("Video süresi geçersiz.") }
    let preferred = try await sourceVideo?.load(.preferredTransform) ?? .identity
    let naturalSize = try await sourceVideo?.load(.naturalSize) ?? canvas.size
    let bounds = CGRect(origin: .zero, size: naturalSize).applying(preferred)
    let originalVolume = plan.originalVolume ?? 1
    guard originalVolume.isFinite, originalVolume >= 0, originalVolume <= 1 else { throw StoryExportError("Geçersiz video ses seviyesi.") }
    let sourceAudio = boomerang || plan.muted || originalVolume == 0 ? nil : try await asset?.loadTracks(withMediaType: .audio).first
    let mixed = try await StoryAudio.mix(source: sourceAudio, music: plan.music, duration: duration, originalVolume: originalVolume, preservePitch: plan.cameraEffect?.speed != nil && plan.cameraEffect?.speed != 1)
    let hasAudio = mixed != nil
    let bitrate = min(8_000_000, Int((Double(plan.maxBytes) * 8 * 0.87 / seconds) - (hasAudio ? 128_000 : 0)))
    guard bitrate >= 1_200_000 else { throw StoryExportError("Video, 30 MB sınırında kaliteli dışa aktarma için çok uzun. Daha kısa bir video seç.") }
    // Feed explicitly tagged sRGB pixel buffers to the encoder; AVFoundation
    // converts them to standard Rec.709 output. All keys exist on iOS 16.4.
    // Merely tagging unlabelled sRGB pixels as Rec.709 changes their appearance.
    let writer = try AVAssetWriter(outputURL: output, fileType: .mp4); writer.shouldOptimizeForNetworkUse = true
    let videoIn = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: 1080, AVVideoHeightKey: 1920,
      AVVideoColorPropertiesKey: [AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2, AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2, AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2],
      AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: bitrate, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoMaxKeyFrameIntervalKey: 60]])
    videoIn.expectsMediaDataInRealTime = false
    guard writer.canAdd(videoIn) else { throw StoryExportError("H.264 kodlayıcı kullanılamıyor.") }; writer.add(videoIn)
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: videoIn, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: 1080, kCVPixelBufferHeightKey as String: 1920, kCVPixelBufferIOSurfacePropertiesKey as String: [:]])
    var reader: AVAssetReader?; var videoOut: AVAssetReaderOutput?; var audioReader: AVAssetReader?; var audioOut: AVAssetReaderAudioMixOutput?; var audioIn: AVAssetWriterInput?
    if let asset, let sourceVideo, !boomerang {
      let r = try AVAssetReader(asset: asset); reader = r
      let v = AVAssetReaderTrackOutput(track: sourceVideo, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]); v.alwaysCopiesSampleData = false
      guard r.canAdd(v) else { throw StoryExportError("Video çözücü kullanılamıyor.") }; r.add(v); videoOut = v
    }
    if let mixed {
      let r = try AVAssetReader(asset: mixed.asset)
      r.timeRange = CMTimeRange(start: .zero, duration: duration)
      let a = AVAssetReaderAudioMixOutput(audioTracks: mixed.asset.tracks(withMediaType: .audio), audioSettings: [AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 2, AVLinearPCMIsFloatKey: false, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsNonInterleaved: false])
      a.audioMix = mixed.mix; a.alwaysCopiesSampleData = false
      let input = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 128000]); input.expectsMediaDataInRealTime = false
      guard r.canAdd(a), writer.canAdd(input) else { throw StoryExportError("Ses miks kodlayıcısı kullanılamıyor.") }
      r.add(a); writer.add(input); audioReader = r; audioOut = a; audioIn = input
    }
    guard writer.startWriting() else { throw writer.error ?? StoryExportError("MP4 başlatılamadı.") }; writer.startSession(atSourceTime: .zero)
    if let reader, !reader.startReading() { writer.cancelWriting(); throw reader.error ?? StoryExportError("Kaynak video okunamadı.") }
    if let audioReader, !audioReader.startReading() { reader?.cancelReading(); writer.cancelWriting(); throw audioReader.error ?? StoryExportError("Müzik okunamadı.") }
    var effectCurrent: CMSampleBuffer?, effectNext: CMSampleBuffer?
    var videoDone = false, audioDone = audioIn == nil, frame = 0, lastProgress = -1.0, madeCover = false
    let coverTime = max(0, min(plan.coverTimeMs ?? 0, seconds * 1000)) / 1000
    var lastCoverFrame: CIImage?
    do {
      while !videoDone || !audioDone {
        try token.check()
        if writer.status == .failed { throw writer.error ?? StoryExportError("MP4 yazılamadı.") }
        if reader?.status == .failed { throw reader?.error ?? StoryExportError("Kaynak video çözümlenemedi.") }
        if audioReader?.status == .failed { throw audioReader?.error ?? StoryExportError("Ses çözümlenemedi.") }
        var didWork = false
        var boomImage: CIImage?
        if let generator = boomGenerator, !videoDone, videoIn.isReadyForMoreMediaData {
          if frame >= boomFrames { videoDone = true; videoIn.markAsFinished(); continue }
          let index = frame < forwardFrames ? frame : boomFrames - frame
          let result = try await generator.image(at: CMTime(value: Int64(index), timescale: 30))
          boomImage = CIImage(cgImage: result.image)
        }
        try autoreleasepool {
          if !videoDone && videoIn.isReadyForMoreMediaData {
            var background: CIImage?; let time: CMTime
            if let boomImage, let placement = plan.transform {
              time = CMTime(value: Int64(frame), timescale: 30)
              background = placed(plan.filter?.apply(boomImage) ?? boomImage, size: canvas.size, transform: placement, contain: false)
            } else if let videoOut {
              let sample: CMSampleBuffer
              if plan.cameraEffect != nil {
                // Fixed output cadence: hold frames for 0.5x, skip frames for 2x.
                // Keep at most current + lookahead decoded source samples in memory.
                time = CMTime(value: Int64(frame), timescale: 30)
                if time >= duration { videoDone = true; videoIn.markAsFinished(); return }
                if effectCurrent == nil { effectCurrent = videoOut.copyNextSampleBuffer(); effectNext = videoOut.copyNextSampleBuffer() }
                while let next = effectNext, CMSampleBufferGetPresentationTimeStamp(next) <= time {
                  effectCurrent = next; effectNext = videoOut.copyNextSampleBuffer()
                }
                guard let current = effectCurrent else { throw StoryExportError("Kamera videosu boş.") }; sample = current
              } else {
                guard let next = videoOut.copyNextSampleBuffer() else { videoDone = true; videoIn.markAsFinished(); return }
                sample = next; time = CMSampleBufferGetPresentationTimeStamp(sample)
              }
              guard let buffer = CMSampleBufferGetImageBuffer(sample), let placement = plan.transform else { throw StoryExportError("Video karesi veya konumu eksik.") }
              // Track transforms use top-left coordinates, CI uses bottom-left.
              let image = CIImage(cvPixelBuffer: buffer).transformed(by: CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: naturalSize.height)).transformed(by: preferred).transformed(by: CGAffineTransform(translationX: -bounds.minX, y: -bounds.minY)).transformed(by: CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: bounds.height))
              background = placed(plan.filter?.apply(image) ?? image, size: canvas.size, transform: placement, contain: false)
            } else {
              time = CMTime(value: Int64(frame), timescale: 30)
              if time >= duration { videoDone = true; videoIn.markAsFinished(); return }
            }
            if time < .zero || time >= duration { didWork = true; return }
            let image = try composed(background, layers: layers, time: time.seconds)
            if !madeCover {
              if time.seconds >= coverTime { try jpeg(image, to: cover); madeCover = true; lastCoverFrame = nil }
              else { lastCoverFrame = image }
            }
            guard let pool = adaptor.pixelBufferPool else { throw StoryExportError("Video tamponu oluşturulamadı.") }
            var target: CVPixelBuffer?
            guard CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool, &target) == kCVReturnSuccess, let target else { throw StoryExportError("Video için yeterli bellek yok.") }
            context.render(image, to: target, bounds: canvas, colorSpace: colorSpace)
            CVBufferSetAttachment(target, kCVImageBufferCGColorSpaceKey, colorSpace, .shouldPropagate)
            CVBufferSetAttachment(target, kCVImageBufferTransferFunctionKey, kCVImageBufferTransferFunction_sRGB, .shouldPropagate)
            CVBufferSetAttachment(target, kCVImageBufferColorPrimariesKey, kCVImageBufferColorPrimaries_ITU_R_709_2, .shouldPropagate)
            guard adaptor.append(target, withPresentationTime: time) else { throw writer.error ?? StoryExportError("Video karesi yazılamadı.") }
            frame += 1; didWork = true
            let fraction = min(0.94, time.seconds / seconds * 0.94)
            if fraction - lastProgress > 0.01 { progress(fraction); lastProgress = fraction }
          }
          if !audioDone, let audioIn, audioIn.isReadyForMoreMediaData, let audioOut {
            if let sample = audioOut.copyNextSampleBuffer() {
              let time = CMSampleBufferGetPresentationTimeStamp(sample)
              // Preserve original presentation timestamps for BOTH tracks.
              if time >= .zero && time < duration && !audioIn.append(sample) { throw writer.error ?? StoryExportError("Ses yazılamadı.") }
            } else { audioDone = true; audioIn.markAsFinished() }
            didWork = true
          }
        }
        if !didWork { try await Task.sleep(nanoseconds: 2_000_000) }
      }
      if !madeCover, let lastCoverFrame { try jpeg(lastCoverFrame, to: cover); madeCover = true }
      guard frame > 0, madeCover else { throw StoryExportError("Export boş; video üretilmedi.") }
      writer.endSession(atSourceTime: duration)
      await withCheckedContinuation { continuation in writer.finishWriting { continuation.resume() } }
      try token.check()
      guard writer.status == .completed else { throw writer.error ?? StoryExportError("Video tamamlanamadı.") }
      let metadata = try await Self.inspect(output)
      guard abs((metadata["durationMs"] as? Double ?? 0) / 1000 - seconds) < 0.25, metadata["hasAudio"] as? Bool == hasAudio else { throw StoryExportError("Çıktı süresi veya ses izi kaynakla eşleşmiyor.") }
    } catch { audioReader?.cancelReading(); reader?.cancelReading(); writer.cancelWriting(); throw error }
  }
  static func inspect(_ url: URL) async throws -> [String: Any] {
    let bytes = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
    guard bytes > 0 else { throw StoryExportError("Çıktı dosyası boş.") }
    if url.pathExtension.lowercased() != "mp4" {
      guard let source = CGImageSourceCreateWithURL(url as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary), CGImageSourceGetType(source) as String? == UTType.jpeg.identifier else { throw StoryExportError("JPEG çıktısı çözümlenemedi.") }
      return ["uri": url.absoluteString, "mime": "image/jpeg", "width": image.width, "height": image.height, "bytes": bytes, "durationMs": NSNull()]
    }
    let asset = AVURLAsset(url: url); let video = try await asset.loadTracks(withMediaType: .video); let audio = try await asset.loadTracks(withMediaType: .audio)
    guard video.count == 1, audio.count <= 1 else { throw StoryExportError("MP4 izleri geçersiz.") }
    let size = try await video[0].load(.naturalSize), formats = try await video[0].load(.formatDescriptions)
    guard let format = formats.first, CMFormatDescriptionGetMediaSubType(format) == kCMVideoCodecType_H264 else { throw StoryExportError("Çıktı H.264 değil.") }
    if let a = audio.first { let formats = try await a.load(.formatDescriptions); guard let format = formats.first, CMFormatDescriptionGetMediaSubType(format) == kAudioFormatMPEG4AAC else { throw StoryExportError("Çıktı sesi AAC değil.") } }
    let duration = try await asset.load(.duration).seconds
    let generator = AVAssetImageGenerator(asset: asset); generator.appliesPreferredTrackTransform = true; _ = try await generator.image(at: .zero)
    let videoRange = try await video[0].load(.timeRange), audioRange = try await audio.first?.load(.timeRange)
    return ["uri": url.absoluteString, "mime": "video/mp4", "width": Int(size.width), "height": Int(size.height), "bytes": bytes, "durationMs": duration * 1000, "hasAudio": !audio.isEmpty, "codec": "h264", "audioCodec": audio.isEmpty ? "none" : "aac", "frameRate": try await video[0].load(.nominalFrameRate), "videoStartMs": videoRange.start.seconds * 1000, "audioStartMs": (audioRange?.start.seconds ?? 0) * 1000]
  }
}

// Audio is decoded incrementally; no full-file PCM buffer and no fabricated waveform.
enum StoryAudio {
  static func inspect(_ url: URL) async throws -> [String: Any] {
    let asset = AVURLAsset(url: url)
    guard try await !asset.load(.hasProtectedContent) else { throw StoryExportError("DRM korumalı sesler kullanılamaz.") }
    let duration = try await asset.load(.duration).seconds
    let bytes = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
    guard duration.isFinite, duration >= 1, duration <= 600, bytes > 0, bytes <= 52_428_800,
      let track = try await asset.loadTracks(withMediaType: .audio).first else { throw StoryExportError("Desteklenen, 1 saniye–10 dakika ve en fazla 50 MB bir ses dosyası seç.") }
    let reader = try AVAssetReader(asset: asset)
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 8000, AVNumberOfChannelsKey: 1, AVLinearPCMIsFloatKey: true, AVLinearPCMBitDepthKey: 32, AVLinearPCMIsNonInterleaved: false])
    output.alwaysCopiesSampleData = false
    guard reader.canAdd(output) else { throw StoryExportError("Ses biçimi çözümlenemedi.") }; reader.add(output)
    guard reader.startReading() else { throw reader.error ?? StoryExportError("Ses açılamadı.") }
    var peaks = [Float](repeating: 0, count: 80); var samples = 0
    while reader.status == .reading {
      let available: Bool = autoreleasepool {
        guard let sample = output.copyNextSampleBuffer() else { return false }
        guard let block = CMSampleBufferGetDataBuffer(sample) else { return true }
        let count = CMBlockBufferGetDataLength(block) / MemoryLayout<Float>.size
        var values = [Float](repeating: 0, count: count)
        let status = values.withUnsafeMutableBytes { CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: count * 4, destination: $0.baseAddress!) }
        guard status == kCMBlockBufferNoErr else { return true }
        let start = CMSampleBufferGetPresentationTimeStamp(sample).seconds
        for (i, value) in values.enumerated() where value.isFinite {
          let bin = min(79, max(0, Int((start + Double(i) / 8000) / duration * 80)))
          peaks[bin] = max(peaks[bin], min(1, abs(value)))
        }
        samples += count; return true
      }
      if !available { break }
      try Task.checkCancellation()
    }
    guard reader.status == .completed, samples > 0 else { throw reader.error ?? StoryExportError("Ses dosyasının tamamı çözümlenemedi.") }
    var title = "", artist = ""
    for item in try await asset.load(.commonMetadata) {
      if item.commonKey == .commonKeyTitle { title = (try? await item.load(.stringValue)) ?? "" }
      if item.commonKey == .commonKeyArtist { artist = (try? await item.load(.stringValue)) ?? "" }
    }
    return ["durationMs": duration * 1000, "waveform": peaks.map(Double.init), "title": String(title.prefix(120)), "artist": String(artist.prefix(120))]
  }
  static func mix(source: AVAssetTrack?, music: StoryMusic?, duration: CMTime, originalVolume: Double, preservePitch: Bool = false) async throws -> (asset: AVMutableComposition, mix: AVMutableAudioMix)? {
    let composition = AVMutableComposition()
    composition.insertEmptyTimeRange(CMTimeRange(start: .zero, duration: duration))
    var parameters: [AVAudioMixInputParameters] = []
    func insert(_ source: AVAssetTrack, range: CMTimeRange, at: CMTime, volume: Double) throws {
      guard let track = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) else { throw StoryExportError("Ses izi oluşturulamadı.") }
      try track.insertTimeRange(range, of: source, at: at)
      let input = AVMutableAudioMixInputParameters(track: track)
      if preservePitch { input.audioTimePitchAlgorithm = .spectral }
      input.setVolume(Float(volume), at: .zero); parameters.append(input)
    }
    if let source {
      let range = CMTimeRangeGetIntersection(try await source.load(.timeRange), otherRange: CMTimeRange(start: .zero, duration: duration))
      if range.duration > .zero { try insert(source, range: range, at: range.start, volume: originalVolume) }
    }
    if let music {
      guard [music.startMs, music.endMs, music.volume].allSatisfy({ $0.isFinite }), music.startMs >= 0, music.endMs - music.startMs >= 1000, music.endMs - music.startMs <= 60000, music.volume >= 0, music.volume <= 1,
        music.rights.version == 1, ["owner", "permission"].contains(music.rights.basis), music.rights.confirmedAt.isFinite, music.rights.confirmedAt > 0 else { throw StoryExportError("Müzik bölümü veya kullanım hakkı onayı geçersiz.") }
      let url = try StoryEncoder.localURL(music.track.uri), asset = AVURLAsset(url: url)
      let bytes = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
      guard bytes > 0, bytes <= 52_428_800, try await !asset.load(.hasProtectedContent),
        let track = try await asset.loadTracks(withMediaType: .audio).first else { throw StoryExportError("Müzik okunamadı veya DRM korumalı.") }
      let length = try await asset.load(.duration).seconds
      guard length.isFinite, length <= 600, music.endMs <= length * 1000 + 1 else { throw StoryExportError("Seçili bölüm ses dosyasını aşıyor.") }
      let start = CMTime(seconds: music.startMs / 1000, preferredTimescale: 44100)
      let selected = CMTime(seconds: (music.endMs - music.startMs) / 1000, preferredTimescale: 44100)
      let range = CMTimeRange(start: start, duration: CMTimeMinimum(selected, duration))
      let available = try await track.load(.timeRange)
      guard CMTimeRangeContainsTimeRange(available, otherRange: range) else { throw StoryExportError("Seçili ses aralığı çözümlenemiyor.") }
      if music.volume > 0 { try insert(track, range: range, at: .zero, volume: music.volume) }
    }
    if parameters.isEmpty { return nil }
    let mix = AVMutableAudioMix(); mix.inputParameters = parameters
    return (composition, mix)
  }
}


// Camera effects feed the same encoder; there is no second recorder or MP4 writer.
enum StoryCameraTimeline {
  static func retimed(_ source: AVAsset, speed: Double) async throws -> AVAsset {
    guard [0.5, 1.0, 2.0].contains(speed) else { throw StoryExportError("Desteklenmeyen çekim hızı.") }
    let duration = try await source.load(.duration)
    guard duration.seconds.isFinite, duration.seconds > 0, duration.seconds / speed <= 60.1 else { throw StoryExportError("Hızlandırılan/yavaşlatılan video 60 saniyeyi aşamaz.") }
    let result = AVMutableComposition()
    for type in [AVMediaType.video, .audio] {
      for track in try await source.loadTracks(withMediaType: type) {
        guard let target = result.addMutableTrack(withMediaType: type, preferredTrackID: kCMPersistentTrackID_Invalid) else { throw StoryExportError("Kamera izi oluşturulamadı.") }
        let range = CMTimeRangeGetIntersection(try await track.load(.timeRange), otherRange: CMTimeRange(start: .zero, duration: duration))
        if range.duration > .zero { try target.insertTimeRange(range, of: track, at: range.start) }
        if type == .video { target.preferredTransform = try await track.load(.preferredTransform) }
      }
    }
    result.scaleTimeRange(CMTimeRange(start: .zero, duration: duration), toDuration: CMTimeMultiplyByFloat64(duration, multiplier: 1 / speed))
    return result
  }
}

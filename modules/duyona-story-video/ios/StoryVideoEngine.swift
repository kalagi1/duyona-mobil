import Foundation
@preconcurrency import AVFoundation
import CoreImage
import CoreGraphics
import ImageIO
import AudioToolbox

// No UIKit/React dependency: the exact engine can also be exercised on macOS.
final class StoryVideoCancellation: @unchecked Sendable {
  private let lock = NSLock()
  private var stopped = false
  private var handlers: [UUID: () -> Void] = [:]
  func cancel() { lock.lock(); if stopped { lock.unlock(); return }; stopped = true; let callbacks = Array(handlers.values); handlers.removeAll(); lock.unlock(); callbacks.forEach { $0() } }
  func onCancel(_ handler: @escaping () -> Void) -> () -> Void {
    let id = UUID(); lock.lock(); if stopped { lock.unlock(); handler(); return {} }; handlers[id] = handler; lock.unlock()
    return { self.lock.lock(); self.handlers.removeValue(forKey: id); self.lock.unlock() }
  }
  var cancelled: Bool { lock.lock(); defer { lock.unlock() }; return stopped }
}
struct StoryVideoFailure: LocalizedError {
  let code: String
  let message: String
  var errorDescription: String? { "\(code): \(message)" }
}
private func failure(_ code: String, _ message: String) -> StoryVideoFailure { StoryVideoFailure(code: code, message: message) }
// AVFoundation permits distinct serial pumps for each writer input. The holder
// only crosses callback boundaries; each reader/output remains on its own queue.
private struct StoryVideoReference<Value>: @unchecked Sendable { let value: Value }
final class StoryVideoPump: @unchecked Sendable {
  let lock = NSLock()
  var error: Error?
  func fail(_ error: Error) { lock.lock(); if self.error == nil { self.error = error }; lock.unlock() }
}
final class StoryVideoEngine {
  static func localURL(_ uri: String) throws -> URL {
    guard let url = URL(string: uri), url.isFileURL else { throw failure("SOURCE", "Yerel medya dosyası gerekli.") }
    return url
  }
  static func probe(_ uri: String) async throws -> [String: Any] {
    let url = try localURL(uri), asset = AVURLAsset(url: url)
    let duration = try await asset.load(.duration).seconds
    guard duration.isFinite && duration > 0, let track = try await asset.loadTracks(withMediaType: .video).first else { throw failure("CORRUPT_VIDEO", "Video okunamadı.") }
    let natural = try await track.load(.naturalSize), transform = try await track.load(.preferredTransform)
    let size = CGRect(origin: .zero, size: natural).applying(transform).standardized.size
    let fps = try await track.load(.nominalFrameRate), descriptions = try await track.load(.formatDescriptions)
    let bitrate = try await track.load(.estimatedDataRate)
    let codec = descriptions.first.map { CMFormatDescriptionGetMediaSubType($0) } ?? 0
    let audio = try await asset.loadTracks(withMediaType: .audio)
    let audioDescriptions = try await audio.first?.load(.formatDescriptions) ?? []
    let audioType = audioDescriptions.first.map { CMFormatDescriptionGetMediaSubType($0) } ?? 0
    let audioCodec = audioType == kAudioFormatMPEG4AAC ? "aac" : String(audioType)
    let extensions = descriptions.first.flatMap { CMFormatDescriptionGetExtensions($0) } as NSDictionary?
    let transfer = extensions?[kCMFormatDescriptionExtension_TransferFunction] as? String ?? ""
    let hdr = transfer.contains("2084") || transfer.contains("HLG")
    let bytes = (try FileManager.default.attributesOfItem(atPath: url.path)[.size] as? NSNumber)?.doubleValue ?? 0
    return ["width": Int(size.width.rounded()), "height": Int(size.height.rounded()), "durationMs": duration * 1000, "fps": Double(fps), "hasAudio": !audio.isEmpty, "audioCodec": audioCodec, "hdr": hdr, "codec": String(format: "%c%c%c%c", (codec >> 24) & 255, (codec >> 16) & 255, (codec >> 8) & 255, codec & 255), "fileSize": bytes, "bitrate": Double(bitrate)]
  }
  static func export(_ config: [String: Any], token: StoryVideoCancellation, progress: @escaping (Double) -> Void) async throws -> [String: Any] {
    func n(_ key: String, _ fallback: Double = 0) -> Double { (config[key] as? NSNumber)?.doubleValue ?? fallback }
    guard let uri = config["sourceUri"] as? String, let outputUri = config["outputUri"] as? String, let coverUri = config["coverUri"] as? String else { throw failure("CONFIG", "Video export bilgisi eksik.") }
    let source = try localURL(uri), output = try localURL(outputUri), cover = try localURL(coverUri)
    guard source != output && source != cover && !FileManager.default.fileExists(atPath: output.path) && !FileManager.default.fileExists(atPath: cover.path) else { throw failure("OUTPUT", "Çıktı yolu güvenli değil.") }
    var completed = false
    defer { if !completed { try? FileManager.default.removeItem(at: output); try? FileManager.default.removeItem(at: cover) } }
    let width = Int(n("width", 1080)), height = Int(n("height", 1920)), start = n("startMs") / 1000, end = n("endMs") / 1000
    let asset = AVURLAsset(url: source), duration = try await asset.load(.duration).seconds
    guard width > 0 && height > 0 && width % 2 == 0 && height % 2 == 0 && width * height <= 4_194_304, start >= 0 && end <= duration + 0.001 && end > start else { throw failure("RANGE", "Video süresi veya çıktı boyutu geçersiz.") }
    guard let sourceTrack = try await asset.loadTracks(withMediaType: .video).first else { throw failure("CORRUPT_VIDEO", "Video kanalı bulunamadı.") }
    let preferred = try await sourceTrack.load(.preferredTransform)
    let mix = AVMutableComposition()
    guard let videoTrack = mix.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else { throw failure("CODEC", "Video kanalı oluşturulamadı.") }
    let range = CMTimeRange(start: CMTime(seconds: start, preferredTimescale: 60000), duration: CMTime(seconds: end - start, preferredTimescale: 60000))
    try videoTrack.insertTimeRange(range, of: sourceTrack, at: .zero)
    var audioTrack: AVMutableCompositionTrack?
    var audioChannels = 2, audioSampleRate = 48000.0
    if !(config["muted"] as? Bool ?? false), let audio = try await asset.loadTracks(withMediaType: .audio).first {
      if let description = try await audio.load(.formatDescriptions).first, let format = CMAudioFormatDescriptionGetStreamBasicDescription(description) { audioChannels = max(1,min(2,Int(format.pointee.mChannelsPerFrame))); audioSampleRate = min(48000,max(8000,format.pointee.mSampleRate)) }
      audioTrack = mix.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
      // Intersect sparse/offset audio with the same timeline; never independently rebase audio.
      let audioRange = CMTimeRangeGetIntersection(range, otherRange: try await audio.load(.timeRange))
      if audioRange.duration.seconds > 0 { try audioTrack?.insertTimeRange(audioRange, of: audio, at: CMTimeSubtract(audioRange.start, range.start)) }
      else { if let track = audioTrack { mix.removeTrack(track) }; audioTrack = nil }
    }
    let reader = try AVAssetReader(asset: mix), writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
    defer { if !completed { reader.cancelReading(); writer.cancelWriting() } }
    let videoOut = AVAssetReaderTrackOutput(track: videoTrack, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
    videoOut.alwaysCopiesSampleData = false
    guard reader.canAdd(videoOut) else { throw failure("CODEC", "Video çözücü desteklenmiyor.") }; reader.add(videoOut)
    let videoIn = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoColorPropertiesKey: [AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2, AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2, AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2], AVVideoWidthKey: width, AVVideoHeightKey: height, AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: Int(n("bitrate", 8_000_000)), AVVideoMaxKeyFrameIntervalDurationKey: 2, AVVideoExpectedSourceFrameRateKey: n("fps", 30)]])
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: videoIn, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height, kCVPixelBufferIOSurfacePropertiesKey as String: [:]])
    guard writer.canAdd(videoIn) else { throw failure("CODEC", "H.264 encoder desteklenmiyor.") }; writer.add(videoIn)
    var audioOut: AVAssetReaderTrackOutput?, audioIn: AVAssetWriterInput?
    if let track = audioTrack {
      let out = AVAssetReaderTrackOutput(track: track, outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM])
      let input = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: audioSampleRate, AVNumberOfChannelsKey: audioChannels, AVEncoderBitRateKey: 128000])
      guard reader.canAdd(out) else { throw failure("AUDIO_DECODE", "Ses çözücü başlatılamadı: \(String(describing: reader.error))") }
      guard writer.canAdd(input) else { throw failure("AUDIO_CODEC", "AAC encoder başlatılamadı: \(String(describing: writer.error))") }
      reader.add(out); writer.add(input); audioOut = out; audioIn = input
    }
    let canvas = CGRect(x: 0, y: 0, width: width, height: height), context = CIContext(options: [.cacheIntermediates: false])
    let geometry = config["geometry"] as? [String: NSNumber] ?? [:], transform = config["transform"] as? [String: NSNumber] ?? [:]
    let background = config["backgroundRGBA"] as? [Double] ?? [0, 0, 0, 1]
    guard background.count == 4 else { throw failure("CONFIG", "Arka plan geçersiz.") }
    let base = CIImage(color: CIColor(red: background[0], green: background[1], blue: background[2], alpha: 1)).cropped(to: canvas)
    func overlay(_ name: String) throws -> CIImage? {
      guard let uri = config[name] as? String else { return nil }; let url = try localURL(uri)
      guard let image = CIImage(contentsOf: url, options: [.applyOrientationProperty: true]), image.extent.size == canvas.size else { throw failure("OVERLAY", "Katman görseli okunamadı.") }; return image
    }
    let under = try overlay("underlayUri"), over = try overlay("overlayUri")
    let frameScale = transform["scale"]?.doubleValue ?? 1, rotation = transform["rotation"]?.doubleValue ?? 0, panX = transform["x"]?.doubleValue ?? 0, panY = transform["y"]?.doubleValue ?? 0
    let frameTransform = CGAffineTransform(translationX: -canvas.midX, y: -canvas.midY).concatenating(CGAffineTransform(scaleX: frameScale, y: frameScale)).concatenating(CGAffineTransform(rotationAngle: -rotation)).concatenating(CGAffineTransform(translationX: canvas.midX + panX, y: canvas.midY - panY))
    let state = StoryVideoPump(), group = DispatchGroup()
    let videoQueue = DispatchQueue(label: "duyona.video.frames", qos: .userInitiated), audioQueue = DispatchQueue(label: "duyona.video.audio")
    defer { context.clearCaches() }
    if token.cancelled { throw failure("CANCELLED", "İşlem iptal edildi.") }
    guard writer.startWriting() else { throw writer.error ?? failure("CODEC", "Encoder başlatılamadı.") }; writer.startSession(atSourceTime: .zero)
    guard reader.startReading() else { throw reader.error ?? failure("CORRUPT_VIDEO", "Video açılamadı.") }
    group.enter()
    var videoDone = false
    let videoIO = StoryVideoReference(value: (input: videoIn, output: videoOut, writer: writer, adaptor: adaptor))
    videoIn.requestMediaDataWhenReady(on: videoQueue) {
      guard !videoDone else { return }
      while videoIO.value.input.isReadyForMoreMediaData {
        if token.cancelled { state.fail(failure("CANCELLED", "İşlem iptal edildi.")); videoDone = true; videoIO.value.input.markAsFinished(); group.leave(); return }
        guard let sample = videoIO.value.output.copyNextSampleBuffer() else { videoDone = true; videoIO.value.input.markAsFinished(); group.leave(); return }
        autoreleasepool {
          do {
            guard let buffer = CMSampleBufferGetImageBuffer(sample), let pool = videoIO.value.adaptor.pixelBufferPool else { throw failure("DECODE", "Video karesi çözümlenemedi.") }
            var destination: CVPixelBuffer?
            guard CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool, &destination) == kCVReturnSuccess, let target = destination else { throw failure("MEMORY", "Video için yeterli bellek yok.") }
            var frame = CIImage(cvPixelBuffer: buffer).transformed(by: preferred)
            frame = frame.transformed(by: CGAffineTransform(translationX: -frame.extent.minX, y: -frame.extent.minY))
            var result = base
            if config["blur"] as? Bool == true {
              let scale = max(canvas.width / frame.extent.width, canvas.height / frame.extent.height)
              let blurred = frame.transformed(by: CGAffineTransform(scaleX: scale, y: scale)).transformed(by: CGAffineTransform(translationX: (canvas.width-frame.extent.width*scale)/2, y: (canvas.height-frame.extent.height*scale)/2)).clampedToExtent().applyingFilter("CIGaussianBlur", parameters: [kCIInputRadiusKey: n("blurRadius", 105)]).cropped(to: canvas)
              result = blurred.composited(over: result)
            }
            if let image = under { result = image.composited(over: result) }
            if config["visible"] as? Bool != false {
              let w = geometry["width"]?.doubleValue ?? canvas.width, h = geometry["height"]?.doubleValue ?? canvas.height, left = geometry["left"]?.doubleValue ?? 0, top = geometry["top"]?.doubleValue ?? 0
              let placed = frame.transformed(by: CGAffineTransform(scaleX: w/frame.extent.width, y: h/frame.extent.height)).transformed(by: CGAffineTransform(translationX: left, y: canvas.height-top-h)).cropped(to: canvas).transformed(by: frameTransform)
              result = placed.composited(over: result)
            }
            if let image = over { result = image.composited(over: result) }
            context.render(result.cropped(to: canvas), to: target, bounds: canvas, colorSpace: CGColorSpace(name: CGColorSpace.sRGB))
            let pts = CMSampleBufferGetPresentationTimeStamp(sample)
            guard videoIO.value.adaptor.append(target, withPresentationTime: pts) else { throw videoIO.value.writer.error ?? failure("ENCODE", "Video karesi yazılamadı.") }
            progress(min(0.99, max(0, pts.seconds / (end-start))))
          } catch { state.fail(error); token.cancel() }
        }
      }
    }
    let audioFinished = StoryVideoCancellation()
    if let input = audioIn, let output = audioOut {
      group.enter()
      let audioIO = StoryVideoReference(value: (input: input, output: output, writer: writer))
      input.requestMediaDataWhenReady(on: audioQueue) {
        guard !audioFinished.cancelled else { return }
        while audioIO.value.input.isReadyForMoreMediaData {
          if token.cancelled { audioFinished.cancel(); audioIO.value.input.markAsFinished(); group.leave(); return }
          guard let sample = audioIO.value.output.copyNextSampleBuffer() else { audioFinished.cancel(); audioIO.value.input.markAsFinished(); group.leave(); return }
          if !audioIO.value.input.append(sample) { state.fail(audioIO.value.writer.error ?? failure("AUDIO_ENCODE", "Ses yazılamadı.")); token.cancel() }
        }
      }
    }
    // Poll watchdog/cancellation independently of writer backpressure.
    let watchdog = DispatchSource.makeTimerSource(queue: DispatchQueue(label: "duyona.video.watchdog"))
    let deadline = Date().addingTimeInterval(n("timeoutMs", 180000)/1000)
    watchdog.schedule(deadline: .now(), repeating: .milliseconds(100))
    var stopSent = false
    watchdog.setEventHandler { if Date() > deadline { state.fail(failure("TIMEOUT", "Video işlemi zaman aşımına uğradı.")); token.cancel() }; if token.cancelled && !stopSent { stopSent = true; reader.cancelReading(); writer.cancelWriting(); videoQueue.async { if !videoDone { videoDone = true; group.leave() } }; if audioIn != nil { audioQueue.async { /* serialized after the audio pump */ if !audioFinished.cancelled { audioFinished.cancel(); group.leave() } } } } }
    watchdog.resume(); defer { watchdog.cancel() }
    await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in group.notify(queue: .global()) { continuation.resume() } }
    if let error = state.error { throw error }
    if token.cancelled { throw failure("CANCELLED", "İşlem iptal edildi.") }
    if reader.status == .failed { throw reader.error ?? failure("DECODE", "Video çözümlenemedi.") }
    await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in writer.finishWriting { continuation.resume() } }
    guard writer.status == .completed else { throw writer.error ?? failure("ENCODE", "Video dosyası tamamlanamadı.") }
    let metadata = try await probe(outputUri)
    let generator = AVAssetImageGenerator(asset: AVURLAsset(url: output)); generator.appliesPreferredTrackTransform = true
    let removeCoverCancel = token.onCancel { generator.cancelAllCGImageGeneration() }; defer { removeCoverCancel() }
    generator.requestedTimeToleranceBefore = .zero; generator.requestedTimeToleranceAfter = .zero
    let coverTime = min(max(0, n("coverTimeMs")/1000), max(0, (end-start)-1/max(1,n("fps",30))))
    let (image, _) = try await generator.image(at: CMTime(seconds: coverTime, preferredTimescale: 60000))
    guard !token.cancelled else { throw failure("CANCELLED", "İşlem iptal edildi.") }
    guard let destination = CGImageDestinationCreateWithURL(cover as CFURL, "public.jpeg" as CFString, 1, nil) else { throw failure("COVER", "Kapak dosyası oluşturulamadı.") }
    CGImageDestinationAddImage(destination, image, [kCGImageDestinationLossyCompressionQuality: 0.96] as CFDictionary)
    guard CGImageDestinationFinalize(destination) else { throw failure("COVER", "Kapak kaydedilemedi.") }
    completed = true; progress(1)
    return metadata.merging(["uri": outputUri, "coverUri": coverUri, "coverTimeMs": coverTime*1000, "requestedBitrate": Int(n("bitrate",8_000_000)), "mimeType": "video/mp4"]) { _, new in new }
  }
}

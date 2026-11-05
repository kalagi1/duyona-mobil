import ExpoModulesCore
import AVFoundation
import ExpoCamera
import CoreImage
import ImageIO
import Photos
import UniformTypeIdentifiers

struct StoryExportError: LocalizedError {
  let message: String
  var errorDescription: String? { message }
  init(_ message: String) { self.message = message }
}
final class ExportCancellation: @unchecked Sendable {
  private let lock = NSLock()
  private var cancelled = false
  func cancel() { lock.lock(); cancelled = true; lock.unlock() }
  func check() throws { lock.lock(); let value = cancelled; lock.unlock(); if value { throw StoryExportError("EXPORT_CANCELLED") } }
}
// Expo development errors use `reason` (not only `description`). Preserve
// actionable messages and cancellation codes in both debug and release builds.
final class StoryModuleException: Exception, @unchecked Sendable {
  let message: String
  let errorCode: String
  init(_ code: String, _ message: String) { self.message = message; self.errorCode = code; super.init() }
  override var reason: String { message }
  override var code: String { errorCode }
}
public class StoryMediaExportModule: Module {
  private let speech = StorySpeech()
  private var jobs: [String: ExportCancellation] = [:]
  private let lock = NSLock()
  public func definition() -> ModuleDefinition {
    Name("StoryMediaExport")
    View(StoryFilterPreview.self) {
      Events("onState", "onClock")
      Prop("sourceUri") { (view: StoryFilterPreview, value: String) in view.setSource(value) }
      Prop("filterJSON") { (view: StoryFilterPreview, value: String) in view.setFilter(value) }
      Prop("paused") { (view: StoryFilterPreview, value: Bool) in view.setPaused(value) }
      Prop("muted") { (view: StoryFilterPreview, value: Bool) in view.setMuted(value) }
      Prop("seekTime") { (view: StoryFilterPreview, value: Double) in view.seek(value) }
      Prop("restartToken") { (view: StoryFilterPreview, value: Int) in view.restart(value) }
      Prop("volume") { (view: StoryFilterPreview, value: Double) in view.setVolume(value) }
      Prop("camera") { (view: StoryFilterPreview, value: Bool) in view.setCamera(value) }
    }
    Events("progress")
    Constant("cameraEffectsVersion") { 1 }
    AsyncFunction("cameraCapabilitiesAsync") { () -> [String: Any] in
      let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString).appendingPathExtension("mp4")
      defer { try? FileManager.default.removeItem(at: url) }
      let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
      let supported = writer.canApply(outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: 1080, AVVideoHeightKey: 1920], forMediaType: .video)
      return ["version": 1, "boomerang": supported, "speeds": supported ? [0.5, 1.0, 2.0] : [1.0], "fps": 30]
    }
    AsyncFunction("photoCameraCapabilitiesAsync") { (tag: Int, promise: Promise) in
      guard let camera = self.appContext?.findView(withTag: tag, ofType: CameraView.self) else {
        promise.reject(StoryModuleException("STORY_CAMERA", "Kamera hazır değil.")); return
      }
      camera.sessionQueue.async {
        do { promise.resolve(try StoryCameraControls.capabilities(camera)) }
        catch { promise.reject(StoryModuleException("STORY_CAMERA", error.localizedDescription)) }
      }
    }.runOnQueue(.main)
    AsyncFunction("focusStoryCameraAsync") { (tag: Int, x: Double, y: Double, promise: Promise) in
      guard let camera = self.appContext?.findView(withTag: tag, ofType: CameraView.self),
            let layer = camera.layer as? AVCaptureVideoPreviewLayer,
            x.isFinite, y.isFinite, (0...1).contains(x), (0...1).contains(y) else {
        promise.reject(StoryModuleException("STORY_CAMERA", "Kamera hazır değil.")); return
      }
      let point = layer.captureDevicePointConverted(fromLayerPoint: CGPoint(x: CGFloat(x) * layer.bounds.width, y: CGFloat(y) * layer.bounds.height))
      camera.sessionQueue.async {
        do { try StoryCameraControls.focus(StoryCameraControls.device(camera), at: point); promise.resolve(nil) }
        catch { promise.reject(StoryModuleException("STORY_CAMERA", error.localizedDescription)) }
      }
    }.runOnQueue(.main)
    AsyncFunction("exposeStoryCameraAsync") { (tag: Int, bias: Double, promise: Promise) in
      guard let camera = self.appContext?.findView(withTag: tag, ofType: CameraView.self) else {
        promise.reject(StoryModuleException("STORY_CAMERA", "Kamera hazır değil.")); return
      }
      camera.sessionQueue.async {
        do { promise.resolve(try StoryCameraControls.expose(StoryCameraControls.device(camera), bias: bias)) }
        catch { promise.reject(StoryModuleException("STORY_CAMERA", error.localizedDescription)) }
      }
    }.runOnQueue(.main)
    AsyncFunction("applyStoryPhotoEffectAsync") { (uri: String, effect: String) in
      try StoryPhotoEffects.apply(uri, effect)
    }.runOnQueue(DispatchQueue(label: "story.photo-effects", qos: .userInitiated))
    Constant("personalStickerAvailable") { StoryPhotoEffects.cutoutAvailable }
    AsyncFunction("createPersonalStickerAsync") { (uri: String) in
      try StoryPhotoEffects.cutout(uri)
    }.runOnQueue(DispatchQueue(label: "story.personal-stickers", qos: .userInitiated))
    Constant("clipEditingVersion") { 1 }
    AsyncFunction("assembleClipsAsync") { (json: String) in try await StoryClipTimeline.render(json) }
    Constant("layerAnimationVersion") { 1 }
    Constant("captionsVersion") { 1 }
    AsyncFunction("captionLanguagesAsync") { StorySpeech.languages() }
    AsyncFunction("transcribeAsync") { (uri:String, locale:String, consented:Bool, automatic:Bool, promise:Promise) in
      self.speech.transcribe(uri:uri,locale:locale,consented:consented,auto:automatic){result in switch result{case .success(let value):promise.resolve(value);case .failure(let error):promise.reject(StoryModuleException("STORY_SPEECH",error.localizedDescription))}}
    }
    Function("cancelTranscription") { self.speech.cancel() }
    Constant("audioVersion") { 1 }
    AsyncFunction("filterVideoThumbnailAsync") { (uri: String) in try await StoryFilterParameters.videoThumbnail(uri) }
    Constant("filtersVersion") { 1 }
    AsyncFunction("filterPhotoAsync") { (uri: String, json: String) in try StoryFilterParameters.photo(uri: uri, json: json) }.runOnQueue(DispatchQueue(label: "story.filters", qos: .userInitiated))
    AsyncFunction("exportAsync") { (json: String, promise: Promise) in
      do {
        let plan = try JSONDecoder().decode(StoryExportPlan.self, from: Data(json.utf8))
        let token = ExportCancellation()
        self.lock.lock()
        guard self.jobs.isEmpty else { self.lock.unlock(); throw StoryExportError("Başka bir export devam ediyor.") }
        self.jobs[plan.jobId] = token; self.lock.unlock()
        Task.detached(priority: .userInitiated) {
          do {
            let engine = StoryEncoder(plan: plan, token: token) { fraction in self.sendEvent("progress", ["jobId": plan.jobId, "fraction": fraction]) }
            let result = try await engine.run()
            self.finish(plan.jobId); promise.resolve(result)
          } catch { self.finish(plan.jobId); promise.reject(StoryModuleException("STORY_EXPORT", error.localizedDescription)) }
        }
      } catch { promise.reject(StoryModuleException("STORY_EXPORT", error.localizedDescription)) }
    }
    Function("cancel") { (id: String) in self.lock.lock(); let token = self.jobs[id]; self.lock.unlock(); token?.cancel() }
    AsyncFunction("inspectAudioAsync") { (uri: String) in try await StoryAudio.inspect(StoryEncoder.localURL(uri)) }
    AsyncFunction("inspectAsync") { (uri: String) in try await StoryEncoder.inspect(StoryEncoder.localURL(uri)) }
    AsyncFunction("saveToLibraryAsync") { (uri: String, promise: Promise) in
      do {
        let url = try StoryEncoder.localURL(uri)
        guard url.path.hasPrefix(StoryEncoder.outputDirectory.path + "/") else { throw StoryExportError("Yalnızca üretilen Story dosyaları kaydedilebilir.") }
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
          guard status == .authorized || status == .limited else { promise.reject(StoryModuleException("PHOTO_PERMISSION", "Galeriye kaydetme izni verilmedi. Ayarlar’dan Fotoğraflar erişimini açabilirsin.")); return }
          var identifier: String?
          PHPhotoLibrary.shared().performChanges({
            let request = PHAssetCreationRequest.forAsset()
            let options = PHAssetResourceCreationOptions(); options.shouldMoveFile = false
            request.addResource(with: url.pathExtension.lowercased() == "mp4" ? .video : .photo, fileURL: url, options: options)
            identifier = request.placeholderForCreatedAsset?.localIdentifier
          }) { success, error in
            if success, let identifier { promise.resolve(identifier) }
            else { promise.reject(StoryModuleException("PHOTO_SAVE", error?.localizedDescription ?? "Galeriye kaydedilemedi. Üretilen dosya korunuyor.")) }
          }
        }
      } catch { promise.reject(StoryModuleException("PHOTO_SAVE", error.localizedDescription)) }
    }
    OnDestroy { self.speech.cancel(); self.lock.lock(); let tokens = Array(self.jobs.values); self.lock.unlock(); tokens.forEach { $0.cancel() } }
  }
  private func finish(_ id: String) { lock.lock(); jobs.removeValue(forKey: id); lock.unlock() }
}

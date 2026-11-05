import AVFoundation

enum StoryClipTimeline {
  struct Clip: Decodable {
    let uri: String
    let startMs: Double
    let endMs: Double
    let speed: Double
    let volume: Double
  }

  static func render(_ json: String) async throws -> [String: Any] {
    let clips = try JSONDecoder().decode([Clip].self, from: Data(json.utf8))
    guard (1...6).contains(clips.count) else { throw StoryExportError("En fazla 6 klip seç.") }
    let composition = AVMutableComposition()
    guard let video = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else {
      throw StoryExportError("Video izi oluşturulamadı.")
    }
    let canvas = CGSize(width: 1080, height: 1920)
    var cursor = CMTime.zero
    var instructions: [AVMutableVideoCompositionInstruction] = []
    var volumes: [AVAudioMixInputParameters] = []
    for clip in clips {
      guard [0.5, 1, 2].contains(clip.speed), (0...1).contains(clip.volume),
            clip.startMs >= 0, clip.endMs > clip.startMs else { throw StoryExportError("Klip ayarları geçersiz.") }
      let asset = AVURLAsset(url: try StoryEncoder.localURL(clip.uri))
      guard let source = try await asset.loadTracks(withMediaType: .video).first else { throw StoryExportError("Klip video izi içermiyor.") }
      let available = try await source.load(.timeRange)
      let start = available.start + CMTime(seconds: clip.startMs / 1000, preferredTimescale: 60000)
      let end = available.start + CMTime(seconds: clip.endMs / 1000, preferredTimescale: 60000)
      guard end.seconds <= available.end.seconds + 0.1 else { throw StoryExportError("Kırpma noktası klip süresini aşıyor.") }
      let range = CMTimeRange(start: start, end: CMTimeMinimum(end, available.end))
      let duration = CMTimeMultiplyByFloat64(range.duration, multiplier: 1 / clip.speed)
      guard duration.seconds >= 0.1, (cursor + duration).seconds <= 60.05 else { throw StoryExportError("Klipler 0,1–60 saniye aralığında olmalı.") }
      try video.insertTimeRange(range, of: source, at: cursor)
      video.scaleTimeRange(CMTimeRange(start: cursor, duration: range.duration), toDuration: duration)

      let transform = try await source.load(.preferredTransform)
      let bounds = CGRect(origin: .zero, size: try await source.load(.naturalSize)).applying(transform)
      guard bounds.width > 0, bounds.height > 0 else { throw StoryExportError("Klip boyutları geçersiz.") }
      let scale = max(canvas.width / bounds.width, canvas.height / bounds.height)
      let placement = transform
        .concatenating(CGAffineTransform(translationX: -bounds.minX, y: -bounds.minY))
        .concatenating(CGAffineTransform(scaleX: scale, y: scale))
        .concatenating(CGAffineTransform(translationX: (canvas.width - bounds.width * scale) / 2, y: (canvas.height - bounds.height * scale) / 2))
      let layer = AVMutableVideoCompositionLayerInstruction(assetTrack: video)
      layer.setTransform(placement, at: cursor)
      let instruction = AVMutableVideoCompositionInstruction()
      instruction.timeRange = CMTimeRange(start: cursor, duration: duration)
      instruction.layerInstructions = [layer]
      instructions.append(instruction)

      if clip.volume > 0, let sourceAudio = try await asset.loadTracks(withMediaType: .audio).first {
        let audioRange = CMTimeRangeGetIntersection(range, otherRange: try await sourceAudio.load(.timeRange))
        if audioRange.duration > .zero {
          guard let audio = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) else {
            throw StoryExportError("Klip ses izi oluşturulamadı.")
          }
          let offset = CMTimeMultiplyByFloat64(audioRange.start - range.start, multiplier: 1 / clip.speed)
          let audioStart = cursor + offset
          try audio.insertTimeRange(audioRange, of: sourceAudio, at: audioStart)
          audio.scaleTimeRange(CMTimeRange(start: audioStart, duration: audioRange.duration), toDuration: CMTimeMultiplyByFloat64(audioRange.duration, multiplier: 1 / clip.speed))
          let volume = AVMutableAudioMixInputParameters(track: audio)
          volume.setVolume(Float(clip.volume), at: audioStart)
          volume.audioTimePitchAlgorithm = .spectral
          volumes.append(volume)
        }
      }
      cursor = cursor + duration
    }

    let timeline = AVMutableVideoComposition()
    timeline.renderSize = canvas
    timeline.frameDuration = CMTime(value: 1, timescale: 30)
    timeline.instructions = instructions
    let mix = AVMutableAudioMix()
    mix.inputParameters = volumes
    guard let session = AVAssetExportSession(asset: composition, presetName: AVAssetExportPreset1920x1080) else {
      throw StoryExportError("Klipler birleştirilemedi.")
    }
    let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString).appendingPathExtension("mp4")
    session.outputURL = url
    session.outputFileType = .mp4
    session.videoComposition = timeline
    session.audioMix = mix
    await withCheckedContinuation { continuation in session.exportAsynchronously { continuation.resume() } }
    do {
      guard session.status == .completed else { throw session.error ?? StoryExportError("Klipler birleştirilemedi.") }
      return try await StoryEncoder.inspect(url)
    } catch {
      try? FileManager.default.removeItem(at: url)
      throw error
    }
  }
}

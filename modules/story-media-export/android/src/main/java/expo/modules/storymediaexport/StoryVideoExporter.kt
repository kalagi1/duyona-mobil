package expo.modules.storymediaexport

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.ChannelMixingAudioProcessor
import androidx.media3.common.audio.ChannelMixingMatrix
import androidx.media3.common.audio.SonicAudioProcessor
import androidx.media3.common.util.Clock
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSourceBitmapLoader
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.FrameDropEffect
import androidx.media3.effect.MatrixTransformation
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.TextureOverlay
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.extractor.DefaultExtractorsFactory
import androidx.media3.transformer.AudioEncoderSettings
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultAssetLoaderFactory
import androidx.media3.transformer.DefaultDecoderFactory
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.util.UUID
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

private const val FRAME_RATE = 30
private const val SAMPLE_RATE = 44_100
private const val AUDIO_BITRATE = 128_000
private const val MAX_VIDEO_BITRATE = 8_000_000.0
private const val MIN_VIDEO_BITRATE = 1_200_000.0
private val BACKDROP = Color.rgb(18, 18, 18)

private fun Double.toDegrees() = Math.toDegrees(this).toFloat()

private class SourceVideo(
  val file: File,
  val width: Int,
  val height: Int,
  val durationMs: Double,
  val hasAudio: Boolean,
  val frameRate: Int
)

/** Videoyu editordeki yere koyar: mediaRect (modules/stories/editor/geometry.ts) ile ayni hesap. */
@OptIn(UnstableApi::class)
private class StoryPlacement(private val transform: StoryTransform) : MatrixTransformation {
  private val matrix = Matrix()

  override fun configure(inputWidth: Int, inputHeight: Int): Size {
    val scale = coverScale(inputWidth, inputHeight, transform)
    // OpenGL kosesi (-1..1, y yukari) -> piksel -> dondur/tasi -> yine -1..1.
    matrix.reset()
    matrix.postScale((inputWidth * scale / 2).toFloat(), (inputHeight * scale / 2).toFloat())
    matrix.postRotate(-transform.rotation.toDegrees())
    matrix.postTranslate(((transform.x - .5) * CANVAS_WIDTH).toFloat(), ((.5 - transform.y) * CANVAS_HEIGHT).toFloat())
    matrix.postScale(2f / CANVAS_WIDTH, 2f / CANVAS_HEIGHT)
    return Size(CANVAS_WIDTH, CANVAS_HEIGHT)
  }

  override fun getMatrix(presentationTimeUs: Long): Matrix = matrix
}

private fun coverScale(width: Int, height: Int, transform: StoryTransform) =
  max(CANVAS_WIDTH.toDouble() / width, CANVAS_HEIGHT.toDouble() / height) * transform.scale

/**
 * Hikaye sahnesini 1080x1920 H.264/AAC MP4'e cevirir (ios/StoryEncoder.swift'in Android karsiligi).
 * Sunucu dik kodlanmis video ve ayni boyutta kapak bekler (StoryMediaValidation.php).
 */
@OptIn(UnstableApi::class)
internal class StoryVideoExporter(
  private val context: Context,
  private val plan: StoryExportPlan,
  private val job: StoryExportJob,
  private val onProgress: (Double) -> Unit
) {
  suspend fun run(): Map<String, Any?> {
    onProgress(0.0)
    val directory = File(context.filesDir, "duyona-stories-v1/exports")
    if (!directory.isDirectory && !directory.mkdirs()) throw StoryExportException("Cihaz depolaması kullanılamıyor.")
    // Dosya adlari publish/storage.ts localExportUri kuralina uymali (hex ve tire).
    val name = UUID.randomUUID().toString()
    val output = File(directory, "$name.mp4")
    val cover = File(directory, "$name.cover.jpg")
    try {
      val source = plan.sourceUri?.let { readSource(localFile(it)) }
      val durationMs = source?.durationMs ?: plan.durationMs
      val keepsOriginal = source?.hasAudio == true && plan.originalVolume > 0
      val music = plan.music?.takeIf { it.volume > 0 }
      val hasAudio = keepsOriginal || music != null
      val scene = source?.let { sceneOverlay(it) }
      val build = { composition(source, scene, keepsOriginal, music, durationMs) }

      var bitrate = plan.maxBytes * 8 * .87 / (durationMs / 1000) - (if (hasAudio) AUDIO_BITRATE else 0)
      bitrate = min(MAX_VIDEO_BITRATE, bitrate)
      requireQuality(bitrate)
      transform(build(), output, bitrate.toInt())
      if (output.length() > plan.maxBytes) {
        // Bazi telefon kodlayicilari istenen hizi asar; olculen fazlaliga gore bir kez daha denenir.
        bitrate = bitrate * plan.maxBytes / output.length() * .85
        requireQuality(bitrate)
        output.delete()
        transform(build(), output, bitrate.toInt())
      }
      if (output.length() > plan.maxBytes) throw StoryExportException("Çıktı 30 MB sınırını aşıyor. Daha kısa bir video seç.")

      job.check()
      val result = inspect(output, durationMs, hasAudio)
      writeCover(output, cover, result.getValue("durationMs") as Double)
      job.check()
      onProgress(1.0)
      return result + mapOf("uri" to Uri.fromFile(output).toString(), "coverUri" to Uri.fromFile(cover).toString())
    } catch (error: Throwable) {
      output.delete()
      cover.delete()
      throw when (error) {
        is IOException -> StoryExportException("Video dosyası okunamadı veya yazılamadı.", error)
        is OutOfMemoryError -> StoryExportException("Video için yeterli bellek yok.", error)
        else -> error
      }
    }
  }

  private fun requireQuality(bitrate: Double) {
    if (bitrate < MIN_VIDEO_BITRATE) {
      throw StoryExportException("Video, 30 MB sınırında kaliteli dışa aktarma için çok uzun. Daha kısa bir video seç.")
    }
  }

  private fun readSource(file: File): SourceVideo {
    val retriever = MediaMetadataRetriever()
    val extractor = MediaExtractor()
    try {
      retriever.setDataSource(file.path)
      extractor.setDataSource(file.path)
      fun number(key: Int) = retriever.extractMetadata(key)?.toDoubleOrNull() ?: 0.0
      val width = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH).toInt()
      val height = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT).toInt()
      val durationMs = number(MediaMetadataRetriever.METADATA_KEY_DURATION)
      if (width <= 0 || height <= 0 || durationMs <= 0) throw StoryExportException("Video izi bulunamadı.")
      val sideways = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION).toInt() % 180 != 0
      val frameRate = readTracks(extractor).firstOrNull { it.mime.startsWith("video/") }
        ?.let { runCatching { it.getInteger(MediaFormat.KEY_FRAME_RATE) }.getOrNull() } ?: FRAME_RATE
      return SourceVideo(
        file,
        if (sideways) height else width,
        if (sideways) width else height,
        durationMs,
        retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO) != null,
        frameRate
      )
    } catch (error: RuntimeException) {
      throw StoryExportException("Bu video açılamadı.", error)
    } finally {
      extractor.release()
      retriever.release()
    }
  }

  /** Yazi, sticker ve cizimlerin tek saydam resmi; video tuvali doldurmuyorsa bos yerler editordeki zemin rengiyle dolar. */
  private fun sceneOverlay(source: SourceVideo): Bitmap {
    val transform = plan.transform!!
    val scale = coverScale(source.width, source.height, transform)
    val halfWidth = source.width * scale / 2
    val halfHeight = source.height * scale / 2
    val centerX = transform.x * CANVAS_WIDTH
    val centerY = transform.y * CANVAS_HEIGHT
    val cosine = cos(transform.rotation)
    val sine = sin(transform.rotation)
    val covered = listOf(0 to 0, CANVAS_WIDTH to 0, 0 to CANVAS_HEIGHT, CANVAS_WIDTH to CANVAS_HEIGHT).all { (x, y) ->
      val dx = x - centerX
      val dy = y - centerY
      abs(cosine * dx + sine * dy) <= halfWidth + .01 && abs(cosine * dy - sine * dx) <= halfHeight + .01
    }

    val scene = Bitmap.createBitmap(CANVAS_WIDTH, CANVAS_HEIGHT, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(scene)
    if (!covered) {
      canvas.drawColor(BACKDROP)
      canvas.save()
      canvas.translate(centerX.toFloat(), centerY.toFloat())
      canvas.rotate(transform.rotation.toDegrees())
      val hole = Paint(Paint.ANTI_ALIAS_FLAG).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.CLEAR) }
      // Yarim piksel ice: kenarda video ile zemin arasinda siyah cizgi kalmasin.
      val right = (halfWidth - .5).toFloat()
      val bottom = (halfHeight - .5).toFloat()
      canvas.drawRect(-right, -bottom, right, bottom, hole)
      canvas.restore()
    }
    for (uri in plan.layerUris) {
      val layer = BitmapFactory.decodeFile(localFile(uri).path)
      if (layer == null || layer.width != CANVAS_WIDTH || layer.height != CANVAS_HEIGHT) {
        throw StoryExportException("Sahne görüntüsü 1080×1920 olmalı.")
      }
      canvas.drawBitmap(layer, 0f, 0f, null)
      layer.recycle()
    }
    return scene
  }

  private fun composition(
    source: SourceVideo?,
    scene: Bitmap?,
    keepsOriginal: Boolean,
    music: StoryMusic?,
    durationMs: Double
  ): Composition {
    val picture = if (source != null && scene != null) {
      val effects = mutableListOf<Effect>()
      if (source.frameRate > FRAME_RATE + 1) effects += FrameDropEffect.createDefaultFrameDropEffect(FRAME_RATE.toFloat())
      effects += StoryPlacement(plan.transform!!)
      effects += OverlayEffect(listOf<TextureOverlay>(BitmapOverlay.createStaticBitmapOverlay(scene)))
      val item = EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(source.file)))
        .setRemoveAudio(!keepsOriginal)
        .setEffects(Effects(if (keepsOriginal) audioProcessors(plan.originalVolume) else emptyList(), effects))
        .build()
      if (keepsOriginal) {
        EditedMediaItemSequence.withAudioAndVideoFrom(listOf(item))
      } else {
        EditedMediaItemSequence.withVideoFrom(listOf(item))
      }
    } else {
      EditedMediaItemSequence.withVideoFrom(listOf(stillItem(localFile(plan.layerUris.single()), durationMs)))
    }
    val sequences = mutableListOf(picture)
    if (music != null) sequences += EditedMediaItemSequence.withAudioFrom(listOf(musicItem(music, durationMs)))
    val builder = Composition.Builder(sequences)
    // HDR cekimler normal renge cevrilir; sunucu yalniz H.264 kabul eder.
    if (Build.VERSION.SDK_INT >= 29) builder.setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
    return builder.build()
  }

  private fun stillItem(file: File, durationMs: Double): EditedMediaItem {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.path, bounds)
    if (bounds.outWidth != CANVAS_WIDTH || bounds.outHeight != CANVAS_HEIGHT) {
      throw StoryExportException("Sahne görüntüsü 1080×1920 olmalı.")
    }
    val image = MediaItem.Builder()
      .setUri(Uri.fromFile(file))
      .setMimeType(bounds.outMimeType)
      .setImageDurationMs(durationMs.toLong())
      .build()
    return EditedMediaItem.Builder(image).setFrameRate(FRAME_RATE).build()
  }

  /** Muzik hikayenin basinda baslar, secilen bolumun ya da videonun sonunda biter (audio/model.ts musicTime). */
  private fun musicItem(music: StoryMusic, durationMs: Double): EditedMediaItem {
    val clip = MediaItem.ClippingConfiguration.Builder()
      .setStartPositionMs(music.startMs.toLong())
      .setEndPositionMs((music.startMs + min(music.endMs - music.startMs, durationMs)).toLong())
      .build()
    val item = MediaItem.Builder().setUri(Uri.fromFile(localFile(music.uri))).setClippingConfiguration(clip).build()
    return EditedMediaItem.Builder(item)
      .setRemoveVideo(true)
      .setEffects(Effects(audioProcessors(music.volume), emptyList()))
      .build()
  }

  /** Iki ses ancak ayni bicimdeyse karisir: hepsi stereo 44,1 kHz yapilir, ses duzeyi burada uygulanir. */
  private fun audioProcessors(volume: Double): List<AudioProcessor> {
    val mixer = ChannelMixingAudioProcessor()
    for (channels in 1..6) {
      val matrix = if (channels <= 2) {
        ChannelMixingMatrix.createForConstantGain(channels, 2)
      } else {
        ChannelMixingMatrix.createForConstantPower(channels, 2)
      }
      mixer.putChannelMixingMatrix(matrix.scaleBy(volume.toFloat()))
    }
    return listOf(mixer, SonicAudioProcessor().apply { setOutputSampleRateHz(SAMPLE_RATE) })
  }

  private suspend fun transform(composition: Composition, output: File, bitrate: Int): ExportResult =
    withContext(Dispatchers.Main) {
      // Transformer tek bir Looper'dan yonetilmeli; burada hep ana is parcacigi. Kodlama kendi parcaciginda surer.
      val transformer = createTransformer(bitrate)
      val holder = ProgressHolder()
      val ticker = launch {
        while (isActive) {
          delay(250)
          if (transformer.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE) onProgress(holder.progress * .0095)
        }
      }
      try {
        suspendCancellableCoroutine<ExportResult> { continuation ->
          transformer.addListener(object : Transformer.Listener {
            override fun onCompleted(composition: Composition, exportResult: ExportResult) {
              if (continuation.isActive) continuation.resume(exportResult)
            }

            override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
              if (continuation.isActive) continuation.resumeWithException(readable(exportException))
            }
          })
          job.stop = { continuation.cancel(StoryExportJob.cancelledException()) }
          job.check()
          transformer.start(composition, output.path)
        }
      } finally {
        job.stop = null
        ticker.cancel()
        // Is bittiyse etkisizdir; iptalde kodlayiciyi birakir. Ana is parcaciginda cagrilmalidir.
        transformer.cancel()
      }
    }

  private fun createTransformer(bitrate: Int): Transformer {
    val encoders = DefaultEncoderFactory.Builder(context)
      .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(bitrate).build())
      .setRequestedAudioEncoderSettings(AudioEncoderSettings.Builder().setBitrate(AUDIO_BITRATE).build())
      .build()
    // Dizinsiz AAC/MP3 dosyalarinda da secilen baslangica gidilebilsin.
    val extractors = DefaultExtractorsFactory().setConstantBitrateSeekingEnabled(true)
    val assets = DefaultAssetLoaderFactory(
      context,
      DefaultDecoderFactory.Builder(context).build(),
      Clock.DEFAULT,
      DefaultMediaSourceFactory(context, extractors),
      DataSourceBitmapLoader.Builder(context).build()
    )
    return Transformer.Builder(context)
      .setVideoMimeType(MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      .setPortraitEncodingEnabled(true)
      .setEncoderFactory(encoders)
      .setAssetLoaderFactory(assets)
      .build()
  }

  private fun readable(error: ExportException): StoryExportException {
    val reason = when (error.errorCode) {
      ExportException.ERROR_CODE_DECODER_INIT_FAILED,
      ExportException.ERROR_CODE_DECODING_FAILED,
      ExportException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED -> "Bu telefon seçilen videoyu veya sesi çözemedi."
      ExportException.ERROR_CODE_ENCODER_INIT_FAILED,
      ExportException.ERROR_CODE_ENCODING_FAILED,
      ExportException.ERROR_CODE_ENCODING_FORMAT_UNSUPPORTED -> "Bu telefonun video kodlayıcısı hikâyeyi hazırlayamadı."
      else -> "Video hazırlanamadı."
    }
    return StoryExportException("$reason (${error.errorCodeName})", error)
  }

  private val MediaFormat.mime: String
    get() = getString(MediaFormat.KEY_MIME).orEmpty()

  private fun readTracks(extractor: MediaExtractor) = (0 until extractor.trackCount).map { extractor.getTrackFormat(it) }

  /** Yazilan dosyayi yeniden okur; sunucunun reddedecegi bir cikti basarili sayilmaz. */
  private fun inspect(file: File, expectedMs: Double, expectedAudio: Boolean): Map<String, Any?> {
    val extractor = MediaExtractor()
    try {
      extractor.setDataSource(file.path)
      val tracks = readTracks(extractor)
      val video = tracks.singleOrNull { it.mime == MediaFormat.MIMETYPE_VIDEO_AVC }
      val audio = tracks.singleOrNull { it.mime == MediaFormat.MIMETYPE_AUDIO_AAC }
      if (video == null || tracks.size != listOfNotNull(video, audio).size) throw StoryExportException("Çıktı H.264/AAC MP4 değil.")
      val width = video.getInteger(MediaFormat.KEY_WIDTH)
      val height = video.getInteger(MediaFormat.KEY_HEIGHT)
      val rotation = if (video.containsKey(MediaFormat.KEY_ROTATION)) video.getInteger(MediaFormat.KEY_ROTATION) else 0
      if (width != CANVAS_WIDTH || height != CANVAS_HEIGHT || rotation != 0) {
        throw StoryExportException("Bu telefonun video kodlayıcısı 1080×1920 çıktıyı desteklemiyor (${width}×${height}, ${rotation}°).")
      }
      val durationMs = tracks.maxOf { it.getLong(MediaFormat.KEY_DURATION) } / 1000.0
      if (abs(durationMs - expectedMs) > 1000 || (audio != null) != expectedAudio) {
        throw StoryExportException("Çıktı süresi veya ses izi kaynakla eşleşmiyor.")
      }
      return mapOf(
        "mime" to "video/mp4",
        "width" to width,
        "height" to height,
        "bytes" to file.length().toInt(),
        "durationMs" to durationMs,
        "hasAudio" to expectedAudio,
        "codec" to "h264",
        "audioCodec" to if (expectedAudio) "aac" else "none"
      )
    } finally {
      extractor.release()
    }
  }

  private fun writeCover(video: File, cover: File, durationMs: Double) {
    val retriever = MediaMetadataRetriever()
    try {
      retriever.setDataSource(video.path)
      val timeUs = (min(plan.coverTimeMs, durationMs - 100).coerceAtLeast(0.0) * 1000).toLong()
      val frame = retriever.getFrameAtTime(timeUs, MediaMetadataRetriever.OPTION_CLOSEST)
        ?: retriever.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
        ?: throw StoryExportException("Video kapağı oluşturulamadı.")
      val sized = if (frame.width == CANVAS_WIDTH && frame.height == CANVAS_HEIGHT) {
        frame
      } else {
        Bitmap.createScaledBitmap(frame, CANVAS_WIDTH, CANVAS_HEIGHT, true)
      }
      cover.outputStream().use {
        if (!sized.compress(Bitmap.CompressFormat.JPEG, 92, it)) throw StoryExportException("Video kapağı kaydedilemedi.")
      }
    } finally {
      retriever.release()
    }
  }
}

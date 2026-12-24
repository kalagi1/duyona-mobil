package expo.modules.storymediaexport

import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.os.SystemClock
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs
import kotlin.math.max

/** Secilen ses dosyasinin suresini, basligini ve 80 parcali gercek dalga bicimini cikarir. */
internal object StoryAudio {
  private const val BINS = 80
  private const val MAX_BYTES = 52_428_800L
  private const val TIMEOUT_US = 10_000L
  private const val DECODE_LIMIT_MS = 90_000L
  private const val UNSUPPORTED = "Desteklenen, 1 saniye–10 dakika ve en fazla 50 MB bir ses dosyası seç."

  fun inspect(uri: String): Map<String, Any?> {
    val file = localFile(uri)
    if (file.length() !in 1L..MAX_BYTES) throw StoryExportException(UNSUPPORTED)
    val retriever = MediaMetadataRetriever()
    val extractor = MediaExtractor()
    try {
      retriever.setDataSource(file.path)
      extractor.setDataSource(file.path)
      if (extractor.drmInitData != null) throw StoryExportException("DRM korumalı sesler kullanılamaz.")
      val track = (0 until extractor.trackCount).firstOrNull {
        extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
      } ?: throw StoryExportException(UNSUPPORTED)
      val format = extractor.getTrackFormat(track)
      val durationMs = if (format.containsKey(MediaFormat.KEY_DURATION)) {
        format.getLong(MediaFormat.KEY_DURATION) / 1000.0
      } else {
        retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toDoubleOrNull() ?: 0.0
      }
      if (durationMs !in 1000.0..600_000.0) throw StoryExportException(UNSUPPORTED)
      extractor.selectTrack(track)
      return mapOf(
        "durationMs" to durationMs,
        "waveform" to decodePeaks(extractor, format, durationMs).map { it.toDouble() },
        "title" to (retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE) ?: "").take(120),
        "artist" to (retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST) ?: "").take(120)
      )
    } catch (error: IOException) {
      throw StoryExportException("Ses dosyası açılamadı.", error)
    } catch (error: IllegalStateException) {
      throw StoryExportException("Ses dosyası çözümlenemedi.", error)
    } catch (error: IllegalArgumentException) {
      throw StoryExportException("Ses dosyası çözümlenemedi.", error)
    } finally {
      extractor.release()
      retriever.release()
    }
  }

  private fun decodePeaks(extractor: MediaExtractor, format: MediaFormat, durationMs: Double): FloatArray {
    val peaks = FloatArray(BINS)
    val codec = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!)
    try {
      codec.configure(format, null, null, 0)
      codec.start()
      val info = MediaCodec.BufferInfo()
      val deadline = SystemClock.elapsedRealtime() + DECODE_LIMIT_MS
      var output = format
      var inputDone = false
      var outputDone = false
      var decoded = false
      while (!outputDone) {
        if (SystemClock.elapsedRealtime() > deadline) throw StoryExportException("Ses dosyası çözümlenemedi.")
        if (!inputDone) {
          val index = codec.dequeueInputBuffer(TIMEOUT_US)
          if (index >= 0) {
            val size = extractor.readSampleData(codec.getInputBuffer(index)!!, 0)
            if (size < 0) {
              codec.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              codec.queueInputBuffer(index, 0, size, extractor.sampleTime, 0)
              extractor.advance()
            }
          }
        }
        val index = codec.dequeueOutputBuffer(info, TIMEOUT_US)
        if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          output = codec.outputFormat
        } else if (index >= 0) {
          if (info.size > 0) {
            measure(codec.getOutputBuffer(index)!!, output, info.presentationTimeUs / 1000.0, durationMs, peaks)
            decoded = true
          }
          codec.releaseOutputBuffer(index, false)
          outputDone = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
        }
      }
      if (!decoded) throw StoryExportException("Ses dosyası çözümlenemedi.")
      return peaks
    } finally {
      codec.release()
    }
  }

  private fun measure(buffer: ByteBuffer, format: MediaFormat, startMs: Double, durationMs: Double, peaks: FloatArray) {
    val channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
    val msPerSample = 1000.0 / (format.getInteger(MediaFormat.KEY_SAMPLE_RATE).toDouble() * channels)
    val encoding = if (format.containsKey(MediaFormat.KEY_PCM_ENCODING)) {
      format.getInteger(MediaFormat.KEY_PCM_ENCODING)
    } else {
      AudioFormat.ENCODING_PCM_16BIT
    }
    fun add(index: Int, level: Float) {
      val bin = ((startMs + index * msPerSample) / durationMs * BINS).toInt().coerceIn(0, BINS - 1)
      peaks[bin] = max(peaks[bin], level.coerceAtMost(1f))
    }
    buffer.order(ByteOrder.nativeOrder())
    when (encoding) {
      AudioFormat.ENCODING_PCM_16BIT -> {
        val samples = buffer.asShortBuffer().let { source -> ShortArray(source.remaining()).also { source.get(it) } }
        for (index in samples.indices) add(index, abs(samples[index].toInt()) / 32768f)
      }
      AudioFormat.ENCODING_PCM_FLOAT -> {
        val samples = buffer.asFloatBuffer().let { source -> FloatArray(source.remaining()).also { source.get(it) } }
        for (index in samples.indices) if (samples[index].isFinite()) add(index, abs(samples[index]))
      }
      else -> throw StoryExportException("Ses biçimi desteklenmiyor.")
    }
  }
}

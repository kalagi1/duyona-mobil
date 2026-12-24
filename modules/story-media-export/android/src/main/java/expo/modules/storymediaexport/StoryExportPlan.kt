package expo.modules.storymediaexport

import org.json.JSONException
import org.json.JSONObject

internal const val CANVAS_WIDTH = 1080
internal const val CANVAS_HEIGHT = 1920

internal class StoryTransform(json: JSONObject) {
  val x = json.getDouble("x")
  val y = json.getDouble("y")
  val scale = json.getDouble("scale")
  val rotation = json.getDouble("rotation")

  init {
    if (scale <= 0) throw StoryExportException("Video konumu geçersiz.")
  }
}

internal class StoryMusic(json: JSONObject) {
  val uri: String = json.getJSONObject("track").getString("uri")
  val startMs = json.getDouble("startMs")
  val endMs = json.getDouble("endMs")
  val volume = json.getDouble("volume")

  init {
    val rights = json.getJSONObject("rights")
    val confirmed = rights.getInt("version") == 1 &&
      rights.getString("basis") in listOf("owner", "permission") &&
      rights.getLong("confirmedAt") > 0
    if (!confirmed || startMs < 0 || (endMs - startMs) !in 1000.0..60_000.0 || volume !in 0.0..1.0) {
      throw StoryExportException("Müzik bölümü veya kullanım hakkı onayı geçersiz.")
    }
  }
}

/**
 * modules/stories/export/exporter.ts'nin gonderdigi plan (alanlar ios/StoryExportPlan.swift ile ayni).
 * Android'in cizemedigi bir sey istenirse sessizce atlanmaz, hata verilir.
 */
internal class StoryExportPlan private constructor(json: JSONObject) {
  val jobId: String = json.getString("jobId")
  val sourceUri: String? = if (json.isNull("sourceUri")) null else json.getString("sourceUri")
  val transform: StoryTransform? = json.optJSONObject("transform")?.let { StoryTransform(it) }
  val music: StoryMusic? = json.optJSONObject("music")?.let { StoryMusic(it) }
  val originalVolume: Double = if (json.optBoolean("muted")) 0.0 else json.optDouble("originalVolume", 1.0)
  val durationMs: Double = json.getDouble("durationMs")
  val coverTimeMs: Double = json.optDouble("coverTimeMs", 0.0)
  val maxBytes: Long = json.getLong("maxBytes")
  val layerUris: List<String> = json.getJSONArray("layers").let { layers ->
    (0 until layers.length()).map { imageUri(layers.getJSONObject(it)) }
  }

  init {
    val filter = json.optJSONObject("filter")
    if (filter != null && NEUTRAL_FILTER.any { (key, value) -> filter.getDouble(key) != value }) {
      throw StoryExportException("Android’de filtreli video henüz dışa aktarılamıyor.")
    }
    val sceneComplete = if (sourceUri != null) transform != null else layerUris.size == 1
    if (!sceneComplete || json.getString("mime") != "video/mp4" || !json.isNull("cameraEffect") ||
      durationMs <= 0 || originalVolume !in 0.0..1.0 || coverTimeMs < 0 || maxBytes !in 1L..31_457_280L
    ) {
      throw StoryExportException("Export planı geçersiz.")
    }
  }

  companion object {
    private val NEUTRAL_FILTER =
      mapOf("brightness" to 0.0, "contrast" to 1.0, "saturation" to 1.0, "temperature" to 0.0, "sharpness" to 0.0)

    fun parse(json: String): StoryExportPlan = try {
      StoryExportPlan(JSONObject(json))
    } catch (error: JSONException) {
      throw StoryExportException("Export planı okunamadı.", error)
    }

    private fun imageUri(layer: JSONObject): String {
      if (layer.getString("kind") != "image" || listOf("startMs", "endMs", "animation").any { !layer.isNull(it) }) {
        throw StoryExportException("Android’de GIF, animasyon ve altyazı henüz dışa aktarılamıyor.")
      }
      return layer.getString("uri")
    }
  }
}

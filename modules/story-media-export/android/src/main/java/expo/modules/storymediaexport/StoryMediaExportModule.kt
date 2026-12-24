package expo.modules.storymediaexport

import android.net.Uri
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.util.concurrent.ConcurrentHashMap

internal class StoryExportException(message: String, cause: Throwable? = null) :
  CodedException("STORY_EXPORT", message, cause)

/** Suren bir disa aktarmanin iptal durumu; iptal her is parcacigindan istenebilir. */
internal class StoryExportJob {
  @Volatile private var cancelled = false
  @Volatile var stop: (() -> Unit)? = null

  fun cancel() {
    cancelled = true
    stop?.invoke()
  }

  fun check() {
    if (cancelled) throw cancelledException()
  }

  companion object {
    fun cancelledException() = StoryExportException("EXPORT_CANCELLED")
  }
}

internal fun localFile(value: String): File {
  val uri = Uri.parse(value)
  val file = uri.path?.let { File(it) }
  if (uri.scheme != "file" || file == null || !file.isFile) throw StoryExportException("Yerel medya dosyası bulunamadı.")
  return file
}

class StoryMediaExportModule : Module() {
  private val jobs = ConcurrentHashMap<String, StoryExportJob>()

  override fun definition() = ModuleDefinition {
    Name("StoryMediaExport")
    Events("progress")
    Constant("videoExportVersion") { 1 }
    Constant("audioVersion") { 1 }

    AsyncFunction("exportAsync") Coroutine { json: String ->
      val context = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
      val plan = StoryExportPlan.parse(json)
      val job = StoryExportJob()
      if (jobs.putIfAbsent(plan.jobId, job) != null) throw StoryExportException("Bu dışa aktarma zaten sürüyor.")
      try {
        withContext(Dispatchers.IO) {
          StoryVideoExporter(context, plan, job) { fraction ->
            sendEvent("progress", mapOf("jobId" to plan.jobId, "fraction" to fraction))
          }.run()
        }
      } finally {
        jobs.remove(plan.jobId)
      }
    }

    Function("cancel") { jobId: String ->
      jobs[jobId]?.cancel()
      Unit
    }

    AsyncFunction("inspectAudioAsync") Coroutine { uri: String ->
      withContext(Dispatchers.IO) { StoryAudio.inspect(uri) }
    }

    OnDestroy {
      jobs.values.forEach { it.cancel() }
    }
  }
}

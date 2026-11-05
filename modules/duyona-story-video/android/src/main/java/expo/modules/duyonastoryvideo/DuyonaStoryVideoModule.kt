package expo.modules.duyonastoryvideo

import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.transformer.*
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.Executors

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class DuyonaStoryVideoModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private val io = Executors.newSingleThreadExecutor()
  private var active: Job? = null
  private class Job(val id: String,val spec: Map<String,Any?>,val promise: Promise,val output: File,val cover: File) {
    var transformer: Transformer? = null
    @Volatile var cancelled = false
    var finished = false
    var tick: Runnable? = null
    var deadline: Runnable? = null
  }
  override fun definition() = ModuleDefinition {
    Name("DuyonaStoryVideo")
    Events("onProgress")
    // Read-only characteristics; capture remains owned by Expo Camera.
    AsyncFunction("getCaptureCapabilities") {
      val context = requireNotNull(appContext.reactContext)
      val manager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
      fun capabilities(facing: Int): Map<String, Boolean> {
        val camera = manager.cameraIdList.map { manager.getCameraCharacteristics(it) }
          .firstOrNull { it.get(CameraCharacteristics.LENS_FACING) == facing }
        return mapOf("available" to (camera != null),
          "flash" to (camera?.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true),
          "zoom" to ((camera?.get(CameraCharacteristics.SCALER_AVAILABLE_MAX_DIGITAL_ZOOM) ?: 1f) > 1f))
      }
      mapOf("front" to capabilities(CameraCharacteristics.LENS_FACING_FRONT), "back" to capabilities(CameraCharacteristics.LENS_FACING_BACK))
    }
    AsyncFunction("probe") { uri: String -> probe(uri) }
    AsyncFunction("exportVideo") { spec: Map<String,Any?>, promise: Promise -> start(spec,promise) }.runOnQueue(Queues.MAIN)
    AsyncFunction("cancel") { id: String -> active?.takeIf { it.id==id }?.let { fail(it,"CANCELLED","Video işlemi iptal edildi.") } }.runOnQueue(Queues.MAIN)
    OnActivityEntersBackground { main.post { active?.let { fail(it,"CANCELLED","Uygulama arka plana geçti.") } } }
    OnDestroy { main.post { active?.let { fail(it,"CANCELLED","Video ekranı kapandı.") }; io.shutdown() } }
  }
  private fun file(uri: String): File { require(Uri.parse(uri).scheme=="file") { "SOURCE: Yerel video gerekli." };return File(requireNotNull(Uri.parse(uri).path)) }
  private fun owned(uri: String): File {
    val context=requireNotNull(appContext.reactContext);val file=file(uri).canonicalFile;val root=File(context.cacheDir,"story-video-export").canonicalFile.path+File.separator
    require(file.path.startsWith(root)&&!file.exists()) { "OUTPUT: Çıktı yolu güvenli değil." };return file
  }
  private fun probe(uri: String): Map<String,Any> {
    val parsed=Uri.parse(uri);val context=requireNotNull(appContext.reactContext)
    require(parsed.scheme=="file"||parsed.scheme=="content") { "SOURCE: Yerel video gerekli." }
    val input=if(parsed.scheme=="file")file(uri) else null
    if(input!=null)require(input.isFile&&input.length()>0) { "CORRUPT_VIDEO: Video bulunamadı." }
    val bytes=if(input!=null)input.length() else context.contentResolver.openAssetFileDescriptor(parsed,"r")?.use { maxOf(0L,it.length) }?:0L
    val extractor=MediaExtractor();val retriever=MediaMetadataRetriever()
    try {
      extractor.setDataSource(context,parsed,null);retriever.setDataSource(context,parsed)
      var video: MediaFormat?=null;var audio: MediaFormat?=null
      for(i in 0 until extractor.trackCount) { val f=extractor.getTrackFormat(i);val mime=f.getString(MediaFormat.KEY_MIME)?:"";if(mime.startsWith("video/")&&video==null)video=f;if(mime.startsWith("audio/")&&audio==null)audio=f }
      val f=requireNotNull(video) { "CORRUPT_VIDEO: Video kanalı bulunamadı." }
      val rotation=retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull()?:0
      val w=f.getInteger(MediaFormat.KEY_WIDTH);val h=f.getInteger(MediaFormat.KEY_HEIGHT)
      val duration=if(f.containsKey(MediaFormat.KEY_DURATION))f.getLong(MediaFormat.KEY_DURATION)/1000.0 else retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toDoubleOrNull()?:0.0
      require(duration>0) { "CORRUPT_VIDEO: Video süresi geçersiz." }
      val fps=if(f.containsKey(MediaFormat.KEY_FRAME_RATE))try { f.getFloat(MediaFormat.KEY_FRAME_RATE).toDouble() } catch (_: ClassCastException) { f.getInteger(MediaFormat.KEY_FRAME_RATE).toDouble() } else retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_CAPTURE_FRAMERATE)?.toDoubleOrNull()?:30.0
      val transfer=if(f.containsKey(MediaFormat.KEY_COLOR_TRANSFER))f.getInteger(MediaFormat.KEY_COLOR_TRANSFER) else 0
      return mapOf("width" to if(rotation%180==0)w else h,"height" to if(rotation%180==0)h else w,"rotation" to rotation,"durationMs" to duration,"fps" to fps,"hasAudio" to (audio!=null),"codec" to (f.getString(MediaFormat.KEY_MIME)?:"unknown"),"audioCodec" to (audio?.getString(MediaFormat.KEY_MIME)?:""),"hdr" to (transfer==6||transfer==7),"fileSize" to bytes)
    } finally { extractor.release();retriever.release() }
  }
  private fun start(spec: Map<String,Any?>,promise: Promise) {
    if(active!=null) { promise.reject("BUSY","Video işlemi zaten sürüyor.",null);return }
    var job: Job?=null
    try {
      val context=requireNotNull(appContext.reactContext)
      val id=spec["jobId"] as String;require(id.matches(Regex("^[a-zA-Z0-9_-]+$")))
      val output=owned(spec["outputUri"] as String);val cover=owned(spec["coverUri"] as String)
      val source=Uri.parse(spec["sourceUri"] as String)
      require(source.scheme=="file"||source.scheme=="content") { "SOURCE: Yerel video gerekli." }
      require(output!=cover&&(source.scheme!="file"||file(source.toString()).canonicalFile!=output))
      val j=Job(id,spec,promise,output,cover);job=j;active=j
      fun number(k:String)=(spec[k] as Number).toLong()
      val start=number("startMs");val end=number("endMs");val width=number("width");val height=number("height")
      require(start>=0&&end>start&&width>0&&height>0&&width%2==0L&&height%2==0L&&width*height<=4194304) { "RANGE: Video aralığı veya boyutu geçersiz." }
      val item=MediaItem.Builder().setUri(spec["sourceUri"] as String).setClippingConfiguration(MediaItem.ClippingConfiguration.Builder().setStartPositionMs(start).setEndPositionMs(end).build()).build()
      val edit=EditedMediaItem.Builder(item).setRemoveAudio(spec["muted"]==true).setEffects(Effects(emptyList(),listOf(StorySceneEffect(spec)))).build()
      val encoder=DefaultEncoderFactory.Builder(context).setEnableFallback(false).setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(number("bitrate").toInt()).build()).build()
      val transformer=Transformer.Builder(context)
        .setPortraitEncodingEnabled(true)
        .experimentalSetTrimOptimizationEnabled(false)
        .experimentalSetMp4EditListTrimEnabled(false)
        .experimentalSetMaxFramesInEncoder(4)
        .setUsePlatformDiagnostics(false)
        .setVideoMimeType(MimeTypes.VIDEO_H264).setAudioMimeType(MimeTypes.AUDIO_AAC).setEncoderFactory(encoder).addListener(object: Transformer.Listener {
        override fun onCompleted(composition: Composition,exportResult: ExportResult) {
          j.transformer=null
          // Read a real frame from the finished, composited MP4, not the original source.
          io.execute {
            try {
              val metadata=probe(Uri.fromFile(output).toString())
              if(j.cancelled)return@execute
              val retriever=MediaMetadataRetriever()
              try {
                retriever.setDataSource(output.path)
                val t=(spec["coverTimeMs"] as Number).toDouble().coerceIn(0.0,maxOf(0.0,(metadata["durationMs"] as Number).toDouble()-1000.0/(spec["fps"] as Number).toDouble()))
                val bitmap=requireNotNull(retriever.getFrameAtTime((t*1000).toLong(),MediaMetadataRetriever.OPTION_CLOSEST)) { "COVER: Kapak karesi alınamadı." }
                try { synchronized(j) { if(!j.cancelled) { cover.outputStream().use { check(bitmap.compress(android.graphics.Bitmap.CompressFormat.JPEG,96,it)) } } } } finally { bitmap.recycle() }
                main.post { if(!j.cancelled) finish(j,metadata+mapOf("uri" to Uri.fromFile(output).toString(),"coverUri" to Uri.fromFile(cover).toString(),"coverTimeMs" to t,"mimeType" to "video/mp4")) }
              } finally { retriever.release() }
            } catch(e: Exception) { main.post { fail(j,"VIDEO_EXPORT_FAILED",e.message?:"Video doğrulanamadı.") } }
          }
        }
        override fun onError(composition: Composition,exportResult: ExportResult,exception: ExportException) { fail(j,"VIDEO_CODEC_ERROR","Video codec'i veya dosya desteklenmiyor: ${exception.message}") }
      }).build()
      j.transformer=transformer
      val tick=object: Runnable { override fun run() { if(j.finished)return;val holder=ProgressHolder();val state=j.transformer?.getProgress(holder);sendEvent("onProgress",mapOf("jobId" to id,"progress" to if(state==Transformer.PROGRESS_STATE_AVAILABLE)holder.progress/100.0 else null));main.postDelayed(this,200) } }
      j.tick=tick;j.deadline=Runnable { fail(j,"TIMEOUT","Video işlemi zaman aşımına uğradı.") };main.post(tick);main.postDelayed(j.deadline!!,number("timeoutMs"));transformer.start(edit,output.path)
    } catch(e: Exception) { if(job!=null)fail(job,"VIDEO_EXPORT_FAILED",e.message?:"Video oluşturulamadı.") else promise.reject("VIDEO_EXPORT_FAILED",e.message,null) }
  }
  private fun stop(job: Job) { job.finished=true;job.tick?.let { main.removeCallbacks(it) };job.deadline?.let { main.removeCallbacks(it) };if(active===job)active=null }
  private fun fail(job: Job,code: String,message: String) {
    if(job.finished)return
    synchronized(job) { job.cancelled=true };job.transformer?.cancel();stop(job);job.output.delete();job.cover.delete();job.promise.reject(code,message,null)
  }
  private fun finish(job: Job,metadata: Map<String,Any>) { if(job.finished)return;stop(job);sendEvent("onProgress",mapOf("jobId" to job.id,"progress" to 1.0));job.promise.resolve(metadata) }
}

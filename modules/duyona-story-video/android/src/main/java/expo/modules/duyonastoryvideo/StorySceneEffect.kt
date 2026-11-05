package expo.modules.duyonastoryvideo

import android.content.Context
import android.graphics.BitmapFactory
import android.opengl.GLES20
import android.opengl.GLUtils
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.Size
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.cos
import kotlin.math.sin

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
internal class StorySceneEffect(private val spec: Map<String, Any?>) : GlEffect {
  override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram {
    try {
      require(!useHdr) { "HDR_UNSUPPORTED: HDR video SDR'ye dönüştürülmeli." }
      return StoryShader(spec)
    } catch(error: Exception) { throw VideoFrameProcessingException(error) }
  }
}
@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
private class StoryShader(private val spec: Map<String, Any?>) : BaseGlShaderProgram(false, 1) {
  private val program: Int
  private val textures = IntArray(2)
  private val vertices = ByteBuffer.allocateDirect(8 * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply { put(floatArrayOf(-1f,-1f,1f,-1f,-1f,1f,1f,1f)); position(0) }
  private fun n(key: String, fallback: Float = 0f) = (spec[key] as? Number)?.toFloat() ?: fallback
  private val width = n("width",1080f).toInt()
  private val height = n("height",1920f).toInt()
  init {
    fun compile(type: Int, source: String): Int {
      val shader = GLES20.glCreateShader(type); GLES20.glShaderSource(shader,source); GLES20.glCompileShader(shader)
      val status = IntArray(1); GLES20.glGetShaderiv(shader,GLES20.GL_COMPILE_STATUS,status,0)
      if(status[0] == 0) { val message = GLES20.glGetShaderInfoLog(shader); GLES20.glDeleteShader(shader); kotlin.error(message) }; return shader
    }
    val vertex = compile(GLES20.GL_VERTEX_SHADER, "attribute vec2 aPosition; varying vec2 vUV; void main(){gl_Position=vec4(aPosition,0.,1.);vUV=(aPosition+1.)*.5;}")
    val fragment = compile(GLES20.GL_FRAGMENT_SHADER, FRAGMENT)
    program = GLES20.glCreateProgram(); GLES20.glAttachShader(program,vertex); GLES20.glAttachShader(program,fragment); GLES20.glLinkProgram(program); GLES20.glDeleteShader(vertex); GLES20.glDeleteShader(fragment)
    val status = IntArray(1); GLES20.glGetProgramiv(program,GLES20.GL_LINK_STATUS,status,0); check(status[0]!=0) { GLES20.glGetProgramInfoLog(program) }
    try {
      GLES20.glGenTextures(2,textures,0)
      listOf("underlayUri","overlayUri").forEachIndexed { i,key ->
        val path = spec[key] as? String
        val bitmap = if(path != null) BitmapFactory.decodeFile(android.net.Uri.parse(path).path) else android.graphics.Bitmap.createBitmap(1,1,android.graphics.Bitmap.Config.ARGB_8888)
        require(bitmap != null) { "OVERLAY: Katman görseli okunamadı." }
        try {
          require(path == null || bitmap.width==width && bitmap.height==height) { "OVERLAY: Katman boyutları yanlış." }
          GLES20.glBindTexture(GLES20.GL_TEXTURE_2D,textures[i]); GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D,GLES20.GL_TEXTURE_MIN_FILTER,GLES20.GL_LINEAR); GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D,GLES20.GL_TEXTURE_MAG_FILTER,GLES20.GL_LINEAR); GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D,GLES20.GL_TEXTURE_WRAP_S,GLES20.GL_CLAMP_TO_EDGE); GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D,GLES20.GL_TEXTURE_WRAP_T,GLES20.GL_CLAMP_TO_EDGE); GLUtils.texImage2D(GLES20.GL_TEXTURE_2D,0,bitmap,0)
        } finally { bitmap.recycle() }
      }
    } catch(e: Exception) { GLES20.glDeleteTextures(2,textures,0); GLES20.glDeleteProgram(program); throw e }
  }
  override fun configure(inputWidth: Int,inputHeight: Int): Size {
    try {
    GLES20.glUseProgram(program)
    fun floats(key: String,vararg v: Float) { val at = GLES20.glGetUniformLocation(program,key); when(v.size) { 1->GLES20.glUniform1f(at,v[0]);2->GLES20.glUniform2f(at,v[0],v[1]);4->GLES20.glUniform4f(at,v[0],v[1],v[2],v[3]) } }
    @Suppress("UNCHECKED_CAST") val geometry = spec["geometry"] as Map<String, Number>
    @Suppress("UNCHECKED_CAST") val transform = spec["transform"] as Map<String, Number>
    fun g(k:String) = geometry.getValue(k).toFloat()
    floats("uCanvas",width.toFloat(),height.toFloat()); floats("uGeometry",g("left"),g("top"),g("width"),g("height"))
    floats("uPan",transform.getValue("x").toFloat(),transform.getValue("y").toFloat());floats("uScale",transform.getValue("scale").toFloat())
    val r=transform.getValue("rotation").toFloat(); floats("uRotation",cos(r),sin(r))
    val bg=spec["backgroundRGBA"] as List<*>;floats("uBackground",(bg[0] as Number).toFloat(),(bg[1] as Number).toFloat(),(bg[2] as Number).toFloat(),1f)
    floats("uVisible",if(spec["visible"]==false)0f else 1f);floats("uBlur",if(spec["blur"]==true)1f else 0f);floats("uRadius",n("blurRadius",105f))
    val coverScale=maxOf(width.toFloat()/inputWidth,height.toFloat()/inputHeight)
    floats("uCoverSize",inputWidth*coverScale,inputHeight*coverScale)
    return Size(width,height)
    } catch(error: Exception) { throw VideoFrameProcessingException(error) }
  }
  override fun drawFrame(inputTexId: Int,presentationTimeUs: Long) {
    try {
    GLES20.glUseProgram(program)
    listOf(inputTexId,textures[0],textures[1]).forEachIndexed { i,id -> GLES20.glActiveTexture(GLES20.GL_TEXTURE0+i);GLES20.glBindTexture(GLES20.GL_TEXTURE_2D,id);GLES20.glUniform1i(GLES20.glGetUniformLocation(program,listOf("uVideo","uUnder","uOver")[i]),i) }
    val position=GLES20.glGetAttribLocation(program,"aPosition");GLES20.glEnableVertexAttribArray(position);GLES20.glVertexAttribPointer(position,2,GLES20.GL_FLOAT,false,0,vertices);GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP,0,4)
    check(GLES20.glGetError()==GLES20.GL_NO_ERROR) { "GL_RENDER: Video sahnesi çizilemedi." }
    } catch(error: Exception) { throw VideoFrameProcessingException(error,presentationTimeUs) }
  }
  override fun release() { try { GLES20.glDeleteTextures(2,textures,0);GLES20.glDeleteProgram(program) } finally { super.release() } }
  companion object {
    private const val FRAGMENT = """
precision highp float;
varying vec2 vUV;
uniform sampler2D uVideo,uUnder,uOver;
uniform vec2 uCanvas,uPan,uRotation,uCoverSize;
uniform vec4 uGeometry,uBackground;
uniform float uScale,uVisible,uBlur,uRadius;
vec3 srgbToLinear(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
vec4 linearOverlay(vec4 c){return vec4(srgbToLinear(clamp(c.rgb/max(c.a,.00001),0.,1.))*c.a,c.a);}
vec4 over(vec4 a,vec4 b){return a+b*(1.-a.a);}
vec4 videoAt(vec2 uv){return texture2D(uVideo,vec2(uv.x,1.-uv.y));}
void main(){
  vec2 uv=vec2(vUV.x,1.-vUV.y),p=uv*uCanvas;
  vec4 result=vec4(srgbToLinear(uBackground.rgb),1.);
  if(uBlur>.5){
    vec2 bg=(p+(uCoverSize-uCanvas)*.5)/uCoverSize;
    vec3 color=vec3(0.);float weights=0.;
    for(int x=-3;x<=3;x++){for(int y=-3;y<=3;y++){float weight=exp(-float(x*x+y*y)*.5);color+=videoAt(clamp(bg+vec2(float(x),float(y))*uRadius/uCoverSize,0.,1.)).rgb*weight;weights+=weight;}}
    result=vec4(color/weights,1.);
  }
  result=over(linearOverlay(texture2D(uUnder,uv)),result);
  vec2 d=p-uCanvas*.5-uPan;
  vec2 q=vec2(uRotation.x*d.x+uRotation.y*d.y,-uRotation.y*d.x+uRotation.x*d.y)/uScale+uCanvas*.5;
  vec2 source=(q-uGeometry.xy)/uGeometry.zw;
  if(uVisible>.5 && min(q.x,q.y)>=0. && q.x<=uCanvas.x && q.y<=uCanvas.y && min(source.x,source.y)>=0. && max(source.x,source.y)<=1.) result=videoAt(source);
  result=over(linearOverlay(texture2D(uOver,uv)),result);
  gl_FragColor=result;
}
"""
  }
}

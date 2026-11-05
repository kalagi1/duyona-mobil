import { sceneLayers, normalizeEditorDocument } from '../core/editorModel.js';

// A renderer-independent boundary for the next stage. Creating this package
// neither rewrites the source file nor starts uploading/transcoding a video.
export function prepareEditorComposition(input) {
  const document=normalizeEditorDocument(input);
  return JSON.parse(JSON.stringify({
    schema:'duyona.story.composition',revision:1,documentId:document.id,canvas:{...document.canvas},
    source:{uri:document.media.uri,type:document.media.type,width:document.media.width,height:document.media.height},
    media:{fit:document.media.fit,crop:{...document.media.crop},transform:{...document.media.transform},muted:document.media.muted,trimStartMs:document.media.trimStartMs,trimEndMs:document.media.trimEndMs},
    background:{color:document.background,blur:!!document.backgroundBlur},
    cover:{timeMs:document.media.coverTimeMs||0,uri:document.media.coverUri||null},
    layers:sceneLayers(document).map(layer=>({...layer})),
  }));
}

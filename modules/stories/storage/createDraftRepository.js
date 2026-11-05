// Dependencies are injected so persistence and failure recovery can be tested without a device.
export function createDraftRepository({ storage, files, root, key = '@duyona_story_documents_v2', validatePhotoExport, validateVideoExport }) {
  let queue = Promise.resolve();
  const serialized = operation => {
    const result = queue.then(operation);
    queue = result.catch(() => {});
    return result;
  };
  const read = async () => {
    const raw = await storage.getItem(key);
    if (!raw) return [];
    const items = JSON.parse(raw);
    if (!Array.isArray(items)) throw new Error('Taslak kaydı okunamadı; mevcut kayıt korunuyor.');
    return items;
  };
  const persistDocuments = async (documents, replaceSequence = false) => {
    const items = await read();
    const savedDocuments = [], createdExports = [];
    try {
    for (const document of documents) {
      if (!/^[a-zA-Z0-9_-]+$/.test(document.id)) throw new Error('Geçersiz taslak kimliği.');
      const folder = `${root}${document.id}/`;
      await files.makeDirectoryAsync(folder, { intermediates: true });
      const original = document.media?.uri;
      if (!original) throw new Error('Taslak medyası bulunamadı.');
      const suffix = original.split('?')[0].match(/\.([a-zA-Z0-9]{2,5})$/)?.[1] || (document.media.type === 'video' ? 'mp4' : 'jpg');
      const target = `${folder}media.${suffix}`;
      const info = await files.getInfoAsync(original);
      if (!info.exists) throw new Error('Taslak medyası artık cihazda bulunamıyor.');
      if (original !== target) await files.copyAsync({ from: original, to: target });
      const media = { ...document.media, originalUri: document.media.originalUri || original, uri: target };
      // Generated editor covers live in cache until a draft takes ownership.
      // Copy them alongside the source so a cache purge cannot erase the choice.
      if (media.coverUri) {
        const cover = await files.getInfoAsync(media.coverUri);
        if (!cover.exists) throw new Error('Kapak görseli artık cihazda bulunamıyor. Kapağı yeniden seçip taslağı kaydet.');
        const coverTarget = `${folder}cover.jpg`;
        if (media.coverUri !== coverTarget) await files.copyAsync({ from: media.coverUri, to: coverTarget });
        media.coverUri = coverTarget;
      }
      let photoExport = document.photoExport;
      if (photoExport) {
        if (photoExport.schema !== 'duyona.story.photo-export' || !/^[a-zA-Z0-9_-]+$/.test(photoExport.exportId || '') || !['jpg','png'].includes(photoExport.format) || typeof validatePhotoExport !== 'function') throw new Error('Fotoğraf çıktısı veya doğrulayıcısı geçersiz.');
        const exportTarget = `${folder}export-${photoExport.exportId}.${photoExport.format}`;
        if (photoExport.uri !== exportTarget) {
          const existing = await files.getInfoAsync(exportTarget);
          if (existing.exists) throw new Error('Çıktı dosyası zaten var; önceki dosya korundu.');
          createdExports.push(exportTarget);
          await files.copyAsync({ from: photoExport.uri, to: exportTarget });
        }
        const checked = await validatePhotoExport({ ...photoExport, uri: exportTarget });
        photoExport = { ...photoExport, ...checked, uri: exportTarget };
      }
      let videoExport = document.videoExport;
      if (videoExport) {
        if (videoExport.schema !== 'duyona.story.video-export' || !/^[a-zA-Z0-9_-]+$/.test(videoExport.exportId || '') || videoExport.format !== 'mp4' || typeof validateVideoExport !== 'function') throw new Error('Video çıktısı veya doğrulayıcısı geçersiz.');
        const videoTarget = `${folder}export-${videoExport.exportId}.mp4`, coverTarget = `${folder}export-${videoExport.exportId}-cover.jpg`;
        for (const [from,to] of [[videoExport.uri,videoTarget],[videoExport.coverUri,coverTarget]]) {
          if (!from) throw new Error('Video veya kapak dosyası eksik.');
          if (from !== to) {
            if ((await files.getInfoAsync(to)).exists) throw new Error('Çıktı zaten var; önceki video korundu.');
            createdExports.push(to); await files.copyAsync({from,to});
          }
        }
        const checked = await validateVideoExport({...videoExport,uri:videoTarget,coverUri:coverTarget});
        videoExport = {...videoExport,...checked,uri:videoTarget,coverUri:coverTarget};
      }
      savedDocuments.push({ ...document, media, ...(photoExport ? { photoExport } : {}), ...(videoExport ? {videoExport} : {}), updatedAt: new Date().toISOString() });
    }
    const ids = new Set(savedDocuments.map(d => d.id));
    const sequenceIds = new Set(replaceSequence ? savedDocuments.map(d => d.sequenceId).filter(Boolean) : []);
    await storage.setItem(key, JSON.stringify([...savedDocuments, ...items.filter(item => !ids.has(item.id) && !sequenceIds.has(item.sequenceId))]));
    for (const saved of savedDocuments) {
      const previous = items.find(item => item.id === saved.id);
      const folder = `${root}${saved.id}/`;
      const keep = new Set([saved.photoExport?.uri,saved.videoExport?.uri,saved.videoExport?.coverUri]);
      for (const uri of [previous?.photoExport?.uri,previous?.videoExport?.uri,previous?.videoExport?.coverUri]) {
        if (uri && !keep.has(uri) && uri.startsWith(folder) && /^export-[a-zA-Z0-9_-]+\.(jpg|png|mp4)$/.test(uri.slice(folder.length))) {
          try { await files.deleteAsync(uri,{idempotent:true}); }
          catch { const artifact = saved.videoExport || saved.photoExport; if(artifact) artifact.cleanupWarnings = [...(artifact.cleanupWarnings||[]),uri]; }
        }
      }
    }
    return savedDocuments;
    } catch (error) {
      const cleanupErrors = [];
      for (const uri of createdExports) { try { await files.deleteAsync(uri, { idempotent: true }); } catch { cleanupErrors.push(uri); } }
      if (cleanupErrors.length) error.cleanupErrors = cleanupErrors;
      throw error;
    }
  };
  return {
    list: () => serialized(read),
    save: document => serialized(async () => (await persistDocuments([document]))[0]),
    saveSequence: (documents, sequenceId) => serialized(() => persistDocuments(documents.map((document, index) => ({ ...document, sequenceId, sequenceIndex: index })), true)),
    removeSequence: sequenceId => serialized(async () => {
      const items = await read();
      const removed = items.filter(item => item.sequenceId === sequenceId);
      await storage.setItem(key, JSON.stringify(items.filter(item => item.sequenceId !== sequenceId)));
      for (const item of removed) if (/^[a-zA-Z0-9_-]+$/.test(item.id)) await files.deleteAsync(`${root}${item.id}/`, { idempotent: true });
    }),
    remove: id => serialized(async () => {
      const items = await read();
      await storage.setItem(key, JSON.stringify(items.filter(item => item.id !== id)));
      // Only delete a directory owned by this repository, never source gallery files.
      if (/^[a-zA-Z0-9_-]+$/.test(id)) await files.deleteAsync(`${root}${id}/`, { idempotent: true });
    }),
  };
}

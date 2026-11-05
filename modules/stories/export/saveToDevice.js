export async function saveStoryExports(results, loadLibrary = () => import('expo-media-library/legacy')) {
  const successful = results.filter(result => result.status === 'success' && result.artifact?.uri);
  if (!successful.length) throw new Error('Kaydedilecek hazır medya bulunamadı.');
  const library = await loadLibrary();
  const permission = await library.requestPermissionsAsync(true);
  if (!permission.granted) throw new Error('Cihaza kaydetmek için fotoğraf ekleme izni gerekli. Cihaz ayarlarından izin verebilirsin.');
  let saved = 0;
  for (const result of successful) {
    try { await library.saveToLibraryAsync(result.artifact.uri); saved += 1; }
    catch { throw new Error(`${saved} medya kaydedildi. Kalan medya kaydedilemedi; cihazındaki boş alanı kontrol et. Düzenlemelerin taslakta korundu.`); }
  }
  return saved;
}

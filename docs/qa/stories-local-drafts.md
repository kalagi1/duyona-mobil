# Story yerel taslak yönetimi — 5 Kasım 2026

Mevcut `CaptureSession` ve `Composition` kayıtları taslak olarak kullanılıyor. Yeni bir taslak veri modeli, backend senkronizasyonu veya migration eklenmedi. Çalışma bu isteğin taslak kapsamındadır; Phase 10.6 geliştirmesi yapılmadı.

## Eklenenler

- Kamera ve galeride Taslaklar girişi; üç sütunlu 9:16 önizleme gridi. Önizlemeler export'un mevcut Surface/ObjectContent/Drawing bileşenlerini kullanır. Videolar sessiz ilk kare önizlemesi üretir, player/thumbnail kaynakları unmount sırasında bırakılır.
- Taslağa dokunarak aynı session ID ile editöre dönüş; metin, gerçek mention ID ve aralıkları, sticker/GIF referansları, çizim, medya dönüşümleri, ses ve kolaj düzeni mevcut composition JSON'u içinde saklanır. Kaydetme mevcut composition'ın bütün alanlarını korur. Eşzamanlı eklenen filtre/müzik özelliklerinin cihaz kabulü bu çalışmanın sonucu değildir.
- Düzenlemeler otomatik kaydedilir. Yazarken henüz Bitti'ye basılmamış geçerli metin de kayda girer. Girişler 120 ms içinde birleştirilir; arka plana geçiş, çıkış ve unmount bekleyen son kaydı hemen başlatır. Yazma hatasında son başarılı kayıt ve kaynak medya korunur; hata/yeniden deneme gösterilir. İşletim sisteminin henüz yapılmamış bir dokunuşu veya tamamlanmamış dosya kopyasını zorla sonlandırması için mutlak veri kaybı garantisi verilmez.
- Editörden çıkış: Kaydet / Vazgeç / İptal. Kaydet kalıcı yazımı bekler; Vazgeç kaydı siler; İptal editörde kalır. Metin aracından iptal, o araç açılmadan önceki metni geri yükler.
- Uzun basarak ya da Seç ile çoklu seçim; onaylı tekli/çoklu silme. Eksik medyalı taslaklar listede hata işaretiyle tutulur ve silinebilir.
- Session manifestinde hesap kimliği, güncellenme zamanı ve taslak durumu tutulur. Listeleme, doğrudan editör açma, kaydetme ve silme hesapla sınırlandırılır. Eski, hesap sahipliği bilinmeyen oturumlar otomatik olarak herhangi bir hesaba atanmaz veya listelenmez. Kamera Layout çalışma dosyası da hesap dizinine ayrıldı.
- Medya Documents/duyona-stories-v1/captures altında kopyalanarak tutulur. Galeri/camera orijinali taşınmaz veya değiştirilmez. Kopyalamadan önce boş alan kontrol edilir; yetersiz alanda anlaşılır hata döner.
- Yazma, silme ve yayın sonrası tamamlama aynı session için sıraya konur. Devam eden kalıcı yayın işi tarafından kullanılan taslak silinemez. Başarı yalnız sunucunun onaylı yayın makbuzundan sonra ilgili sürümü taslaklardan kaldırır. Yayın sürerken daha yeni düzenleme yapılmışsa yeni taslak korunur. Tamamlama callback'i uygulama kapanmasıyla kaçırılırsa yerel yayın makbuzu sonraki listelemede temizliği tekrar uygular.
- Yayınlanmış taslağın kaynak dosyaları, başka bekleyen hedef kitlenin işi ve kalıcı yayın kayıtları için özel uygulama deposunda korunur; taslak gridinde görünmez. Sil komutu ise yalnız ilgili capture klasöründeki uygulama kopyalarını siler.

## Test sonuçları

- Taslak/depolama, editör yazıcısı ve yayın kuyruğu odak testleri: **33/33 geçti** (`artifacts/qa/stories-drafts/focused-tests.log`). Gerçek dosya kopyalama/okuma/silme, farklı hesaplar, eksik medya, ENOSPC, birden fazla taslak, eski sürüm yayınlanırken yeni düzenleme, makbuzla temizlik, devam eden yayın silme engeli ve otomatik kayıt birleştirme kontrol edildi.
- Uygulama testleri: **288/288 geçti** (`app-tests.log`).
- Bu çalışmanın değiştirdiği dosyalara yönelik ESLint: temiz (`lint-changed.log`).
- Son genel Story koşusu: **172 test, 164 başarılı, 8 başarısız**. Son koşu, diğer açık sohbetlerin aynı çalışma alanına eklediği WidgetForm/WidgetCard için test sınırlarının henüz güncellenmemesi nedeniyle başarısız oldu. Son genel lint de Viewer/WidgetTarget dosyalarında hata verdi. Son tip kontrolünde eşzamanlı filtre/video çalışmasının clock/volume tekrarları görüldü. Ayrıntılı çıktılar aynı QA klasöründe; bütün depo için temiz test/build onayı verilmiyor. Bu hataları giderme adına diğer fazın kodu yeniden yazılmadı.

## Fiziksel iPhone 13

Geliştirme inspector'ı ile yalnız sentetik QA medyası ve gerçek native uygulama depolaması kullanıldı. Backend'e Story yayınlama veya Fotoğraflar'a yazma yapılmadı.

Doğrulananlar:

1. Fotoğraf, iki fotoğraflı kolaj ve video için üç kalıcı taslak oluşturma.
2. Metin aracı açıkken, Bitti'ye basmadan yeni satır ve gerçek mention içeren metnin otomatik kaydolması.
3. Başka hesap kimliğiyle listede bu taslakların görünmemesi.
4. Uygulama sürecini `devicectl --terminate-existing` ile kapatıp yeniden başlatma; üç composition JSON'unun birebir aynı geri okunması.
5. Geri açılan editörde metin, mention, emoji ve çizimin görünmesi; orijinal sentetik görsel hash'inin değişmemesi.

Kanıtlar:

- `artifacts/qa/stories-drafts/device/grid-before-restart.png`: gerçek cihazdaki taslak gridi; fotoğraf, video karesi ve kolaj önizlemeleri.
- `artifacts/qa/stories-drafts/device/resumed-editor.png`: yeniden başlatma sonrası açılan editör.
- `restart-state.json` ve `iphone-restart-verification.log`: sürüm ve katman eşitliği kontrolleri.
- `camera-after-restart.png` kamera ekranını içerir; grid kanıtı olarak kullanılmaz.

Açık kalan kabul kontrolleri:

- Gerçek parmakla Kaydet / Vazgeç / İptal ve çoklu silme.
- Taslaktan gerçek canlı paylaşım ve ardından temizlik. Onaylı yayın sonrası temizliğin yerel otomatik testleri geçti; iPhone'da canlı yayın kabulü yapılmadı. Yeniden açılan mention'lı taslakta mevcut canlı sunucunun metin içi etiket desteği hâlâ paylaşımı engelliyordu.
- Sonraki UI callback testinde açık metin aracı nedeniyle çıkış onayı yakalanamadı; test seçicileri güncellendi, ancak son denemede cihazın geliştirme bağlantısı erişilebilir değildi. Bu deneme başarılı sayılmadı.
- GIF dosya/model koruma otomatik testlerde mevcut; gerçek GIF ve eşzamanlı eklenen filtre özellikleri bu cihaz oturumunda denenmedi.

Sonuç: taslak yönetimi kodu eklendi ve kalıcı geri yükleme cihazda doğrulandı. Genel depo doğrulaması ve yukarıdaki fiziksel kabul maddeleri açık; Phase 10.6'ya bu çalışma kapsamında geçilmedi.

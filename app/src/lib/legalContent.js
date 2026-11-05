import { Platform } from "react-native";

export const INTRO_TEXT =
  'İşbu Kullanım Şartları ("Sözleşme"), Duyona mobil uygulaması, web sitesi, bağlı hizmetleri, içerikleri ve tüm dijital servislerinin ("Platform") kullanımına ilişkin koşulları düzenler. Platformu kullanan her kullanıcı ("Kullanıcı"), bu Sözleşme\'yi okuduğunu, anladığını ve kabul ettiğini beyan eder.';

export const TERMS = [
  {
    no: 1,
    title: "Tanımlar",
    group: "genel",
    items: [
      "Platform: Duyona mobil uygulaması ve tüm dijital hizmetleri",
      "Kullanıcı: Platforma kayıt olan veya kullanan kişi",
      "İçerik: Metin, ses, görsel, video, story, mesaj vb. tüm paylaşımlar",
      "Masa yöneticisi: Topluluk odalarını yöneten ve onay sürecinden geçen kullanıcı",
      "Hizmet: Platform tarafından sunulan tüm özellikler",
    ],
  },
  {
    no: 2,
    title: "Hizmetin Kapsamı",
    group: "hizmet",
    items: [
      "Duyona; gönderi, sesli içerik, görsel ve story paylaşımı, moderasyonlu topluluk odaları ve profil yönetimi hizmetleri sunar.",
      "Platform, bu hizmetleri değiştirme, geliştirme, durdurma veya kaldırma hakkını saklı tutar.",
    ],
  },
  {
    no: 3,
    title: "Üyelik ve Hesap",
    group: "genel",
    items: [
      "Kullanıcı, doğru ve güncel bilgi vermek zorundadır.",
      "Kullanıcıdan yalnızca hizmetin çalışması için gerekli bilgiler talep edilir.",
      "Kullanıcı hesap bilgilerini korumakla yükümlüdür.",
      "Hesap üzerinden yapılan işlemler kullanıcıya aittir.",
      "Aynı kullanıcı birden fazla sahte hesap açamaz.",
    ],
  },
  {
    no: 4,
    title: "Yaş Sınırı",
    group: "genel",
    items: [
      "Platformu kullanmak için minimum yaş 18'dir.",
      "Kullanıcı, bu şartı sağladığını beyan eder.",
    ],
  },
  {
    no: 5,
    title: "Kullanıcı Yükümlülükleri",
    group: "guvenlik",
    items: [
      "Kullanıcı hukuka uygun davranmak zorundadır.",
      "Başkalarının haklarını ihlal edemez.",
      "Platformu kötüye kullanamaz.",
    ],
  },
  {
    no: 6,
    title: "Yasaklı Davranışlar",
    group: "guvenlik",
    items: [
      "Taciz, tehdit ve zorbalık",
      "Cinsel içerik ve uygunsuz davranışlar",
      "Nefret söylemi",
      "Dolandırıcılık",
      "Spam",
      "Sahte kimlik kullanımı",
      "İzinsiz kayıt alma (ses/görüntü)",
      "Başkasının verilerini paylaşma",
      "Duyona, sakıncalı içerik ve kötü niyetli kullanıcı davranışlarına karşı sıfır tolerans politikası uygular.",
    ],
  },
  {
    no: 7,
    title: "İçerik Paylaşımı",
    group: "hizmet",
    items: [
      "Kullanıcı içeriklerinden kendisi sorumludur.",
      "İçerikler hukuka uygun olmalıdır.",
      "Platform içerikleri kaldırma hakkına sahiptir.",
      "Kullanıcı; gönderi, yorum, hikaye ve oda içeriğini bildirme, engelleme ve akıştan gizleme araçlarını kullanabileceğini kabul eder.",
    ],
  },
  {
    no: 8,
    title: "Rumuzlu İletişim",
    group: "hizmet",
    items: [
      "Kullanıcı rumuzlu iletişim risklerini kabul eder.",
      "Platform kullanıcı deneyimini garanti etmez.",
      "Kullanıcı davranışlarından kullanıcı sorumludur.",
    ],
  },
  {
    no: 9,
    title: "Sesli ve Görüntülü Görüşme",
    group: "hizmet",
    items: [
      "Görüşmeler kullanıcı onayı ile gerçekleşir.",
      "Platform iletişim içeriğinden sorumlu değildir.",
      "Teknik sorunlar yaşanabilir.",
    ],
  },
  {
    no: 10,
    title: "Psikolog Hizmetleri",
    group: "hukuk",
    items: [
      "Platform yalnızca aracıdır.",
      "Sağlık hizmeti sağlayıcısı değildir.",
      "Uzmanların görüşlerinden platform sorumlu değildir.",
      "Önemli: Bu hizmet tıbbi acil durum hizmeti değildir.",
    ],
  },
  {
    no: 11,
    title: "Ödeme ve Randevu",
    group: "hukuk",
    items: [
      "Ödemeler üçüncü taraf sistemlerle yapılabilir.",
      "İptal/iade kuralları ayrıca belirlenir.",
    ],
  },
  {
    no: 12,
    title: "Fikri Mülkiyet",
    group: "hukuk",
    items: [
      "Kullanıcı içerik sahibi olmaya devam eder.",
      "Platform kullanım lisansı alır.",
    ],
  },
  {
    no: 13,
    title: "Hesap Askıya Alma / Kapatma",
    group: "guvenlik",
    items: [
      "Platform; kural ihlali, şikayet veya güvenlik riski durumlarında hesabı kapatabilir.",
      "Şikayet edilen içerikler en geç 24 saat içinde incelenir; ihlal tespit edilirse içerik kaldırılır ve ilgili kullanıcı askıya alınabilir veya platformdan çıkarılabilir.",
    ],
  },
  {
    no: 14,
    title: "Topluluk Güvenliği ve Bildirim Kanalları",
    group: "guvenlik",
    items: [
      "Uygunsuz içerik veya kullanıcı davranışı, uygulama içindeki bildir, engelle ve gizle mekanizmalarıyla anında bildirilebilir.",
      "Kullanıcılar ayrıca info@duyona.com ve 0544 155 89 13 üzerinden doğrudan destek ekibine ulaşabilir.",
      "Güvenlik ve moderasyon talepleri öncelikli olarak ele alınır.",
    ],
  },
  {
    no: 15,
    title: "Platformun Sorumluluk Sınırı",
    group: "hukuk",
    items: [
      "Duyona; kullanıcı davranışlarından, içeriklerden, görüşmelerden ve teknik hatalardan sorumlu değildir.",
    ],
  },
  {
    no: 16,
    title: "Teknik Sorunlar",
    group: "hukuk",
    items: [
      "Kesinti olabilir.",
      "Veri kaybı yaşanabilir.",
      "Performans değişebilir.",
    ],
  },
  {
    no: 17,
    title: "Üçüncü Taraf Servisler",
    group: "hukuk",
    items: [
      "SMS servisleri",
      "Video altyapıları",
      "Sunucu servisleri",
      "Bu servislerden kaynaklı sorunlardan platform sorumlu değildir.",
    ],
  },
  {
    no: 18,
    title: "KVKK ve Gizlilik",
    group: "guvenlik",
    items: [
      "Kullanıcı verileri gizlilik politikasına göre işlenir.",
      "Kullanıcı KVKK haklarını kullanabilir.",
    ],
  },
  {
    no: 19,
    title: "Sözleşme Değişiklikleri",
    group: "hukuk",
    items: [
      "Platform sözleşmeyi değiştirebilir.",
    ],
  },
  {
    no: 20,
    title: "Uygulanacak Hukuk",
    group: "hukuk",
    items: [
      "Bu sözleşme Türkiye Cumhuriyeti hukukuna tabidir.",
    ],
  },
  {
    no: 21,
    title: "Yürürlük",
    group: "hukuk",
    items: [
      "Platformu kullanan herkes bu sözleşmeyi kabul etmiş sayılır.",
    ],
  },
];

export const SECTIONS = [
  {
    title: "1. Veri Sorumlusu",
    items: ["6698 sayılı KVKK kapsamında veri sorumlusu: Duyona", "İletişim: info@duyona.com"],
  },
  {
    title: "2. Toplanan Veri Türleri",
    items: [
      "2.1 Kimlik ve Hesap Verileri: Ad, kullanıcı adı, profil fotoğrafı, biyografi bilgisi",
      "2.2 İletişim Verileri: Telefon numarası, SMS doğrulama kayıtları",
      "2.3 Kullanıcı İçerikleri: Yazılı gönderiler (düşünce, şiir, not), ses kayıtları, fotoğraf ve medya içerikleri, story içerikleri",
      "2.4 Sohbet ve İletişim Verileri: Sesli sohbet odası verileri, rumuzlu iletisim verileri, görüntülü görüşme meta verileri (bağlantı süresi, katılım)",
      "Not: Görüşme içerikleri güvenlik, kötüye kullanım tespiti ve yasal zorunluluklar kapsamında sınırlı şekilde işlenebilir.",
      "2.5 Psikolog Görüşme Verileri: Randevu bilgileri, görüşme süresi, görüşmeye katılım verisi. Platform, içeriklerin sahibi değildir; yalnızca altyapı sağlar.",
      "2.6 Teknik Veriler: IP adresi, cihaz modeli, işletim sistemi, uygulama kullanım verileri",
      "2.7 Reklam Ölçüm Verileri: Uygulamanın açılması, kayıt olma ve satın alma gibi genel olaylar ile (izin verirseniz) cihazınızın reklam kimliği. Sohbet, oda, ruh hali ve mesaj içerikleri reklam ölçümü için paylaşılmaz.",
    ],
  },
  {
    title: "3. Verilerin İşlenme Amaçları",
    items: [
      "Kullanıcı hesabı oluşturma ve doğrulama",
      "Rumuzlu ve açık sohbet hizmetlerini sağlama",
      "Psikolog randevu sistemi yönetimi",
      "Güvenlik ve kötüye kullanım önleme",
      "Kullanıcı deneyimini geliştirme",
      "Reklam kampanyalarının performansını ölçme (Meta SDK ile; iOS'ta takip izni vermeniz halinde cihaz reklam kimliği de kullanılır, izni istediğiniz zaman cihaz ayarlarından kapatabilirsiniz)",
      "Yasal yükümlülüklerin yerine getirilmesi",
    ],
  },
  {
    title: "4. Rumuz Sistemleri",
    items: [
      "Rumuzlu iletisim: Kimlik bilgileri karşı tarafa gösterilmez, görüntülü görüşme için çift taraflı onay gerekir",
      "Riskler: Kullanıcı davranışları tamamen kontrol edilemez. Platform moderasyon sağlar ancak garanti vermez.",
    ],
  },
  {
    title: "5. Veri Paylaşımı",
    items: [
      "Veriler aşağıdaki durumlarda paylaşılabilir:",
      "Hukuki zorunluluk (mahkeme, savcılık)",
      "Hizmet sağlayıcılar: SMS servisleri, sunucu altyapısı (AWS, GCP vb.), video altyapısı (WebRTC / LiveKit vb.)",
      "Reklam ölçüm ortağı: Meta Platforms (yalnızca uygulama açılışı, kayıt ve satın alma olayları)",
    ],
  },
  {
    title: "6. Uluslararası Veri Aktarımı",
    items: ["Veriler yurt dışı sunucularda işlenebilir. Kullanıcı bu durumu kabul eder."],
  },
  {
    title: "7. Veri Saklama Süreleri",
    items: [
      "Hesap verileri: Hesap aktif olduğu sürece",
      "Log kayıtları: 6-24 ay",
      "Yasal kayıtlar: mevzuata göre",
    ],
  },
  {
    title: "8. Güvenlik",
    items: ["TLS/SSL şifreleme", "Yetkilendirme sistemleri", "Veri minimizasyonu"],
  },
  {
    title: "9. Kullanıcı Hakları",
    items: [
      "KVKK madde 11 kapsamında veri öğrenme, düzeltme, silme ve işlemeyi kısıtlama haklarına sahipsiniz.",
      "Başvuru: info@duyona.com",
    ],
  },
  {
    title: "10. Değişiklikler",
    items: ["Bu politika güncellenebilir."],
  },
];

export function getLoginLegalContent(type) {
  if (type === "terms") {
    const hidden = Platform.OS === "ios"
      ? ["Rumuzlu İletişim", "Sesli ve Görüntülü Görüşme", "Psikolog Hizmetleri", "Ödeme ve Randevu"]
      : ["Psikolog Hizmetleri", "Ödeme ve Randevu"];
    return [INTRO_TEXT, ...TERMS.filter((item) => !hidden.includes(item.title)).map((item) => `${item.no}. ${item.title}\n${item.items.join("\n")}`)].join("\n\n");
  }
  const sections = SECTIONS.map((section) => ({
    ...section,
    items: Platform.OS === "ios" ? section.items.filter((item) =>
      !item.includes("Psikolog Görüşme Verileri") && !item.includes("Psikolog randevu sistemi") &&
      !item.includes("Sohbet ve İletişim Verileri") && !item.includes("görüntülü görüşme meta verileri")) : section.items,
  })).filter((section) => section.items.length > 0);
  return ["Bu Gizlilik Politikası, Duyona mobil uygulamasını kullanan kullanıcıların kişisel verilerinin nasıl toplandığını, işlendiğini ve korunduğunu açıklar.", ...sections.map((section) => `${section.title}\n${section.items.join("\n")}`)].join("\n\n");
}

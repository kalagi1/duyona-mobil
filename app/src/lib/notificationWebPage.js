const SITE_URL = /^https:\/\/(www\.)?duyona\.com(?:\/|$)/i;
const HOME_URL = /^https:\/\/(www\.)?duyona\.com\/?$/i;

// Bildirime dokununca duyona.com'da acilacak sayfa; web'e gitmeyen bildirimde null.
// Sunucu randevu bildirimlerinde yalniz ana sayfa adresini gonderir: onun yerine randevular
// (danisan ve psikolog icin ayni baglanti), karsi taraf seansa girdiyse seans sayfasi acilir.
export function notificationWebPage(data) {
  const url = String(data?.web_url || "").trim();
  const type = String(data?.type || "");
  if (type.startsWith("appointment") && (!SITE_URL.test(url) || HOME_URL.test(url))) {
    return `https://duyona.com/?git=${type === "appointment_participant_joined" ? "seans" : "randevularim"}`;
  }
  return SITE_URL.test(url) ? url : null;
}

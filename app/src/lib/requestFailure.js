// HTTP responses and transport failures must never imply device disconnection.
export function requestFailureMessage(error) {
  const status = Number(error?.response?.status);
  if (status >= 500) return "Sunucuda geçici bir sorun var. Biraz sonra tekrar dene.";
  if (status === 429) return "Çok fazla istek gönderildi. Biraz bekleyip tekrar dene.";
  if (status === 401 || status === 403) return "Bu işlem için oturumunu ve erişim izinlerini kontrol et.";
  if (status >= 400) return "İstek tamamlanamadı. Lütfen tekrar dene.";
  if (error?.code === "ECONNABORTED" || error?.code === "ETIMEDOUT") return "Sunucu zamanında yanıt vermedi. Tekrar dene.";
  if (error?.code === "ERR_NETWORK" || error?.request) return "Sunucuya bağlantı kurulamadı. Tekrar dene.";
  return "İçerik şu anda yüklenemedi. Tekrar dene.";
}

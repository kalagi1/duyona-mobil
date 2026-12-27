const TURKEY_OFFSET_MS = 3 * 60 * 60 * 1000;

// Rumuzla paylaşım yalnız cuma günleri açık. Telefonun saat dilimi değil Türkiye saati (UTC+3) esas; son kararı sunucu verir.
export const isAnonymousPostDay = (now = Date.now()) => new Date(now + TURKEY_OFFSET_MS).getUTCDay() === 5;

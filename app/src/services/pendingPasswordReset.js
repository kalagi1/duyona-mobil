import AsyncStorage from "@react-native-async-storage/async-storage";

// Koda bakmak icin e-postaya gecince Android uygulamayi kapatabiliyor. Yarim
// kalan sifre sifirlama adimi burada durur, donuste ayni ekrandan devam edilir.
// Kod ve sifre asla yazilmaz.
const KEY = "@duyona_pending_password_reset";

// Sunucudaki sureler: kod 10 dakika, dogrulanmis kod 15 dakika gecerli.
const TTL_MS = { code: 10 * 60 * 1000, password: 15 * 60 * 1000 };

export async function savePendingReset({ email, emailMasked = "", step = "code" }) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify({ email, emailMasked, step, savedAt: Date.now() }));
  } catch {
    // Kayit yapilamazsa akis bellekten devam eder.
  }
}

export async function clearPendingReset() {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // Suresi dolunca zaten yok sayilir.
  }
}

export async function readPendingReset() {
  let pending = null;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    pending = JSON.parse(raw);
  } catch {
    // Bozuk kayit asagida silinir.
  }
  const age = Date.now() - Number(pending?.savedAt);
  if (pending?.email && age >= 0 && age < TTL_MS[pending.step]) return pending;
  await clearPendingReset();
  return null;
}

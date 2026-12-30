import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { adtsToM4a } from "./adtsToM4a";

const prepared = new WeakMap();

const needsConversion = (url) => Platform.OS === "android" && /\.aac$/i.test(String(url || "").split(/[?#]/)[0]);

async function convert(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Ses alınamadı (${response.status})`);
  const output = adtsToM4a(new Uint8Array(await response.arrayBuffer()));
  if (!output) throw new Error("Ses biçimi okunamadı");
  const folder = new Directory(Paths.cache, "sarilabilir-ses");
  // Aynı anda tek gönderi çalar; eski kopyalar telefonda birikmesin.
  try { if (folder.exists) folder.delete(); } catch {}
  folder.create({ intermediates: true, idempotent: true });
  const file = new File(folder, `${Date.now()}.m4a`);
  file.create();
  file.write(output);
  return file.uri;
}

/**
 * Çalan gönderi sesini istenen saniyeye götürür. Android'in saramadığı eski .aac
 * kayıtlarda önce sarılabilir kopyaya geçer. Kopya hazırlanamazsa ses başa dönmesin
 * diye yerinde bırakılır.
 */
export async function seekPostAudioPlayer(player, url, seconds, isCurrent) {
  if (needsConversion(url)) {
    if (!prepared.has(player)) {
      const task = convert(url).then((uri) => { if (isCurrent()) player.replace({ uri }); });
      prepared.set(player, task);
      task.catch(() => prepared.delete(player));
    }
    try { await prepared.get(player); } catch { return false; }
  }
  if (!isCurrent()) return false;
  await player.seekTo(seconds);
  return true;
}

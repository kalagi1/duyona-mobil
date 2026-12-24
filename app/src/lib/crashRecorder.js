import { AppState, Platform } from "react-native";

// Gecici teshis araci (yalniz iPhone): uygulama kapanmadan hemen once hatayi ve
// paylasimin hangi adiminda olundugunu telefona yazar. Hicbir yere gondermez.
const supported = Platform.OS === "ios" && !__DEV__;
const CLEAR_DELAY_MS = 4000;
let installed = false;
let steps = [];
let clearTimer = null;
// Olumcul hatadan sonra kod kisa sure daha calisir; asil kaydin ustune yazilmasin.
let fatalRecorded = false;

function recordFile() {
  const { File, Paths } = require("expo-file-system");
  return new File(Paths.document, "duyona-son-hata.json");
}

function save(record) {
  try {
    recordFile().write(JSON.stringify(record));
  } catch {}
}

function details() {
  let updateId = "";
  try { updateId = String(require("expo-updates").updateId || "gomulu"); } catch {}
  return { time: new Date().toISOString(), ios: String(Platform.Version), updateId, steps };
}

export function recordFatal(error) {
  if (fatalRecorded) return;
  fatalRecorded = true;
  try {
    save({
      ...details(),
      kind: "js",
      name: String(error?.name || "Error"),
      message: String(error?.message || error).slice(0, 600),
      stack: String(error?.stack || "").slice(0, 2500),
      componentStack: String(error?.componentStack || "").slice(0, 900),
    });
  } catch {}
}

function clearSteps() {
  clearTimeout(clearTimer);
  clearTimer = null;
  if (!steps.length || fatalRecorded) return;
  steps = [];
  try { recordFile().delete(); } catch {}
}

export function trackStep(name) {
  if (!supported || fatalRecorded) return;
  clearTimeout(clearTimer);
  clearTimer = null;
  steps = [...steps.slice(-11), name];
  save({ ...details(), kind: "native" });
}

// Kapanma ekran degistikten az sonra da olabilir; iz hemen silinmez.
export function finishSteps() {
  if (!supported || !steps.length) return;
  clearTimeout(clearTimer);
  clearTimer = setTimeout(clearSteps, CLEAR_DELAY_MS);
}

export function takePreviousCrash() {
  if (!supported) return null;
  try {
    const file = recordFile();
    if (!file.exists) return null;
    const record = JSON.parse(file.textSync());
    file.delete();
    return record;
  } catch {
    return null;
  }
}

export function installCrashRecorder() {
  if (!supported || installed) return;
  installed = true;
  let wrapped = false;
  try {
    // Hem olay/zamanlayici hem ekran cizim hatalari buradan gecer.
    const manager = require("react-native/Libraries/Core/ExceptionsManager").default;
    const original = manager.handleException;
    if (typeof original === "function") {
      manager.handleException = (error, isFatal) => {
        if (isFatal) recordFatal(error);
        return original(error, isFatal);
      };
      wrapped = true;
    }
  } catch {}
  if (!wrapped && global.ErrorUtils?.setGlobalHandler) {
    const previous = global.ErrorUtils.getGlobalHandler();
    global.ErrorUtils.setGlobalHandler((error, isFatal) => {
      if (isFatal) recordFatal(error);
      previous?.(error, isFatal);
    });
  }
  // Kullanici uygulamayi kendisi kapatirsa bu bir cokme sayilmaz.
  AppState.addEventListener("change", state => { if (state === "background") clearSteps(); });
}

export function formatCrash(record) {
  return [
    `Zaman: ${record.time}`,
    `iOS: ${record.ios}`,
    `Güncelleme: ${record.updateId}`,
    `Tür: ${record.kind === "js" ? "JavaScript" : "iPhone tarafı"}`,
    record.steps?.length ? `Adımlar: ${record.steps.join(" > ")}` : "",
    record.message ? `${record.name}: ${record.message}` : "",
    record.stack || "",
    record.componentStack ? `Ekran:${record.componentStack}` : "",
  ].filter(Boolean).join("\n\n");
}

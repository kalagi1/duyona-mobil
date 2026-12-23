import { useLayoutEffect, useState } from "react";
import { Platform } from "react-native";

// iPhone, bir pencere kapanma animasyonundayken yenisini acmaz (istek sessizce
// kaybolur). Yeni pencere, oncekinin kapanmasi bitene kadar bekletilir.
export const MODAL_DISMISS_MS = 500;
let closingUntil = 0;

export function useModalGate(requested, animated = true) {
  const ios = Platform.OS === "ios";
  const [ready, setReady] = useState(false);
  const shown = Boolean(requested) && (!ios || ready);

  // Temizlik, ayni guncellemede acilan pencerenin asagidaki efektinden once calisir.
  useLayoutEffect(() => {
    if (!ios || !shown || !animated) return undefined;
    return () => { closingUntil = Date.now() + MODAL_DISMISS_MS; };
  }, [ios, shown, animated]);

  useLayoutEffect(() => {
    if (!ios) return undefined;
    if (!requested) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- pencere kapaninca sira sifirlanir
      setReady(false);
      return undefined;
    }
    let timer;
    const open = () => {
      const wait = closingUntil - Date.now();
      if (wait > 0) timer = setTimeout(open, wait);
      else setReady(true);
    };
    open();
    return () => clearTimeout(timer);
  }, [ios, requested]);

  return shown;
}

// Pencere kapatildiktan hemen sonra galeri gibi sistem ekranlari acilacaksa.
export const waitForModalDismiss = () => Platform.OS === "ios"
  ? new Promise(resolve => setTimeout(resolve, MODAL_DISMISS_MS))
  : Promise.resolve();

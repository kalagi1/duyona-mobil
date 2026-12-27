import * as SplashScreen from "expo-splash-screen";
import { useCallback, useEffect, useState, type ComponentType } from "react";
import OpeningAnimation from "./components/OpeningAnimation";

SplashScreen.setOptions({ duration: 150, fade: true });
SplashScreen.preventAutoHideAsync();

const hideNativeSplash = () => {
  SplashScreen.hideAsync().catch(() => {});
};

// Bu dosyayi hafif tut: buraya eklenen her import telefondaki sabit beyaz ekrani uzatir.
// Once acilis animasyonu baslar, uygulamanin geri kalani (AppRoot) bulutlarin arkasinda yuklenir.
export default function RootLayout() {
  const [app, setApp] = useState<{ Root: ComponentType<{ onReady: () => void }> } | null>(null);
  const [ready, setReady] = useState(false);

  const loadApp = useCallback(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    setApp((current) => current || { Root: require("./_navigation/AppRoot").default });
  }, []);
  const handleReady = useCallback(() => setReady(true), []);

  useEffect(() => {
    if (ready) hideNativeSplash();
  }, [ready]);

  return (
    <>
      {app ? <app.Root onReady={handleReady} /> : null}
      <OpeningAnimation ready={ready} onShown={hideNativeSplash} onStarted={loadApp} />
    </>
  );
}

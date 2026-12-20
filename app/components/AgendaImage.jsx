import { useState } from "react";
import { Image } from "react-native";

// Gundem gorseli kendi en-boy oranina gore gosterilir: kirpilmaz, yanlarda
// bosluk kalmaz. Oran, gorsel yuklenince onLoad olayindan okunur (Image.getSize
// uzak adreslerde guvenilir degildi). Okunana kadar 16:10 kullanilir; cok uc
// oranlar ekrani tasirmasin diye sinirlanir.
const MIN_RATIO = 0.6;
const MAX_RATIO = 2.4;

export default function AgendaImage({ uri, style }) {
  const [ratio, setRatio] = useState(16 / 10);
  return (
    <Image
      source={{ uri }}
      style={[style, { aspectRatio: ratio }]}
      resizeMode="contain"
      onLoad={(e) => {
        const src = e?.nativeEvent?.source;
        const w = Number(src?.width);
        const h = Number(src?.height);
        if (w > 0 && h > 0) setRatio(Math.min(MAX_RATIO, Math.max(MIN_RATIO, w / h)));
      }}
    />
  );
}

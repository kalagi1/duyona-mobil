// Kitap kapagi kamera ekranindan olusturma ekranina sonuc tasimak icin
// kucuk bir kopru. (expo-router ile geri donerken parametre gecirmek
// state'i sifirlayacagi icin bu yontem kullaniliyor.)

let listener = null;

export function setCapturedBookCover(asset) {
  if (typeof listener === "function") {
    try {
      listener(asset);
    } catch {
      // yoksay
    }
  }
}

export function onCapturedBookCover(cb) {
  listener = typeof cb === "function" ? cb : null;
  return () => {
    if (listener === cb) listener = null;
  };
}

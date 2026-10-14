// Bir renge alpha ekle: "#RRGGBB" + 0..1 -> "#RRGGBBAA"
// (Kitap notu kartinin ton/cizgi renkleri icin kullaniliyor.)
export const withAlpha = (hex, alpha) => {
  const clean = String(hex || "#3A2A24").replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, "0");
  return `#${full}${a}`;
};

export default withAlpha;

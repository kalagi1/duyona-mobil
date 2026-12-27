// Kesfet sayfasi kaydirmadan tek ekrana sigsin diye bosluklari, ikonlari ve basliklari eldeki yere gore secer.
// Kucuk yazilar kuculmez. En sikisik hali de sigmazsa (cok kisa ekran, buyutulmus yazi) sayfa kayar.
const SAFETY = 6; // Yuvarlama ve telefonlarin yazi payi icin.
const STEPS = 20;

function sizes(t, fontScale) {
  const between = (tight, roomy) => Math.round(tight + (roomy - tight) * t);
  const text = height => Math.ceil(height * fontScale);

  const search = { height: Math.max(between(46, 52), text(15) + 22), gap: between(12, 20) };
  const section = { height: Math.max(between(24, 28), text(23)), gap: between(8, 13), title: between(17, 19) };

  const popularPadding = between(12, 18), popularGap = between(4, 6);
  const popular = {
    padding: popularPadding, gap: popularGap,
    height: Math.max(between(84, 124), text(11) + text(23) + text(17) + popularGap * 2 + popularPadding * 2),
  };

  const card = { padding: between(12, 16), icon: between(36, 44), iconGap: between(8, 19), tagGap: between(4, 7), textGap: between(2, 4) };
  card.height = Math.max(between(127, 181),
    card.padding * 2 + card.icon + card.iconGap + text(11) + card.tagGap + text(25) + card.textGap + text(17));

  const titleLines = t >= 0.4 ? 2 : 1;
  const story = {
    padding: between(14, 20), tagGap: between(5, 9), titleLines, title: titleLines === 2 ? between(17, 22) : 17,
    titleLine: titleLines === 2 ? between(23, 29) : 23, textGap: between(5, 8), pillGap: between(9, 16), pillPadding: between(6, 9),
  };
  story.height = story.padding * 2 + text(11) + story.tagGap + text(story.titleLine) * titleLines
    + story.textGap + text(18) * 2 + story.pillGap + text(16) + story.pillPadding * 2;

  const gap = between(8, 12);
  const total = search.height + search.gap + section.height + section.gap + popular.height + gap + card.height + gap + story.height;
  return { search, section, popular, card, story, gap, total };
}

export function discoverLayout({ room, fontScale = 1 }) {
  for (let step = STEPS; step > 0; step--) {
    const layout = sizes(step / STEPS, fontScale);
    if (layout.total <= room - SAFETY) return { ...layout, fits: true };
  }
  const tight = sizes(0, fontScale);
  return { ...tight, fits: tight.total <= room };
}

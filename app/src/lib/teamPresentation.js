import { API_CONFIG } from "../config/api";
import { resolveMediaUrl } from "./mediaUrl";

export const STORY_TEAM = [
  { id: "umut-berk-dogru", name: "Umut Berk Doğru", role: "Kurucu", text: "Ürün vizyonu, topluluk tasarımı ve strateji" },
  { id: "jungle-software", name: "Jungle Software", role: "Yazılım", text: "Yazılım mimarisi, uygulama geliştirme ve altyapı" },
  { id: "sezer-dusgun", name: "Psk. Sezer Düşgün", role: "Masa Yöneticisi Eğitmeni", text: "Operasyon, eğitim süreçleri ve topluluk yönetimi" },
  { id: "sedanur-dogru", name: "Sedanur Doğru", role: "Sosyal Medya ve Çekim", text: "İçerik üretimi, sosyal medya yönetimi ve görsel çekim" },
  { id: "furkan-tosun", name: "Furkan Tosun", role: "Sosyal Medya ve Çekim", text: "Video prodüksiyon, kurgu ve dijital içerik stratejisi" },
];

const nameKey = value => String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");

export function teamPhotoUrl(raw) {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (/^(?:\/?(?:public\/)?storage\/|profiles\/)/.test(value)) return resolveMediaUrl(value);
  if (/^[a-z][a-z\d+.-]*:/i.test(value) || value.startsWith('//')) return null;
  const base = String(API_CONFIG.FRONT_URL || "").replace(/\/*$/, "/");
  if (!/^https?:\/\//i.test(base)) return null;
  // Public site assets live at the site root; storage photos use the media resolver.
  return value.startsWith('/') ? `${base.replace(/^(https?:\/\/[^/]+).*$/, '$1')}${value}` : `${base}${value}`;
}

export function mergeStoryTeam(published) {
  const people = Array.isArray(published) ? published : [];
  return STORY_TEAM.map(member => {
    const matches = people.filter(person => nameKey(person?.name) === nameKey(member.name));
    // Never assign another person's photo, or choose between ambiguous matches.
    const match = matches.length === 1 ? matches[0] : null;
    return {
      ...member,
      photo: teamPhotoUrl(match?.image || match?.photo_url || match?.profile_image || match?.avatar_url),
    };
  });
}

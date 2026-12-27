import { getPostOwnerId } from "./blockedUsers.js";

// Keşfet, takip edilmeyen hesapları gösterir. Takip edilenler geride kalmasın diye aralara
// seyrek olarak onların gönderileri konur. Kurallar bilerek sade tutuldu:
//  - ilk 3 gönderi hep Keşfet'in kendisidir, sonra en az 5 Keşfet gönderisinde bir tane girer
//  - yalnız son 7 günün gönderileri; en yenisi önce, aynı kişiden arka arkaya iki tane gelmez
//  - bir kişiden bir listede en çok 2 gönderi
//  - görülmüş, beğenilmiş ya da kaydedilmiş gönderi yeniden gösterilmez
//  - anonim gönderiler girmez: burada çıkması, yazanın takip edilen biri olduğunu ele verirdi
export const FIRST_SLOT = 3;
export const SLOT_GAP = 5;
export const MAX_PER_PERSON = 2;
export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// Keşfet bittiyse insan zaten sona gelmiştir; orada en çok bu kadar gönderi daha eklenir.
export const END_LIMIT = 3;
const SEEN_LIMIT = 300;

const postId = post => String(post?.id ?? "");
const truthy = value => value === true || value === 1 || value === "1";
const isAnonymous = post => truthy(post?.is_anonymous) || truthy(post?.anonymous);
// Yeniden paylaşımda gönderiyi getiren kişi, yazan değil paylaşandır.
const personOf = post => String(post?.reposted_by?.id || getPostOwnerId(post) || "");
const timeOf = post => Date.parse(post?.reposted_at || post?.created_at || "") || 0;

export function followingCandidates(posts, { viewerId, seen = new Set(), now = Date.now() } = {}) {
  const me = String(viewerId || "");
  return (Array.isArray(posts) ? posts : [])
    .filter(post => {
      const person = personOf(post);
      return postId(post) && person && person !== me && String(getPostOwnerId(post) || "") !== me
        && !isAnonymous(post) && !post.liked_by_me && !post.saved_by_me
        && !seen.has(postId(post)) && now - timeOf(post) <= MAX_AGE_MS;
    })
    .sort((a, b) => timeOf(b) - timeOf(a));
}

// `current`: ekrandaki liste, `incoming`: Keşfet'ten yeni gelen sayfa. Ekrandaki sıra hiç değişmez,
// yalnız yeni gelen sayfanın aralarına eklenir; böylece okurken gönderiler yer değiştirmez.
export function blendFollowing(current, incoming, candidates, { ended = false } = {}) {
  const list = [...current];
  const used = new Set(list.map(postId));
  const perPerson = new Map();
  let lastPerson = "";
  let placed = 0;
  let sinceLast = 0;
  list.forEach(post => {
    if (!post.from_following) { sinceLast += 1; return; }
    lastPerson = personOf(post);
    perPerson.set(lastPerson, (perPerson.get(lastPerson) || 0) + 1);
    placed += 1;
    sinceLast = 0;
  });
  const pool = candidates.filter(post => !used.has(postId(post)));
  // Aynı gönderi bu sayfada zaten varsa takip kopyası eklenmez.
  const arriving = new Set(incoming.map(postId));

  const place = () => {
    const index = pool.findIndex(item => !arriving.has(postId(item)) && personOf(item) !== lastPerson
      && (perPerson.get(personOf(item)) || 0) < MAX_PER_PERSON);
    if (index < 0) return false;
    const [pick] = pool.splice(index, 1);
    lastPerson = personOf(pick);
    perPerson.set(lastPerson, (perPerson.get(lastPerson) || 0) + 1);
    list.push({ ...pick, from_following: true });
    used.add(postId(pick));
    placed += 1;
    sinceLast = 0;
    return true;
  };

  incoming.forEach(post => {
    if (!postId(post) || used.has(postId(post))) return;
    if (sinceLast >= (placed ? SLOT_GAP : FIRST_SLOT)) place();
    list.push(post);
    used.add(postId(post));
    sinceLast += 1;
  });
  if (ended) for (let i = 0; i < END_LIMIT && place(); i += 1);
  return list;
}

export function rememberSeen(seen, ids) {
  const next = [...seen].filter(id => !ids.includes(id)).concat(ids);
  return new Set(next.slice(-SEEN_LIMIT));
}

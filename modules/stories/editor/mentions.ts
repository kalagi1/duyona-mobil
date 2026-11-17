import type { TextMention } from './model';
export const MAX_TEXT_MENTIONS = 8;
export const validUsername = (value: string) => /^[\p{L}\p{N}_.-]{1,50}$/u.test(value);
export function validMentions(text: string, mentions: readonly TextMention[]): boolean {
  if (!Array.isArray(mentions) || mentions.length > MAX_TEXT_MENTIONS) return false;
  let end = 0;
  for (const mention of mentions) {
    if (!mention || typeof mention.username !== 'string' || typeof mention.userId !== 'string' || mention.start > 0 && /[\p{L}\p{N}_.@-]/u.test(text[mention.start - 1] || ' ')) return false;
    if (!Number.isInteger(mention.start) || !Number.isInteger(mention.end) || mention.start < end || mention.end > text.length || mention.start >= mention.end || !/^[1-9]\d{0,14}$/.test(mention.userId) || !validUsername(mention.username) || text.slice(mention.start, mention.end) !== `@${mention.username}` || /[\p{L}\p{N}_.-]/u.test(text[mention.end] || ' ')) return false;
    end = mention.end;
  }
  return true;
}
export function activeMention(text: string, selection: { start: number; end: number }) {
  if (selection.start !== selection.end) return null;
  const end = Math.max(0, Math.min(text.length, selection.end)), start = text.lastIndexOf('@', end - 1);
  if (start < 0 || start >= end || start > 0 && /[\p{L}\p{N}_.@-]/u.test(text[start - 1])) return null;
  const query = text.slice(start + 1, end);
  return /^[\p{L}\p{N}_.-]{0,50}$/u.test(query) ? { start, end, query } : null;
}
export function changeMentionText(before: string, after: string, mentions: readonly TextMention[] = []) {
  let start = 0, suffix = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  while (suffix < before.length - start && suffix < after.length - start && before[before.length - suffix - 1] === after[after.length - suffix - 1]) suffix++;
  const oldEnd = before.length - suffix, delta = after.length - before.length;
  const next = mentions.flatMap(mention => {
    const moved = mention.end <= start ? mention : mention.start >= oldEnd ? { ...mention, start: mention.start + delta, end: mention.end + delta } : null;
    return moved && validMentions(after, [moved]) ? [moved] : [];
  });
  return { text: after, mentions: next, caret: after.length - suffix };
}
export function insertMention(text: string, mentions: readonly TextMention[], range: { start: number; end: number }, user: { id: string; username: string }) {
  if (!/^[1-9]\d{0,14}$/.test(user.id) || !validUsername(user.username)) throw new Error('Kullanıcı bilgisi doğrulanamadı.');
  const token = `@${user.username}`, after = text.slice(0, range.start) + token + ' ' + text.slice(range.end);
  if (after.length > 800) throw new Error('Metin en fazla 800 karakter olabilir.');
  const changed = changeMentionText(text, after, mentions);
  const next = [...changed.mentions.filter(m => m.end <= range.start || m.start >= range.start + token.length), { start: range.start, end: range.start + token.length, userId: user.id, username: user.username }].sort((a, b) => a.start - b.start);
  if (next.length > MAX_TEXT_MENTIONS) throw new Error('Bir metne en fazla 8 kişi ekleyebilirsin.');
  return { text: after, mentions: next, caret: range.start + token.length + 1 };
}
export function mentionSegments(text: string, mentions: readonly TextMention[] = []) {
  const result: { text: string; mention?: TextMention }[] = []; let offset = 0;
  for (const mention of mentions) {
    if (mention.start > offset) result.push({ text: text.slice(offset, mention.start) });
    result.push({ text: text.slice(mention.start, mention.end), mention }); offset = mention.end;
  }
  if (offset < text.length) result.push({ text: text.slice(offset) });
  return result;
}

export function unlinkedMentions(text:string,mentions:readonly TextMention[]=[]){
  const tokens:{start:number;end:number;username:string}[]=[];
  const pattern=/(^|[^\p{L}\p{N}_.@-])@([\p{L}\p{N}_.-]{1,50})(?![\p{L}\p{N}_.-])/gu;
  for(const match of text.matchAll(pattern)){
    const start=match.index!+match[1].length,end=start+match[2].length+1;
    if(!mentions.some(m=>m.start===start&&m.end===end))tokens.push({start,end,username:match[2]});
  }
  return tokens;
}
export async function resolveTypedMentions(text:string,mentions:readonly TextMention[],lookup:(username:string)=>Promise<readonly {id:string;username:string}[]>){
  const tokens=unlinkedMentions(text,mentions);
  if(tokens.length+mentions.length>MAX_TEXT_MENTIONS)throw new Error('Bir metne en fazla 8 kişi ekleyebilirsin.');
  const resolved=[...mentions],users=new Map<string,{id:string;username:string}>();
  for(const token of tokens){
    const key=token.username.toLowerCase();let user=users.get(key);
    if(!user){
      const matches=await lookup(token.username);
      user=matches.find(item=>item.username.toLowerCase()===key&&/^[1-9]\d{0,14}$/.test(item.id));
      if(!user)throw new Error(`@${token.username} bulunamadı. Kullanıcı adını kontrol et veya arama listesinden seç.`);
      users.set(key,user);
    }
    resolved.push({...token,userId:user.id});
  }
  resolved.sort((a,b)=>a.start-b.start);
  if(!validMentions(text,resolved))throw new Error('Kişi etiketleri doğrulanamadı. Kullanıcıyı yeniden seç.');
  return resolved;
}

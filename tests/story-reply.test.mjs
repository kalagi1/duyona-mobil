import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStoryReply, storyReplyBody, storyReplyPreview } from '../app/src/lib/storyReply.js';
import { replyPreview } from '../app/src/lib/messageReply.js';
test('existing Story replies separate the exact reference from their full multiline body',()=>{
 const text='Hikâyene yanıt · #123\nMerhaba\n\n  İkinci satır #9';
 assert.deepEqual(parseStoryReply(text),{storyId:123,text:'Merhaba\n\n  İkinci satır #9'});
 assert.equal(storyReplyBody(text),'Merhaba\n\n  İkinci satır #9');
 assert.equal(storyReplyPreview(text),'Hikâyeye yanıt: Merhaba\n\n  İkinci satır #9');
});
test('ordinary messages, malformed IDs and partial prefix matches remain plain text',()=>{
 for(const value of ['Normal #123','Örnek Hikâyene yanıt · #123\nmerhaba','Hikâyene yanıt · #0\nmerhaba','Hikâyene yanıt · #9007199254740992\nmerhaba','Hikâyene yanıt · #123\n ',null])assert.equal(parseStoryReply(value),null);
 assert.equal(storyReplyBody('Normal mesaj'),'Normal mesaj');
});
test('replying to a Story reply uses human-readable context and honors deleted messages',()=>{
 const message={replyToId:'3',replyText:'Hikâyene yanıt · #123\nMerhaba',replyMine:false};
 assert.equal(replyPreview(message,null,{targetName:'Deniz'}).text,'Hikâyeye yanıt: Merhaba');
 assert.equal(replyPreview({...message,replyDeleted:true},null).text,'Bu mesaj silindi');
});

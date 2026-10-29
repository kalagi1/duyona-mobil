import test from 'node:test';
import assert from 'node:assert/strict';
import { getPostNotificationRoute, unwrapPostResponse, findCommentTarget } from '../app/src/lib/postNotification.js';

test('comment and reply notifications open the post and exact comment', () => {
  for (const type of ['post_comment', 'post_comment_reply']) {
    assert.deepEqual(getPostNotificationRoute({type, post_id: 42, comment_id: 87}), {
      pathname: '/post/detail', params: {id: '42', open_comments: '1', comment_id: '87'},
    });
  }
  assert.equal(getPostNotificationRoute({type: 'post_comment'}), null);
});
test('old comment notifications still open comments, likes only open the post', () => {
  assert.deepEqual(getPostNotificationRoute({type: 'post_comment', post_id: 42}).params, {id:'42', open_comments:'1'});
  assert.deepEqual(getPostNotificationRoute({type: 'post_like', post_id: 42}).params, {id:'42'});
});
test('detail accepts direct and wrapped posts but rejects empty or unrelated responses', () => {
  const post = {id: 42, caption: 'Gönderi', media: []};
  for (const response of [post, {data:post}, {post}, {data:{post}}]) {
    assert.equal(unwrapPostResponse(response, '42'), post);
  }
  for (const response of [null, {}, [], {message:'not found'}, {id: 43}, {data:[post]}]) {
    assert.equal(unwrapPostResponse(response, '42'), null);
  }
});
test('locates comments outside the initial render window and expands the correct reply thread', () => {
  const comments = Array.from({length: 40}, (_, index) => ({id:index+1, replies:[]}));
  comments[35].replies.push({id:100});
  assert.deepEqual(findCommentTarget(comments, '36'), {index:35, rootId:36, isReply:false});
  assert.deepEqual(findCommentTarget(comments, '100'), {index:35, rootId:36, isReply:true});
  assert.equal(findCommentTarget(comments, '999'), null);
  assert.equal(findCommentTarget(comments, null), null);
});

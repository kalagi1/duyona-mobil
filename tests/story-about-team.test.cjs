const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');

const photo = 'https://duyona.com/assets/team/umut.jpg';
const published = [{ name: 'Umut Berk Doğru', image: photo }, { name: 'Another Person', image: 'https://example.test/other.jpg' }];

test('team photos match names and never substitute other people or ambiguous records', () => {
  const r = createRenderer();
  const { mergeStoryTeam } = r.load('app/src/lib/teamPresentation.js');
  const team = mergeStoryTeam(published);
  assert.equal(team.length, 5); assert.equal(team[0].photo, photo);
  assert.equal(team[0].role, 'Kurucu');
  assert.ok(team.slice(1).every(member => member.photo === null));
  assert.equal(mergeStoryTeam([...published, published[0]])[0].photo, null);
  assert.equal(mergeStoryTeam(undefined).length, 5);
});

test('site and storage photo paths resolve correctly; non-web URL schemes are rejected', () => {
  const r = createRenderer();
  const { teamPhotoUrl } = r.load('app/src/lib/teamPresentation.js');
  assert.equal(teamPhotoUrl('/duyona-site/assets/team.jpg'), 'https://example.test/duyona-site/assets/team.jpg');
  assert.equal(teamPhotoUrl('storage/profiles/team.jpg'), 'https://example.test/storage/profiles/team.jpg');
  assert.equal(teamPhotoUrl(photo), photo);
  for (const value of ['', null, 'javascript:alert(1)', '//other.test/team.jpg']) assert.equal(teamPhotoUrl(value), null);
});

test('mobile about page retains names, roles and existing sections at narrow and large-text sizes', () => {
  for (const [width, fontScale] of [[320, 1], [390, 1], [430, 1], [320, 2]]) {
    const r = createRenderer(width, 'Açık', {
      'react-native': { ...RN, useWindowDimensions: () => ({ width, height: 844, fontScale, scale: 1 }) },
      'react-native-safe-area-context': { SafeAreaView: RN.View, useSafeAreaInsets: () => ({ bottom: 34 }) },
      '@tanstack/react-query': { useQuery: () => ({ data: published }) },
      '../src/services/siteContentService': { fetchPublicTeam: async () => published },
    });
    const Screen = r.load('app/discover/updates.jsx').default;
    const html = renderToStaticMarkup(React.createElement(Screen));
    const { STORY_TEAM } = r.load('app/src/lib/teamPresentation.js');
    for (const member of STORY_TEAM) {
      assert.ok(html.includes(member.name), member.name);
      assert.ok(html.includes(member.role), member.role);
      assert.ok(html.includes(member.text), member.text);
    }
    for (const section of ['Biz Kimiz?', 'Ne yapıyoruz?', 'Neye inanıyoruz?', 'Hedeflerimiz', 'Büyüme Projeksiyonu', 'Planlanan Etkinlikler']) assert.ok(html.includes(section), section);
    assert.ok(html.indexOf('Ekibimiz') < html.indexOf('Hedeflerimiz'));
    assert.ok(html.includes('Umut Berk Doğru fotoğrafı'));
    assert.ok(html.includes('Sedanur Doğru: fotoğraf eklenmemiş'));
  }
});

test('failed photo falls back without hiding the member name or role', () => {
  let failed = null, onError;
  const r = createRenderer(320, 'Açık', {
    react: { ...React, useState: () => [failed, value => failed = value] },
    'react-native': { ...RN, useWindowDimensions: () => ({ width: 320, fontScale: 1 }), Image: props => { onError = props.onError; return React.createElement(RN.Image, props); } },
  });
  const Card = r.load('app/components/TeamMemberCard.jsx').default;
  const member = { id: 'umut-berk-dogru', name: 'Umut Berk Doğru', role: 'Kurucu', text: 'Ürün vizyonu', photo };
  let html = renderToStaticMarkup(React.createElement(Card, { member }));
  assert.ok(html.includes('Umut Berk Doğru fotoğrafı')); onError();
  html = renderToStaticMarkup(React.createElement(Card, { member }));
  assert.ok(html.includes('fotoğraf eklenmemiş')); assert.ok(html.includes('Kurucu'));
});

/**
 * 시공 사례 보기 (P6, docs/GALLERY_DESIGN.md)
 * - gallery/gallery.json 은 관리자 [홈페이지에 게시] 때 만들어진다. 없으면(아직 게시 전) 카드는 "준비 중" 안내.
 * - 외부 서버·CDN 을 쓰지 않는다. 같은 홈페이지 안의 파일만 읽는다.
 * - 화면에는 textContent 만 쓴다 (HTML 해석 없음).
 */
(function () {
  'use strict';
  var data = null;
  var gal = document.getElementById('gal');
  var body = document.getElementById('galBody');
  var viewer = document.getElementById('viewer');
  var viewerImg = document.getElementById('viewerImg');
  var lastFocus = null;

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // 게시 목록 읽기 (게시 직후 반영되도록 캐시 무시)
  fetch('gallery/gallery.json?t=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d || !d.fields) return;
      data = d;
      var any = false;
      d.fields.forEach(function (f) {
        var card = document.querySelector('.service[data-type="' + f.workType + '"]');
        if (!card || !f.cases.length) return;
        any = true;
        var badge = card.querySelector('.case-count');
        badge.textContent = '시공 사례 ' + f.cases.length + '건';
        badge.hidden = false;
      });
      if (any) document.getElementById('servicesHint').hidden = false;
    })
    .catch(function () { /* 사례가 없어도 홈페이지는 정상 */ });

  Array.prototype.forEach.call(document.querySelectorAll('.service[data-type]'), function (card) {
    card.addEventListener('click', function () { open(card); });
  });

  function open(card) {
    var type = card.getAttribute('data-type');
    var label = card.querySelector('.svc-title').textContent;
    var field = data && data.fields.filter(function (f) { return f.workType === type; })[0];
    document.getElementById('galTitle').textContent = label + ' 시공 사례';
    body.textContent = '';
    if (!field || !field.cases.length) {
      var empty = el('div', { class: 'gal-empty' });
      empty.appendChild(el('p', {}, '시공 사례를 준비하고 있습니다.'));
      var p2 = el('p', {}, '궁금하신 점은 ');
      var tel = el('a', { href: 'tel:010-5415-3049' }, '010-5415-3049');
      p2.appendChild(tel); p2.appendChild(document.createTextNode(' 로 문의해 주세요.'));
      empty.appendChild(p2);
      body.appendChild(empty);
    } else {
      field.cases.forEach(function (c) {
        var box = el('article', { class: 'gal-case' });
        box.appendChild(el('h4', {}, c.title));
        var strip = el('div', { class: 'gal-photos' });
        c.photos.forEach(function (src, i) {
          var b = el('button', { type: 'button', 'aria-label': c.title + ' 사진 ' + (i + 1) + ' 크게 보기' });
          b.appendChild(el('img', { src: 'gallery/' + src, alt: c.title + ' 사진 ' + (i + 1), loading: 'lazy' }));
          b.addEventListener('click', function () { showPhoto('gallery/' + src, c.title); });
          strip.appendChild(b);
        });
        box.appendChild(strip);
        if (c.description) box.appendChild(el('p', {}, c.description));
        body.appendChild(box);
      });
      var go = el('a', { href: '#contact', class: 'btn btn-primary', style: 'display:block;text-align:center;margin-top:8px;padding:15px 0;text-decoration:none' }, '이 분야 견적 요청하기');
      go.addEventListener('click', close);
      body.appendChild(go);
    }
    lastFocus = card;
    gal.hidden = false;
    document.body.classList.add('no-scroll');
    body.scrollTop = 0;
    document.getElementById('galClose').focus();
  }

  function close() {
    gal.hidden = true;
    document.body.classList.remove('no-scroll');
    if (lastFocus) lastFocus.focus();
  }

  function showPhoto(src, alt) {
    viewerImg.src = src; viewerImg.alt = alt;
    viewer.hidden = false;
    document.getElementById('viewerClose').focus();
  }
  function closePhoto() { viewer.hidden = true; viewerImg.removeAttribute('src'); }

  document.getElementById('galClose').addEventListener('click', close);
  gal.addEventListener('click', function (e) { if (e.target === gal) close(); });
  document.getElementById('viewerClose').addEventListener('click', closePhoto);
  viewer.addEventListener('click', function (e) { if (e.target === viewer || e.target === viewerImg) closePhoto(); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!viewer.hidden) closePhoto(); else if (!gal.hidden) close();
  });
})();

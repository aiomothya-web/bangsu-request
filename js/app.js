/**
 * 백운코킹 홈페이지 — 메뉴, 견적 요청서(3단계), 사진 첨부, 접수 전송
 * - 사용자 입력은 textContent 로만 화면에 출력 (HTML 삽입 금지)
 * - 서버 검증이 최종 기준이며, 여기서의 검증은 입력 편의를 위한 1차 검사
 */
(function () {
  'use strict';

  var MAX_PHOTOS = 10;
  var PARALLEL_UPLOADS = 3;           // P0b 검증: 동시 3장 전송이 가장 빠름
  var STORAGE_KEY = 'bw_quote_draft';  // 새로고침 대비 임시 저장 (사진 제외)
  var pageOpenedAt = Date.now();       // 스팸 판단용 작성 시간

  var cfg = window.BANGSU_CONFIG || {};
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- 상단 메뉴 (모바일) ---------- */
  var navToggle = $('#navToggle');
  var navLinks = $('#navLinks');
  navToggle.addEventListener('click', function () {
    var open = navLinks.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', String(open));
  });
  $$('#navLinks a').forEach(function (a) {
    a.addEventListener('click', function () { navLinks.classList.remove('open'); navToggle.setAttribute('aria-expanded', 'false'); });
  });

  /* ---------- 관리자 전용 링크 (설정된 경우에만 표시) ---------- */
  if (cfg.ADMIN_URL) {
    var adminLink = $('#adminLink');
    // 카카오톡 안 브라우저는 Google 로그인이 유지되지 않으므로 기본 브라우저(크롬·Safari)로 연다
    var inKakao = /KAKAOTALK/i.test(navigator.userAgent);
    adminLink.href = inKakao ? 'kakaotalk://web/openExternal?url=' + encodeURIComponent(cfg.ADMIN_URL) : cfg.ADMIN_URL;
    adminLink.hidden = false;
  }

  /* ---------- 접수 준비 여부 ---------- */
  var form = $('#quoteForm');
  if (!cfg.API_URL) {
    $('#notReady').hidden = false;
    form.hidden = true;
    return; // 서버 미배포: 요청서 대신 전화 안내만 표시
  }

  /* ---------- 상태 ---------- */
  var state = { workType: '', buildingType: '', leakStatus: '', period: '' };
  var photos = []; // { file, url }

  /* ---------- 선택 버튼 그룹 ---------- */
  $$('.choices').forEach(function (group) {
    var name = group.getAttribute('data-name');
    group.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-value]');
      if (!btn) return;
      setChoice(name, btn.getAttribute('data-value'));
      saveDraft();
    });
  });

  function setChoice(name, value) {
    state[name] = value;
    $$('.choices[data-name="' + name + '"] button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-value') === value));
    });
    if (name === 'workType') {
      // 누수 상태는 방수 공사일 때만 묻는다
      var isWaterproof = value === 'WATERPROOF';
      $('#leakField').hidden = !isWaterproof;
      if (!isWaterproof) setChoice('leakStatus', '');
    }
    clearError(name);
  }

  /* ---------- 단계 이동 ---------- */
  var currentStep = 1;
  function showStep(step) {
    currentStep = step;
    $$('.step-panel').forEach(function (p) { p.hidden = Number(p.getAttribute('data-panel')) !== step; });
    $$('.steps li').forEach(function (li) {
      var n = Number(li.getAttribute('data-step'));
      li.classList.toggle('active', n === step);
      li.classList.toggle('done', n < step);
    });
    hideAlert();
    $('#contact').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $$('[data-next]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (validateStep(currentStep)) showStep(Number(b.getAttribute('data-next')));
    });
  });
  $$('[data-prev]').forEach(function (b) {
    b.addEventListener('click', function () { showStep(Number(b.getAttribute('data-prev'))); });
  });

  /* ---------- 오류 표시 ---------- */
  function setError(key, msg) { var el = $('[data-error="' + key + '"]'); if (el) el.textContent = msg; }
  function clearError(key) { setError(key, ''); }
  function showAlert(msg) { var el = $('#formAlert'); el.textContent = msg; el.hidden = false; }
  function hideAlert() { $('#formAlert').hidden = true; }

  /* ---------- 입력 정리 ---------- */
  function val(id) { return ($('#' + id).value || '').trim(); }
  function digits(s) { return s.replace(/\D/g, ''); }
  function formatPhone(d) {
    if (d.length < 4) return d;
    if (d.length < 8) return d.slice(0, 3) + '-' + d.slice(3);
    return d.slice(0, 3) + '-' + d.slice(3, d.length - 4) + '-' + d.slice(-4);
  }
  $('#phone').addEventListener('input', function () {
    this.value = formatPhone(digits(this.value).slice(0, 11));
  });
  $('#description').addEventListener('input', function () {
    $('#descCount').textContent = String(this.value.length);
  });

  /* ---------- 단계별 검증 ---------- */
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  function validateStep(step) {
    var ok = true;
    if (step === 1) {
      if (!state.workType) { setError('workType', '시공 종류를 선택해 주세요.'); ok = false; }
      if (!state.buildingType) { setError('buildingType', '건물 유형을 선택해 주세요.'); ok = false; }
      if (!val('sido') || !val('sigungu')) { setError('region', '시·도와 시·군·구를 입력해 주세요.'); ok = false; } else clearError('region');
    }
    if (step === 3) {
      if (!val('name')) { setError('name', '성함을 입력해 주세요.'); ok = false; } else clearError('name');
      if (!/^01[016789]\d{7,8}$/.test(digits(val('phone')))) { setError('phone', '휴대폰 번호를 정확히 입력해 주세요.'); ok = false; } else clearError('phone');
      var email = val('email').toLowerCase();
      if (!EMAIL_RE.test(email)) { setError('email', '이메일 주소를 정확히 입력해 주세요.'); ok = false; } else clearError('email');
      if (val('email2').toLowerCase() !== email) { setError('email2', '이메일이 서로 다릅니다. 다시 확인해 주세요.'); ok = false; } else clearError('email2');
      if (!$('#agree').checked) { setError('agree', '개인정보 수집·이용에 동의해 주세요.'); ok = false; } else clearError('agree');
    }
    if (!ok) showAlert('입력 내용을 확인해 주세요.');
    return ok;
  }

  /* ---------- 사진 ---------- */
  var photoInput = $('#photoInput');
  photoInput.addEventListener('change', function () {
    clearError('photos');
    var files = Array.prototype.slice.call(photoInput.files || []);
    var rejected = 0;
    files.forEach(function (f) {
      if (f.type && f.type.indexOf('image/') !== 0) { rejected++; return; }
      if (photos.length >= MAX_PHOTOS) return;
      photos.push({ file: f, url: URL.createObjectURL(f) });
    });
    if (rejected) setError('photos', '사진만 첨부할 수 있습니다. (' + rejected + '개 제외)');
    else if (files.length && photos.length >= MAX_PHOTOS && files.length + photos.length > MAX_PHOTOS) setError('photos', '사진은 최대 ' + MAX_PHOTOS + '장까지 첨부할 수 있습니다.');
    photoInput.value = '';
    renderPhotos();
  });

  function renderPhotos() {
    var grid = $('#photoGrid');
    grid.textContent = '';
    photos.forEach(function (p, i) {
      var fig = document.createElement('figure');
      var img = document.createElement('img');
      img.src = p.url; img.alt = '현장 사진 ' + (i + 1);
      var del = document.createElement('button');
      del.type = 'button'; del.textContent = '×'; del.setAttribute('aria-label', '사진 ' + (i + 1) + ' 삭제');
      del.addEventListener('click', function () { URL.revokeObjectURL(p.url); photos.splice(i, 1); renderPhotos(); });
      fig.appendChild(img); fig.appendChild(del); grid.appendChild(fig);
    });
    $('#photoCount').textContent = String(photos.length);
  }

  /* ---------- 임시 저장 (새로고침 대비, 사진 제외) ---------- */
  var DRAFT_FIELDS = ['sido', 'sigungu', 'addrDetail', 'description', 'name', 'orgName', 'phone', 'email', 'email2'];
  function saveDraft() {
    try {
      var d = { state: state };
      DRAFT_FIELDS.forEach(function (id) { d[id] = $('#' + id).value; });
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(d));
    } catch (e) { /* 저장소 사용 불가 환경은 무시 */ }
  }
  function loadDraft() {
    try {
      var d = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
      if (!d) return;
      DRAFT_FIELDS.forEach(function (id) { if (typeof d[id] === 'string') $('#' + id).value = d[id]; });
      ['workType', 'buildingType', 'leakStatus', 'period'].forEach(function (k) { if (d.state && d.state[k]) setChoice(k, d.state[k]); });
      $('#descCount').textContent = String($('#description').value.length);
    } catch (e) { /* 무시 */ }
  }
  function clearDraft() { try { sessionStorage.removeItem(STORAGE_KEY); } catch (e) { /* 무시 */ } }
  form.addEventListener('input', saveDraft);
  loadDraft();

  /* ---------- 전송 ---------- */
  var submitting = false;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (submitting) return; // 중복 제출 방지
    if (!validateStep(1)) { showStep(1); validateStep(1); return; }
    if (!validateStep(3)) return;
    submitRequest();
  });

  function setProgress(t) { $('#progress').textContent = t; }

  async function submitRequest() {
    submitting = true;
    var btn = $('#submitBtn');
    btn.disabled = true;
    hideAlert();
    try {
      setProgress('요청서를 보내고 있습니다…');
      var res = await BangsuApi.call({
        action: 'submitRequest',
        form: {
          workType: state.workType,
          buildingType: state.buildingType,
          leakStatus: state.leakStatus,
          period: state.period,
          sido: val('sido'),
          sigungu: val('sigungu'),
          addrDetail: val('addrDetail'),
          description: val('description'),
          name: val('name'),
          orgName: val('orgName'),
          phone: digits(val('phone')),
          email: val('email').toLowerCase(),
          agreePrivacy: $('#agree').checked
        },
        photoCount: photos.length,
        hp: $('#hpWebsite').value,
        elapsedMs: Date.now() - pageOpenedAt
      });

      var failed = await uploadPhotos(res.uploadKey);
      setProgress('마무리하고 있습니다…');
      await BangsuApi.call({ action: 'completeRequest', uploadKey: res.uploadKey }).catch(function () {
        // 완료 신호 실패해도 접수는 저장됨 — 서버가 10분 후 자동 처리
      });
      showDone(res.receiptNo, val('email'), failed > 0);
    } catch (err) {
      showAlert((err && err.message) || '전송 중 문제가 발생했습니다. 잠시 후 다시 시도하시거나 010-5415-3049 로 연락 주세요.');
      setProgress('');
      btn.disabled = false;
      submitting = false;
    }
  }

  /** 사진을 압축해 1장씩, 동시에 3장까지 전송. 실패한 장수를 반환 */
  async function uploadPhotos(uploadKey) {
    if (photos.length === 0) return 0;
    var next = 0, done = 0, failed = 0, total = photos.length;
    setProgress('사진을 올리고 있습니다 (0/' + total + ')');
    async function worker() {
      while (next < total) {
        var i = next++;
        try {
          var c = await BangsuImage.compressImage(photos[i].file);
          await BangsuApi.call({ action: 'uploadPhoto', uploadKey: uploadKey, index: i, photo: { mime: c.mime, base64: c.base64 } });
        } catch (e) {
          // 1회 재시도
          try {
            var c2 = await BangsuImage.compressImage(photos[i].file);
            await BangsuApi.call({ action: 'uploadPhoto', uploadKey: uploadKey, index: i, photo: { mime: c2.mime, base64: c2.base64 } });
          } catch (e2) { failed++; }
        }
        done++;
        setProgress('사진을 올리고 있습니다 (' + done + '/' + total + ')');
      }
    }
    var workers = [];
    for (var w = 0; w < Math.min(PARALLEL_UPLOADS, total); w++) workers.push(worker());
    await Promise.all(workers);
    return failed;
  }

  function maskEmail(email) {
    var parts = email.split('@');
    if (parts.length !== 2) return '';
    return parts[0].slice(0, 2) + '***@' + parts[1];
  }

  function showDone(receiptNo, email, photoFailed) {
    clearDraft();
    form.hidden = true;
    $('#receiptNo').textContent = receiptNo;
    $('#doneEmail').textContent = maskEmail(email);
    $('#photoWarn').hidden = !photoFailed;
    $('#doneBox').hidden = false;
    $('#contact').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
})();

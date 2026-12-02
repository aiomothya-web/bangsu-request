/**
 * 접수 API 호출 (홈페이지 → Apps Script doPost)
 * P0b 에서 PC Chrome·카카오톡 인앱 동작 검증
 * - Content-Type 을 지정하지 않아 text/plain 단순 요청으로 전송 (CORS 사전 요청 회피)
 * - 응답 형식: { ok, data, error }
 */
(function (global) {
  'use strict';
  function callApi(payload, timeoutMs) {
    var cfg = global.BANGSU_CONFIG || {};
    if (!cfg.API_URL) return Promise.reject({ code: 'E-NOTREADY', message: '온라인 접수 준비 중입니다.' });
    var ctrl = global.AbortController ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs || 90000) : null;
    return fetch(cfg.API_URL, {
      method: 'POST',
      body: JSON.stringify(payload),
      redirect: 'follow',
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      if (!res.ok) throw { code: 'E-HTTP', message: '서버 응답 오류 (' + res.status + ')' };
      return res.json();
    }).then(function (json) {
      if (json && json.ok) return json.data;
      throw (json && json.error) || { code: 'E-UNKNOWN', message: '알 수 없는 오류' };
    }, function (err) {
      if (err && err.code) throw err;
      throw { code: 'E-NET', message: '서버와 연결할 수 없습니다. 네트워크를 확인해 주세요.' };
    }).finally(function () { if (timer) clearTimeout(timer); });
  }
  global.BangsuApi = { call: callApi };
})(window);

/**
 * 사진 압축 (브라우저): 긴 변 maxEdge px 로 축소 후 JPEG 품질 quality 로 변환
 * - 1차: <img> 디코딩, 실패 시 2차: createImageBitmap
 * - 반환: { mime:'image/jpeg', base64, width, height }
 * P0 PoC 에서 검증한 방식 (Android 8장 압축 각 0.1초 내외)
 */
(function (global) {
  'use strict';

  function drawToJpeg(source, srcW, srcH, maxEdge, quality) {
    var scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
    var canvas = document.createElement('canvas');
    canvas.width = Math.round(srcW * scale);
    canvas.height = Math.round(srcH * scale);
    canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
    var dataUrl = canvas.toDataURL('image/jpeg', quality);
    return { mime: 'image/jpeg', base64: dataUrl.split(',')[1], width: canvas.width, height: canvas.height };
  }

  function compressImage(file, maxEdge, quality) {
    maxEdge = maxEdge || 1920;
    quality = quality || 0.8;
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve(drawToJpeg(img, img.naturalWidth, img.naturalHeight, maxEdge, quality));
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        if (!global.createImageBitmap) { reject(new Error('브라우저가 읽을 수 없는 사진 형식입니다.')); return; }
        global.createImageBitmap(file).then(function (bmp) {
          resolve(drawToJpeg(bmp, bmp.width, bmp.height, maxEdge, quality));
        }).catch(function () { reject(new Error('브라우저가 읽을 수 없는 사진 형식입니다.')); });
      };
      img.src = url;
    });
  }

  global.BangsuImage = { compressImage: compressImage };
})(window);

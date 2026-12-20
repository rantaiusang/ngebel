/* =========================================================
   NGEBEL PHOTO UPLOAD
   - Terima foto asli berukuran besar (batas aman 40 MB, bukan 2 MB)
   - Kompres di browser: sisi terpanjang maks 1600 px, WebP (cadangan JPEG),
     kualitas 0.80 turun bertahap hingga hasil <= 1.5 MB
   - Orientasi EXIF dipertahankan, rasio dipertahankan, tidak memperbesar
   - Progres upload nyata (XHR), tombol batal, coba lagi
   - Tidak memakai service_role key; memakai sesi pengguna yang sedang login
   ========================================================= */
(function (global) {
  'use strict';

  var CFG = {
    maxSide: 1600,
    quality: 0.80,
    minQuality: 0.40,
    targetBytes: 1.5 * 1024 * 1024,
    hardBytes: 2 * 1024 * 1024,
    maxOriginalBytes: 40 * 1024 * 1024
  };

  function fmtSize(bytes) {
    if (bytes >= 1024 * 1024) return (bytes / 1048576).toFixed(2).replace('.', ',') + ' MB';
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function readBytes(file, start, end) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(new Uint8Array(reader.result)); };
      reader.onerror = function () { reject(new Error('Foto tidak dapat dibaca. Pilih foto lain.')); };
      reader.readAsArrayBuffer(file.slice(start, end));
    });
  }

  /* Tipe sebenarnya dari isi file, bukan dari nama/ekstensi */
  function sniffBytes(b) {
    if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
    if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
        b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
    return null;
  }

  function sniff(file) {
    return readBytes(file, 0, 12).then(sniffBytes, function () { return null; });
  }

  /* ---------- EXIF orientasi + dimensi JPEG ---------- */
  function exifOrientation(u8, t) {
    var little = u8[t] === 0x49;
    function r16(p) { return little ? (u8[p] | (u8[p + 1] << 8)) : ((u8[p] << 8) | u8[p + 1]); }
    function r32(p) {
      return little
        ? (u8[p] | (u8[p + 1] << 8) | (u8[p + 2] << 16) | (u8[p + 3] << 24))
        : ((u8[p] << 24) | (u8[p + 1] << 16) | (u8[p + 2] << 8) | u8[p + 3]);
    }
    if (r16(t + 2) !== 42) return 0;
    var ifd = t + r32(t + 4);
    if (ifd < 0 || ifd + 2 > u8.length) return 0;
    var n = r16(ifd);
    for (var k = 0; k < n; k++) {
      var e = ifd + 2 + k * 12;
      if (e + 12 > u8.length) return 0;
      if (r16(e) === 0x0112) return r16(e + 8);
    }
    return 0;
  }

  function jpegInfo(u8) {
    var info = { orientation: 1, width: 0, height: 0 };
    if (u8[0] !== 0xFF || u8[1] !== 0xD8) return info;
    var i = 2;
    while (i + 4 < u8.length) {
      if (u8[i] !== 0xFF) { i++; continue; }
      var m = u8[i + 1];
      if (m === 0xFF) { i++; continue; }
      if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
      var len = (u8[i + 2] << 8) | u8[i + 3];
      if (m === 0xE1 && u8[i + 4] === 0x45 && u8[i + 5] === 0x78 && u8[i + 6] === 0x69 && u8[i + 7] === 0x66) {
        var o = exifOrientation(u8, i + 10);
        if (o >= 1 && o <= 8) info.orientation = o;
      }
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
        info.height = (u8[i + 5] << 8) | u8[i + 6];
        info.width = (u8[i + 7] << 8) | u8[i + 8];
        break;
      }
      if (len < 2) break;
      i += 2 + len;
    }
    return info;
  }

  /* Matriks canvas (a,b,c,d,e,f) untuk orientasi EXIF 1..8 pada kanvas cw x ch */
  function orientationMatrix(o, cw, ch) {
    return {
      1: [1, 0, 0, 1, 0, 0],
      2: [-1, 0, 0, 1, cw, 0],
      3: [-1, 0, 0, -1, cw, ch],
      4: [1, 0, 0, -1, 0, ch],
      5: [0, 1, 1, 0, 0, 0],
      6: [0, 1, -1, 0, cw, 0],
      7: [0, -1, -1, 0, cw, ch],
      8: [0, -1, 1, 0, 0, ch]
    }[o] || [1, 0, 0, 1, 0, 0];
  }

  function browserAutoOrients() {
    try {
      return !!(global.CSS && global.CSS.supports && global.CSS.supports('image-orientation', 'from-image'));
    } catch (e) { return false; }
  }

  /* ---------- Decode ---------- */
  function decodeWithImg(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        resolve({ src: img, w: img.naturalWidth, h: img.naturalHeight, release: function () { URL.revokeObjectURL(url); } });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Foto tidak dapat dibuka. File mungkin rusak; coba foto lain.'));
      };
      img.src = url;
    });
  }

  function decode(file) {
    return decodeWithImg(file).catch(function (err) {
      if (!global.createImageBitmap) throw err;
      return global.createImageBitmap(file).then(function (bmp) {
        return { src: bmp, w: bmp.width, h: bmp.height, release: function () { if (bmp.close) bmp.close(); } };
      }).catch(function () { throw err; });
    });
  }

  function toBlob(canvas, type, q) {
    return new Promise(function (resolve) {
      try { canvas.toBlob(function (b) { resolve(b); }, type, q); } catch (e) { resolve(null); }
    });
  }

  /* ---------- Kompresi ---------- */
  function compress(file, onStatus, deps) {
    deps = deps || {};
    var say = onStatus || function () {};
    var makeCanvas = deps.makeCanvas || function (w, h) {
      var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
    };
    var cfg = deps.cfg || CFG;

    if (!file || !file.size) return Promise.reject(new Error('File foto kosong. Pilih foto lain.'));
    if (file.size > cfg.maxOriginalBytes) {
      return Promise.reject(new Error('Foto asli terlalu besar (' + fmtSize(file.size) + '). Batas aman ' +
        fmtSize(cfg.maxOriginalBytes) + '. Kecilkan resolusi kamera atau pilih foto lain.'));
    }

    var mime, info = { orientation: 1, width: 0, height: 0 }, decoded;

    return sniff(file).then(function (m) {
      mime = m;
      if (!mime) throw new Error('Format tidak didukung. Gunakan foto JPG, PNG, atau WebP.');
      return mime === 'image/jpeg' ? readBytes(file, 0, 524288).then(jpegInfo) : info;
    }).then(function (i) {
      info = i;
      say('Membaca foto...');
      return (deps.decode || decode)(file);
    }).then(function (d) {
      decoded = d;
      say('Mengompres foto...');

      var ori = info.orientation || 1;
      var sw = d.w, sh = d.h;
      var autoOriented = false;
      if (ori > 1) {
        autoOriented = ori >= 5
          ? (info.width && sw === info.height && sh === info.width)
          : browserAutoOrients();
      }
      var manual = ori > 1 && !autoOriented;
      var ow = manual && ori >= 5 ? sh : sw;
      var oh = manual && ori >= 5 ? sw : sh;
      var base = Math.min(1, cfg.maxSide / Math.max(ow, oh)); // tidak pernah memperbesar

      var outType = 'image/webp';
      var q = cfg.quality;
      var scale = 1;
      var blob = null;
      var canvasW = 0, canvasH = 0;

      function render() {
        var s = base * scale;
        var cw = Math.max(1, Math.round(ow * s));
        var ch = Math.max(1, Math.round(oh * s));
        var canvas = makeCanvas(cw, ch);
        var ctx = canvas.getContext('2d');
        if (outType === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cw, ch); }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        var mtx = manual ? orientationMatrix(ori, cw, ch) : [1, 0, 0, 1, 0, 0];
        ctx.setTransform(mtx[0], mtx[1], mtx[2], mtx[3], mtx[4], mtx[5]);
        ctx.drawImage(decoded.src, 0, 0, Math.round(sw * s), Math.round(sh * s));
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        canvasW = cw; canvasH = ch;
        return canvas;
      }

      var canvas = render();
      var attempts = 0;

      function step() {
        attempts++;
        if (attempts > 14) throw new Error('Foto tidak dapat dikompres cukup kecil. Coba foto lain.');
        return toBlob(canvas, outType, q).then(function (b) {
          if (!b || b.type !== outType) {
            if (outType === 'image/webp') {      // browser tidak mendukung WebP -> JPEG
              outType = 'image/jpeg';
              canvas = render();
              return step();
            }
            throw new Error('Browser gagal memproses foto. Coba browser lain atau foto lain.');
          }
          blob = b;
          if (b.size <= cfg.targetBytes) return null;
          if (q - 0.1 >= cfg.minQuality - 0.001) {          // turunkan kualitas bertahap
            q = Math.round((q - 0.1) * 100) / 100;
          } else {                                          // lalu perkecil dimensi
            scale *= 0.85;
            canvas = render();
          }
          return step();
        });
      }

      return step().then(function () {
        decoded.release();
        if (blob.size > cfg.hardBytes) throw new Error('Hasil kompresi masih terlalu besar. Coba foto lain.');
        return {
          blob: blob,
          mime: outType,
          ext: outType === 'image/webp' ? 'webp' : 'jpg',
          width: canvasW,
          height: canvasH,
          quality: q,
          originalSize: file.size,
          originalMime: mime,
          size: blob.size
        };
      });
    }).catch(function (err) {
      if (decoded && decoded.release) decoded.release();
      throw err;
    });
  }

  /* ---------- Upload dengan progres (XHR) ---------- */
  function friendlyUploadError(status, msg) {
    if (status === 401 || status === 403) return 'Tidak diizinkan mengunggah. Masuk ulang lalu coba lagi.';
    if (status === 409) return 'Nama file bentrok. Coba lagi.';
    if (status === 413) return 'File ditolak server karena terlalu besar.';
    if (status === 415 || /mime/i.test(msg || '')) return 'Tipe file ditolak server. Gunakan JPG, PNG, atau WebP.';
    return 'Upload gagal' + (msg ? ': ' + msg : ' (kode ' + status + ')') + '. Coba lagi.';
  }

  /* handle.abort() membatalkan upload yang sedang berjalan */
  function uploadBlob(sb, bucket, path, blob, opts) {
    opts = opts || {};

    return sb.auth.getSession().then(function (r) {
      var token = r && r.data && r.data.session && r.data.session.access_token;
      if (!token) throw new Error('Sesi berakhir. Silakan masuk kembali.');

      if (!sb.supabaseUrl || !sb.supabaseKey) {
        // cadangan tanpa progres
        return sb.storage.from(bucket).upload(path, blob, { contentType: blob.type, upsert: false })
          .then(function (res) { if (res.error) throw res.error; });
      }

      return new Promise(function (resolve, reject) {
        var xhr = new XMLHttpRequest();
        var url = sb.supabaseUrl.replace(/\/$/, '') + '/storage/v1/object/' + bucket + '/' +
          path.split('/').map(encodeURIComponent).join('/');

        xhr.open('POST', url);
        xhr.timeout = 180000;
        xhr.setRequestHeader('Authorization', 'Bearer ' + token);
        xhr.setRequestHeader('apikey', sb.supabaseKey);
        xhr.setRequestHeader('x-upsert', 'false');   // tidak pernah menimpa file lain

        xhr.upload.onprogress = function (e) {
          if (e.lengthComputable && opts.onProgress) opts.onProgress(e.loaded / e.total);
        };
        xhr.onload = function () {
          if (xhr.status >= 200 && xhr.status < 300) return resolve();
          var msg = '';
          try { msg = JSON.parse(xhr.responseText).message || ''; } catch (e) { /* abaikan */ }
          reject(new Error(friendlyUploadError(xhr.status, msg)));
        };
        xhr.onerror = function () { reject(new Error('Koneksi terputus saat mengunggah. Periksa jaringan lalu coba lagi.')); };
        xhr.ontimeout = function () { reject(new Error('Upload terlalu lama. Periksa jaringan lalu coba lagi.')); };
        xhr.onabort = function () { var e = new Error('Upload dibatalkan.'); e.name = 'AbortError'; reject(e); };

        if (opts.handle) opts.handle.abort = function () { xhr.abort(); };

        var fd = new FormData();
        fd.append('cacheControl', '3600');
        fd.append('', blob);
        xhr.send(fd);
      });
    });
  }

  function uniqueName(ext) {
    var rand = '';
    try {
      var a = new Uint8Array(6); global.crypto.getRandomValues(a);
      rand = Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    } catch (e) { rand = Math.random().toString(36).slice(2, 14); }
    return Date.now() + '-' + rand + '.' + ext;
  }

  /* URL publik -> object path (hanya bila memang berasal dari bucket tsb) */
  function pathFromPublicUrl(url, bucket) {
    if (!url) return null;
    var marker = '/storage/v1/object/public/' + bucket + '/';
    var i = String(url).indexOf(marker);
    if (i < 0) return null;
    var p = String(url).slice(i + marker.length).split('?')[0];
    try { return decodeURIComponent(p); } catch (e) { return null; }
  }

  /* ---------- Komponen UI ---------- */
  var seq = 0;

  function create(opts) {
    var uid = 'pmup' + (++seq);
    var mount = opts.mount;
    var st = {
      phase: 'idle',        // idle | compressing | ready | uploading | error
      file: null, result: null, previewUrl: null,
      currentUrl: opts.currentUrl || null,
      removed: false, uploaded: null, error: '', progress: 0,
      handle: {}, token: 0, retry: null, destroyed: false
    };
    var coarse = false;
    try { coarse = global.matchMedia && global.matchMedia('(pointer: coarse)').matches; } catch (e) { /* abaikan */ }

    mount.innerHTML =
      '<div class="pm-up" id="' + uid + '">' +
        '<div class="pm-up-drop" tabindex="0" role="button" aria-label="Pilih atau tarik foto ke sini" data-up="drop">' +
          '<div class="pm-up-icon" aria-hidden="true">&#128247;</div>' +
          '<div><strong>Tarik foto ke sini</strong> atau pilih dari perangkat</div>' +
          '<div class="pm-up-actions">' +
            '<button type="button" class="btn btn-outline btn-sm" data-up="pick">Pilih dari galeri</button>' +
            (coarse ? '<button type="button" class="btn btn-outline btn-sm" data-up="camera">Ambil foto</button>' : '') +
          '</div>' +
          '<div class="pm-up-hint">' + esc(opts.hint || 'JPG, PNG, atau WebP. Ukuran asli bebas; foto dikompres otomatis.') + '</div>' +
        '</div>' +
        '<div class="pm-up-preview" hidden>' +
          '<img alt="Pratinjau foto" data-up="img">' +
          '<div class="pm-up-meta" data-up="meta"></div>' +
          '<div class="pm-up-actions">' +
            '<button type="button" class="btn btn-outline btn-sm" data-up="change">Ganti foto</button>' +
            '<button type="button" class="btn btn-outline btn-sm" data-up="remove">Hapus foto</button>' +
          '</div>' +
        '</div>' +
        '<div class="pm-up-status" role="status" aria-live="polite" hidden>' +
          '<div data-up="msg"></div>' +
          '<progress max="100" value="0" data-up="bar" hidden></progress>' +
          '<div class="pm-up-actions">' +
            '<button type="button" class="btn btn-outline btn-sm" data-up="cancel" hidden>Batal</button>' +
            '<button type="button" class="btn btn-primary btn-sm" data-up="retry" hidden>Coba lagi</button>' +
          '</div>' +
        '</div>' +
        '<input type="file" id="' + uid + '-g" accept="image/jpeg,image/png,image/webp" hidden>' +
        '<input type="file" id="' + uid + '-c" accept="image/jpeg,image/png,image/webp" capture="environment" hidden>' +
      '</div>';

    var root = mount.querySelector('#' + uid);
    function q(name) { return root.querySelector('[data-up="' + name + '"]'); }
    var drop = q('drop'), preview = root.querySelector('.pm-up-preview'), statusBox = root.querySelector('.pm-up-status');
    var img = q('img'), meta = q('meta'), msg = q('msg'), bar = q('bar');
    var gal = root.querySelector('#' + uid + '-g'), cam = root.querySelector('#' + uid + '-c');

    function cleanupUploaded() {
      var u = st.uploaded, c = st.ctx;
      st.uploaded = null;
      if (u && c) {
        c.sb.storage.from(c.bucket).remove([u.path]).then(function () {}, function () {});
      }
    }

    function revoke() {
      if (st.previewUrl) { URL.revokeObjectURL(st.previewUrl); st.previewUrl = null; }
    }

    function paint() {
      if (st.destroyed) return;
      var hasNew = !!st.result;
      var showCurrent = !hasNew && st.currentUrl && !st.removed;

      drop.hidden = hasNew || showCurrent;
      preview.hidden = !(hasNew || showCurrent);

      if (hasNew) {
        img.src = st.previewUrl;
        var r = st.result;
        var saved = r.originalSize > 0 ? Math.max(0, Math.round((1 - r.size / r.originalSize) * 100)) : 0;
        meta.innerHTML =
          'Ukuran asli: <b>' + fmtSize(r.originalSize) + '</b><br>' +
          'Setelah kompresi: <b>' + fmtSize(r.size) + '</b> (' + r.width + '&times;' + r.height + ' px, ' +
          (r.ext === 'webp' ? 'WebP' : 'JPEG') + (saved ? ', hemat ' + saved + '%' : '') + ')';
      } else if (showCurrent) {
        img.src = st.currentUrl;
        meta.innerHTML = 'Foto saat ini. Pilih "Ganti foto" untuk menggantinya.';
      }

      statusBox.hidden = st.phase === 'idle' || st.phase === 'ready' && !st.uploaded;
      msg.textContent = '';
      bar.hidden = true;
      q('cancel').hidden = true;
      q('retry').hidden = true;
      statusBox.className = 'pm-up-status';

      if (st.phase === 'compressing') {
        statusBox.hidden = false;
        msg.textContent = st.progressText || 'Mengompres foto...';
        bar.hidden = false; bar.removeAttribute('value');
      } else if (st.phase === 'uploading') {
        statusBox.hidden = false;
        msg.textContent = 'Mengunggah... ' + Math.round(st.progress * 100) + '%';
        bar.hidden = false; bar.value = Math.round(st.progress * 100);
        q('cancel').hidden = false;
      } else if (st.phase === 'error') {
        statusBox.hidden = false;
        statusBox.className = 'pm-up-status pm-up-error';
        msg.textContent = st.error;
        if (st.retry) q('retry').hidden = false;
      } else if (st.uploaded) {
        statusBox.hidden = false;
        msg.textContent = 'Foto terunggah.';
      }
    }

    function setError(text, retry) { st.phase = 'error'; st.error = text; st.retry = retry || null; paint(); if (opts.onChange) opts.onChange(); }

    function discardSelection() {
      st.token++;
      revoke(); cleanupUploaded();
      st.file = null; st.result = null;
      if (st.phase !== 'uploading') st.phase = 'idle';
      st.error = ''; st.retry = null;
    }

    function pick(file) {
      if (!file || st.destroyed) return;
      var my = ++st.token;
      st.phase = 'compressing'; st.progressText = 'Membaca foto...'; st.error = '';
      st.removed = false; cleanupUploaded();
      revoke(); st.result = null; st.file = file;
      paint();

      compress(file, function (t) { st.progressText = t; if (my === st.token) paint(); }).then(function (res) {
        if (my !== st.token || st.destroyed) return;
        st.result = res;
        st.previewUrl = URL.createObjectURL(res.blob);
        st.phase = 'ready';
        paint();
        if (opts.onChange) opts.onChange();
      }).catch(function (err) {
        if (my !== st.token || st.destroyed) return;
        st.file = null;
        setError(err && err.message ? err.message : 'Foto gagal diproses.', null);
      });
    }

    function open(input) { input.value = ''; input.click(); }

    q('pick').onclick = function (e) { e.stopPropagation(); open(gal); };
    if (q('camera')) q('camera').onclick = function (e) { e.stopPropagation(); open(cam); };
    q('change').onclick = function () { open(gal); };
    drop.onclick = function () { open(gal); };
    drop.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(gal); } };
    gal.onchange = function () { pick(gal.files && gal.files[0]); };
    cam.onchange = function () { pick(cam.files && cam.files[0]); };

    ['dragenter', 'dragover'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('pm-up-over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('pm-up-over'); });
    });
    drop.addEventListener('drop', function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) pick(f);
    });

    q('remove').onclick = function () {
      discardSelection();
      if (st.currentUrl) st.removed = true;   // foto lama baru dihapus saat form disimpan
      st.phase = 'idle'; paint();
      if (opts.onChange) opts.onChange();
    };
    q('cancel').onclick = function () { if (st.handle.abort) st.handle.abort(); };
    q('retry').onclick = function () { if (st.retry) st.retry(); };

    var api = {
      isBusy: function () { return st.phase === 'compressing' || st.phase === 'uploading'; },
      hasNewFile: function () { return !!st.result; },
      isRemoved: function () { return st.removed && !st.result; },
      hasAny: function () { return !!st.result || (!!st.currentUrl && !st.removed); },
      isCompressing: function () { return st.phase === 'compressing'; },

      /* Unggah hasil kompresi. Mengembalikan {url,path} atau null bila tidak ada foto baru.
         Jika sudah pernah terunggah (mis. simpan data gagal lalu dicoba ulang) dipakai ulang. */
      upload: function (sb, bucket, folder, userId) {
        if (!st.result) return Promise.resolve(null);
        if (st.uploaded) return Promise.resolve(st.uploaded);
        if (st.phase === 'uploading') return Promise.reject(new Error('Upload sedang berjalan.'));

        var path = userId + '/' + folder + '/' + uniqueName(st.result.ext);
        st.ctx = { sb: sb, bucket: bucket };
        st.phase = 'uploading'; st.progress = 0; st.handle = {}; paint();

        function run() {
          st.phase = 'uploading'; st.progress = 0; st.handle = {}; paint();
          return uploadBlob(sb, bucket, path, st.result.blob, {
            handle: st.handle,
            onProgress: function (p) { st.progress = p; paint(); }
          }).then(function () {
            var pub = sb.storage.from(bucket).getPublicUrl(path);
            if (!pub.data || !pub.data.publicUrl) throw new Error('URL foto gagal dibuat.');
            st.uploaded = { url: pub.data.publicUrl, path: path };
            st.phase = 'ready'; st.retry = null; paint();
            return st.uploaded;
          }).catch(function (err) {
            var aborted = err && err.name === 'AbortError';
            setError(aborted ? 'Upload dibatalkan. Tekan "Coba lagi" atau simpan ulang.' : err.message,
              function () { run().then(function () { if (opts.onChange) opts.onChange(); }, function () {}); });
            throw err;
          });
        }
        return run();
      },

      /* Hapus file yang baru diunggah tetapi data gagal disimpan */
      discardUploaded: function (sb, bucket) {
        var u = st.uploaded;
        if (!u) return Promise.resolve();
        st.uploaded = null; paint();
        return sb.storage.from(bucket).remove([u.path]).then(function (r) {
          if (r && r.error) console.warn('[NGEBEL Upload] cleanup gagal:', r.error.message);
        }, function (e) { console.warn('[NGEBEL Upload] cleanup gagal:', e); });
      },

      cancel: function () { if (st.handle.abort) st.handle.abort(); },

      destroy: function () {
        st.destroyed = true; st.token++;
        if (st.handle.abort) st.handle.abort();
        revoke();
        mount.innerHTML = '';
      }
    };

    paint();
    return api;
  }

  global.NgebelUpload = {
    CFG: CFG,
    compress: compress,
    uploadBlob: uploadBlob,
    create: create,
    fmtSize: fmtSize,
    sniff: sniff,
    jpegInfo: jpegInfo,
    orientationMatrix: orientationMatrix,
    uniqueName: uniqueName,
    pathFromPublicUrl: pathFromPublicUrl
  };
})(window);

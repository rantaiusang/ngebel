/* =========================================================
   NGEBEL SHARED RUNTIME
   Navigation, Supabase Client, Utilities, Ads Renderer
   ========================================================= */

(function () {
  'use strict';

  /* =======================================================
     CONFIGURATION
     ======================================================= */

  var CFG = {
    url: 'https://renfwkjadjokdsruwrgo.supabase.co',
    anon: 'sb_publishable_2sCeF_pYZTIV_RO0lFOzOQ_3J89t7NM'
  };

  var N = (window.NGEBEL = window.NGEBEL || {});

  /* =======================================================
     SUPABASE CLIENT
     Satu instance untuk seluruh halaman NGEBEL
     ======================================================= */

  N.sb = function () {
    if (N._sb) {
      return N._sb;
    }

    if (!window.supabase) {
      throw new Error('Supabase SDK belum dimuat.');
    }

    N._sb = window.supabase.createClient(
      CFG.url,
      CFG.anon,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: 'pkce'
        },
        global: {
          /* keepalive: hitungan klik iklan tetap terkirim walau halaman langsung berpindah */
          fetch: function (input, init) {
            if (String(input).indexOf('/rpc/track_ad_event') !== -1) {
              init = Object.assign({}, init, { keepalive: true });
            }
            return window.fetch(input, init);
          }
        }
      }
    );

    return N._sb;
  };

  /* =======================================================
     STORAGE
     ======================================================= */

  N.storageUrl = function (bucket, path) {
    if (!bucket || !path) return '';

    return (
      CFG.url +
      '/storage/v1/object/public/' +
      encodeURIComponent(bucket) +
      '/' +
      String(path)
        .split('/')
        .map(encodeURIComponent)
        .join('/')
    );
  };

  /* =======================================================
     UTILITIES
     ======================================================= */

  var ESC = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  N.esc = function (value) {
    return String(value == null ? '' : value).replace(
      /[&<>"']/g,
      function (char) {
        return ESC[char];
      }
    );
  };

  N.safeUrl = function (url) {
    return /^https?:\/\//i.test(url || '') ? url : '';
  };

  N.rupiah = function (number) {
    return 'Rp' + Number(number || 0).toLocaleString('id-ID');
  };

  N.categories = {
    'penginapan': 'Penginapan',
    'restoran': 'Restoran',
    'kuliner': 'Kuliner',
    'kafe-warung': 'Kafe dan warung',
    'oleh-oleh': 'Oleh-oleh',
    'kolang-kaling-aren': 'Kolang-Kaling & Olahan Aren',
    'produk-umkm': 'Produk UMKM',
    'jasa-wisata': 'Jasa wisata',
    'aktivitas-wisata': 'Aktivitas wisata'
  };

  /* N.categories di atas adalah DAFTAR LAMA (hardcode). Sekarang hanya dipakai sebagai
     cadangan label untuk usaha lama yang slug kategorinya belum ada di business_categories.
     Sumber kategori yang sebenarnya: tabel public.business_categories (N.loadCategories). */

  var CAT_COLS = 'id,name,slug,is_active,display_order';
  var catState = { rows: null, map: {}, pending: null };

  function humanizeSlug(slug) {
    var s = String(slug == null ? '' : slug).trim().replace(/[-_]+/g, ' ');
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  }

  /* Memuat kategori AKTIF, urut display_order. Tidak pernah reject:
     { ok:true, rows:[...] } atau { ok:false, rows:[], error:'pesan' }.
     Hanya hasil sukses yang di-cache; gagal boleh dicoba ulang (force tidak perlu). */
  N.loadCategories = function (force) {
    if (!force && catState.rows) return Promise.resolve({ ok: true, rows: catState.rows });
    if (catState.pending) return catState.pending;

    var p;
    try {
      p = N.sb().from('business_categories').select(CAT_COLS)
        .eq('is_active', true)
        .order('display_order', { ascending: true })
        .order('name', { ascending: true })
        .then(function (r) {
          if (r.error) return { ok: false, rows: [], error: r.error.message || 'Kategori tidak dapat dimuat.' };
          var rows = r.data || [];
          catState.rows = rows;
          catState.map = {};
          rows.forEach(function (c) { catState.map[c.slug] = c.name; });
          return { ok: true, rows: rows };
        });
    } catch (e) {
      p = Promise.resolve({ ok: false, rows: [], error: (e && e.message) || 'Kategori tidak dapat dimuat.' });
    }

    catState.pending = p.catch(function (e) {
      return { ok: false, rows: [], error: (e && e.message) || 'Kategori tidak dapat dimuat.' };
    }).then(function (res) { catState.pending = null; return res; });
    return catState.pending;
  };

  /* Label aman untuk slug apa pun: tabel kategori -> daftar lama -> slug yang dirapikan -> '' */
  N.categoryLabel = function (slug) {
    if (slug == null || String(slug).trim() === '') return '';
    if (Object.prototype.hasOwnProperty.call(catState.map, slug)) return catState.map[slug];
    if (Object.prototype.hasOwnProperty.call(N.categories, slug)) return N.categories[slug];
    return humanizeSlug(slug);
  };

  N.slugify = function (value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
  };

  /* =======================================================
     NAVIGATION
     Desktop dropdown + mobile menu
     ======================================================= */

  function initNav() {
    var toggle = document.getElementById('menuToggle');
    var nav = document.getElementById('siteNav');

    if (!toggle || !nav) return;

    toggle.addEventListener('click', function () {
      var isOpen = nav.classList.toggle('open');

      toggle.setAttribute('aria-expanded', String(isOpen));
      toggle.textContent = isOpen ? '\u2715' : '\u2630';
    });

    nav.querySelectorAll('.nav-drop > button').forEach(function (button) {
      button.addEventListener('click', function (event) {
        event.stopPropagation();

        var dropdown = button.parentElement;
        var isOpen = !dropdown.classList.contains('open');

        nav.querySelectorAll('.nav-drop.open').forEach(function (item) {
          item.classList.remove('open');

          var first = item.firstElementChild;

          if (first) {
            first.setAttribute('aria-expanded', 'false');
          }
        });

        dropdown.classList.toggle('open', isOpen);

        button.setAttribute('aria-expanded', String(isOpen));
      });
    });

    document.addEventListener('click', function (event) {
      if (!nav.contains(event.target)) {
        nav.querySelectorAll('.nav-drop.open').forEach(function (item) {
          item.classList.remove('open');

          var first = item.firstElementChild;

          if (first) {
            first.setAttribute('aria-expanded', 'false');
          }
        });
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;

      nav.querySelectorAll('.nav-drop.open').forEach(function (item) {
        item.classList.remove('open');

        var first = item.firstElementChild;

        if (first) {
          first.setAttribute('aria-expanded', 'false');
          first.focus();
        }
      });

      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.textContent = '\u2630';
    });
  }

  /* =======================================================
     ADVERTISEMENT TRACKING
     ======================================================= */

  var seen = {};
  var lastClick = {};

  function track(campaignId, eventType) {
    if (!campaignId) return;

    /* Klik beruntun pada iklan yang sama dalam 30 detik hanya dihitung sekali (mengurangi penghitungan ganda tidak sengaja;
       bukan pengganti pembatasan di sisi database). */
    if (eventType === 'click') {
      var now = Date.now();
      if (lastClick[campaignId] && now - lastClick[campaignId] < 30000) return;
      lastClick[campaignId] = now;
    }

    try {
      N.sb()
        .rpc('track_ad_event', {
          p_campaign: campaignId,
          p_type: eventType
        })
        .then(
          function (result) {
            /* supabase-js tidak me-reject: galat database ada di result.error */
            if (result && result.error) {
              console.warn('[NGEBEL Ads Tracking]', result.error);
            }
          },
          function (error) {
            console.warn('[NGEBEL Ads Tracking]', error);
          }
        );
    } catch (error) {
      console.warn('[NGEBEL Ads Tracking]', error);
    }
  }

  N.trackAd = track;

  /* =======================================================
     FETCH ACTIVE ADS
     ======================================================= */

  N.fetchAds = function (slot, category, limit) {
    return N.sb()
      .rpc('get_active_ads', {
        p_slot: slot,
        p_category: category || null,
        p_limit: limit || 3
      })
      .then(function (result) {
        if (result.error) {
          throw result.error;
        }

        return result.data || [];
      });
  };

  /* =======================================================
     ADVERTISEMENT CARD
     ======================================================= */

  N.adCard = function (ad) {
    var targetUrl = N.safeUrl(ad.target_url);

    var href = targetUrl ||
      (
        ad.business_slug
          ? 'bisnis-detail.html?slug=' + encodeURIComponent(ad.business_slug)
          : 'bisnis.html'
      );

    var external = targetUrl
      ? ' target="_blank" rel="noopener sponsored"'
      : '';

    var imageUrl = N.safeUrl(ad.image_url);

    return (
      '<a class="card sponsor-card"' +
      ' data-ad="' + N.esc(ad.id || ad.campaign_id) + '"' +
      ' href="' + N.esc(href) + '"' +
      external +
      '>' +

        '<img' +
        ' src="' + N.esc(imageUrl) + '"' +
        ' alt="' + N.esc(ad.title || 'Promosi NGEBEL') + '"' +
        ' loading="lazy"' +
        ' width="120"' +
        ' height="100"' +
        '>' +

        '<div>' +

          '<span class="badge badge-sponsor">' +
            'Promosi' +
          '</span>' +

          (
            ad.is_verified
              ? ' <span class="badge badge-verified">Terverifikasi</span>'
              : ''
          ) +

          '<h3>' +
            N.esc(ad.title) +
          '</h3>' +

          '<p>' +
            N.esc(ad.tagline || ad.description || ad.business_name) +
          '</p>' +

        '</div>' +

      '</a>'
    );
  };

  /* get_active_ads tidak mengembalikan slug usaha: ambil untuk iklan tanpa target_url.
     Gagal mengambil slug tidak menyembunyikan iklan (tautan jatuh ke direktori usaha). */
  function withSlugs(ads) {
    var ids = ads
      .filter(function (ad) {
        return ad.business_id && !ad.business_slug && !N.safeUrl(ad.target_url);
      })
      .map(function (ad) { return ad.business_id; });

    if (!ids.length) return Promise.resolve(ads);

    return N.sb()
      .from('business_profiles')
      .select('id,slug')
      .in('id', ids)
      .eq('status', 'published')
      .then(function (result) {
        if (result.error) throw result.error;

        var slugs = {};
        (result.data || []).forEach(function (b) { slugs[b.id] = b.slug; });

        ads.forEach(function (ad) {
          if (!ad.business_slug) ad.business_slug = slugs[ad.business_id] || '';
        });

        return ads;
      })
      .catch(function (error) {
        console.warn('[NGEBEL Ads] slug usaha tidak dapat dimuat:', error);
        return ads;
      });
  }

  /* =======================================================
     MOUNT ADS
     Render iklan aktif ke container
     ======================================================= */

  N.mountAds = function (element, slot, options) {
    options = options || {};

    if (!element) {
      return Promise.resolve([]);
    }

    var wrapper = options.hideTarget || element;

    wrapper.hidden = true;

    return N.fetchAds(
      slot,
      options.category,
      options.limit
    )
      .then(withSlugs)
      .then(function (ads) {
        if (!ads.length) {
          element.innerHTML = '';
          return [];
        }

        element.innerHTML = ads
          .map(N.adCard)
          .join('');

        wrapper.hidden = false;

        /* Impression tracking */

        if ('IntersectionObserver' in window) {
          var observer = new IntersectionObserver(
            function (entries) {
              entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;

                var id = entry.target.getAttribute('data-ad');

                if (id && !seen[id]) {
                  seen[id] = 1;

                  track(id, 'impression');

                  observer.unobserve(entry.target);
                }
              });
            },
            {
              threshold: 0.5
            }
          );

          element.querySelectorAll('[data-ad]').forEach(function (card) {
            observer.observe(card);
          });
        }

        /* Click tracking */

        element.querySelectorAll('[data-ad]').forEach(function (card) {
          card.addEventListener('click', function () {
            track(
              card.getAttribute('data-ad'),
              'click'
            );
          });
        });

        return ads;
      })
      .catch(function (error) {
        console.warn('[NGEBEL Ads]', error);

        wrapper.hidden = true;
        element.innerHTML = '';

        return [];
      });
  };

  /* =======================================================
     AUTH: sesi Supabase bersama, tujuan login, menu profil
     Satu klien (N.sb) dan satu kunci sesi untuk seluruh halaman.
     ======================================================= */

  /* Tujuan setelah login hanya boleh halaman internal NGEBEL (satu folder, berakhiran .html).
     Mengembalikan string relatif seperti 'bisnis-detail.html?slug=x', atau '' bila tidak aman. */
  N.safeNext = function (raw) {
    if (raw == null) return '';
    var s = String(raw).trim();
    if (!s || s.length > 2000 || /[\u0000-\u001f\\]/.test(s)) return '';

    var u;
    try { u = new URL(s, window.location.href); } catch (e) { return ''; }

    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    if (u.origin !== window.location.origin) return '';

    var name = u.pathname.replace(/^\//, '');
    if (name === '') name = 'index.html';
    if (!/^[A-Za-z0-9._-]+\.html$/.test(name)) return '';
    if (/^login\.html$/i.test(name)) return '';

    return name + u.search + u.hash;
  };

  N.loginUrl = function (next) {
    var n = N.safeNext(next);
    return 'login.html' + (n ? '?next=' + encodeURIComponent(n) : '');
  };

  /* Status login terakhir yang diketahui (sinkron); ready=false sampai sesi pertama dibaca. */
  N.authState = { ready: false, session: null };

  var authCbs = [];
  var authWatching = false;

  function setAuth(session) {
    N.authState.ready = true;
    N.authState.session = session || null;
    authCbs.slice().forEach(function (cb) {
      try { cb(N.authState.session); } catch (e) { console.warn('[NGEBEL Auth]', e); }
    });
  }

  /* Daftarkan pendengar perubahan login. Tidak pernah melempar galat. */
  N.watchAuth = function (cb) {
    if (typeof cb === 'function') {
      authCbs.push(cb);
      if (N.authState.ready) {
        try { cb(N.authState.session); } catch (e) { console.warn('[NGEBEL Auth]', e); }
      }
    }
    if (authWatching) return;
    authWatching = true;

    try {
      var sb = N.sb();
      sb.auth.onAuthStateChange(function (event, session) {
        /* Jangan memanggil Supabase di dalam callback ini secara sinkron */
        setTimeout(function () { setAuth(session); }, 0);
      });
      sb.auth.getSession().then(
        function (r) { setAuth(r && r.data ? r.data.session : null); },
        function () { setAuth(null); }
      );
    } catch (e) {
      console.warn('[NGEBEL Auth]', e);
      setAuth(null);
    }
  };

  N.getSession = function () {
    try {
      return N.sb().auth.getSession().then(
        function (r) { return (r && r.data && r.data.session) || null; },
        function () { return null; }
      );
    } catch (e) {
      return Promise.resolve(null);
    }
  };

  /* Pastikan pengguna login. Belum login: arahkan ke login.html membawa halaman ini
     (termasuk query slug) sebagai tujuan, lalu resolve null. */
  N.requireLogin = function () {
    return N.getSession().then(function (session) {
      if (session) return session;
      window.location.replace(
        N.loginUrl(window.location.pathname.split('/').pop() + window.location.search + window.location.hash)
      );
      return null;
    });
  };

  /* =======================================================
     PROFIL BERSAMA (index.html dan portal-mitra.html)
     Sumber nama pribadi: public.profiles.full_name (id = auth.uid()).
     Email: sesi Supabase Auth. Nama usaha: business_profiles.business_name (bukan di sini).
     Tidak ada salinan nama yang disimpan di browser; selalu dibaca dari Supabase.
     ======================================================= */
  var PROFILE_COLS = 'id,full_name,phone,full_name_last_changed_at';
  N.PROFILE_NAME_PLACEHOLDER = 'Lengkapi nama profil';

  /* Ambil profil milik pengguna yang sedang login. Tidak pernah reject:
     { ok:true, row:{...}|null } atau { ok:false, error }. */
  N.fetchProfile = function (uid) {
    if (!uid) return Promise.resolve({ ok: false, error: new Error('Pengguna belum login.') });
    try {
      return N.sb().from('profiles').select(PROFILE_COLS).eq('id', uid).maybeSingle().then(
        function (r) { return r.error ? { ok: false, error: r.error } : { ok: true, row: r.data || null }; },
        function (e) { return { ok: false, error: e }; }
      );
    } catch (e) { return Promise.resolve({ ok: false, error: e }); }
  };

  /* Nama yang ditampilkan di seluruh halaman. Tidak memakai nama usaha maupun bagian email. */
  N.profileDisplayName = function (row) {
    var n = row && row.full_name ? String(row.full_name).trim() : '';
    return n || N.PROFILE_NAME_PLACEHOLDER;
  };

  /* Waktu server: offset dihitung dari header Date respons Supabase bila browser boleh membacanya;
     bila tidak, jam perangkat dipakai hanya untuk tampilan. Database tetap penentu akhir (trigger). */
  var clockOffset = null, clockPending = null;
  N.serverNow = function () {
    if (clockOffset !== null) return Promise.resolve(Date.now() + clockOffset);
    if (!clockPending) {
      clockPending = fetch(CFG.url + '/rest/v1/', { method: 'HEAD', headers: { apikey: CFG.anon }, cache: 'no-store' })
        .then(function (res) {
          var h = res.headers && res.headers.get('date');
          var t = h ? Date.parse(h) : NaN;
          clockOffset = isNaN(t) ? 0 : t - Date.now();
        })
        .catch(function () { clockOffset = 0; });
    }
    return clockPending.then(function () { return Date.now() + clockOffset; });
  };

  /* last_changed_at + interval '1 month' (kalender, tanggal dipotong ke akhir bulan seperti PostgreSQL, UTC). */
  N.addOneMonth = function (iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    var day = d.getUTCDate();
    var r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()));
    var last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
    r.setUTCDate(Math.min(day, last));
    return r;
  };

  /* { hasName, locked, unlockAt:Date|null } untuk satu baris profiles. */
  N.nameLock = function (row, nowMs) {
    var hasName = !!(row && row.full_name && String(row.full_name).trim());
    var unlock = row && row.full_name_last_changed_at ? N.addOneMonth(row.full_name_last_changed_at) : null;
    var locked = !!(hasName && unlock && (nowMs == null ? Date.now() : nowMs) < unlock.getTime());
    return { hasName: hasName, locked: locked, unlockAt: unlock };
  };

  N.formatDate = function (d) {
    return d ? d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  };

  /* Hanya satu panel header (profil / notifikasi) terbuka: pembuka memanggil N.panelOpened(nama). */
  N.panelOpened = function (name) {
    document.dispatchEvent(new CustomEvent('ngebel:panel-open', { detail: name }));
  };

  /* Menu & panel profil header. Markup ada di halaman (#pf); fungsi ini hanya mengikat perilaku.
     Sumber data: nama/telepon dari public.profiles (id = user.id), email dari sesi Supabase Auth.
     Simpan: hanya baris milik pengguna aktif (id = user.id); RLS yang sudah ada tetap berlaku. */
  N.initProfileMenu = function () {
    var root = document.getElementById('pf');
    if (!root || root.getAttribute('data-ready')) return;
    root.setAttribute('data-ready', '1');

    var $ = function (id) { return document.getElementById(id); };
    var btn = $('pfBtn'), menu = $('pfMenu');
    var vLoad = $('pfLoad'), vOut = $('pfOut'), vIn = $('pfIn');
    var eNm = $('pfNm'), dot = $('pfDot'), outBtn = $('pfOutBtn');
    var form = $('pfForm'), inName = $('pfFullName'), inPhone = $('pfPhoneIn'), inMail = $('pfEmail');
    var saveBtn = $('pfSave'), saveTxt = $('pfSaveTxt'), status = $('pfStatus');
    var sumNm = $('pfSumNm'), sumMail = $('pfSumMail'), setBtn = $('pfSet'), nameNote = $('pfNameNote');
    if (!btn || !menu || !form) return;

    var LOCK_MSG = 'Nama profil belum dapat diubah. Silakan tunggu hingga masa penguncian berakhir.';
    var profile = { uid: null, row: null, loaded: false, loadError: false };
    var curSession = null, dirty = false, saving = false, statusTimer = null, loadSeq = 0, closeTimer = 0, nowMs = Date.now();

    function isOpen() { return menu.classList.contains('open'); }

    function showSettings(on) {
      form.hidden = !on;
      if (setBtn) {
        setBtn.setAttribute('aria-expanded', String(on));
        setBtn.textContent = on ? 'Tutup pengaturan' : 'Pengaturan Profil';
      }
    }

    function setOpen(open) {
      clearTimeout(closeTimer);
      if (open) {
        N.panelOpened('profile');
        menu.hidden = false;
        void menu.offsetWidth;            /* paksa reflow agar transisi berjalan */
        menu.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
        if (curSession) { dirty = false; fill(); refresh(); }
      } else {
        menu.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
        setStatus('', '');
        closeTimer = setTimeout(function () { menu.hidden = true; showSettings(false); }, 230);
      }
    }
    function close() { if (isOpen()) setOpen(false); }

    btn.addEventListener('click', function (e) { e.stopPropagation(); setOpen(!isOpen()); });
    document.addEventListener('click', function (e) { if (isOpen() && !root.contains(e.target)) close(); });
    /* Tautan, tombol tutup, dan Keluar menutup panel; Simpan dan Pengaturan tidak. */
    menu.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('a,[data-pf-x],#pfOutBtn') : null;
      if (t) close();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) { close(); btn.focus(); }
    });
    document.addEventListener('ngebel:panel-open', function (e) { if (e.detail !== 'profile') close(); });
    if (setBtn) setBtn.addEventListener('click', function () { showSettings(form.hidden); });
    form.addEventListener('input', function () { dirty = true; });

    function email() { return (curSession && curSession.user && curSession.user.email) || ''; }
    function lock() { return N.nameLock(profile.row, nowMs); }

    function setStatus(text, kind) {
      clearTimeout(statusTimer);
      status.textContent = text;
      status.className = 'pf-status' + (kind ? ' ' + kind : '');
      status.hidden = !text;
      if (text && kind === 'ok') statusTimer = setTimeout(function () { setStatus('', ''); }, 6000);
    }

    function fill() {
      var row = profile.row || {};
      inName.value = String(row.full_name || '').trim();   /* kosong bila belum diisi; tidak pernah diisi nama usaha/email */
      inPhone.value = String(row.phone || '').trim();
      inMail.value = email();
      var lk = lock();
      if (lk.locked) {
        nameNote.textContent = 'Nama profil sedang dikunci. Dapat diubah kembali pada ' + N.formatDate(lk.unlockAt) + '.';
      } else if (lk.hasName) {
        nameNote.textContent = 'Nama dapat diubah sekarang. Setelah disimpan, nama terkunci selama satu bulan.';
      } else {
        nameNote.textContent = 'Nama belum diisi. Setelah disimpan, nama terkunci selama satu bulan.';
      }
      nameNote.className = 'pf-note' + (lk.locked ? ' lock' : '');
      nameNote.hidden = !profile.loaded;
    }

    function lockForm() {
      var off = saving || !profile.loaded;
      var locked = lock().locked;
      inName.disabled = off || locked;
      inName.classList.toggle('pf-ro', locked);
      inPhone.disabled = off;
      saveBtn.disabled = off;
    }

    function paint() {
      var n = N.profileDisplayName(profile.row);
      eNm.textContent = n;
      if (sumNm) sumNm.textContent = n;
      if (sumMail) sumMail.textContent = email();
      btn.setAttribute('aria-label', 'Profil saya: ' + n);
      if (!dirty) fill();
      lockForm();
    }

    function show(which) {
      vLoad.hidden = which !== 'load';
      vOut.hidden = which !== 'out';
      vIn.hidden = which !== 'in';
      dot.hidden = which !== 'in';
      eNm.hidden = which !== 'in';
      if (which !== 'in') btn.setAttribute('aria-label', 'Masuk atau daftar');
    }

    /* Ambil ulang dari Supabase (profil milik pengguna ini saja) dan perbarui semua tampilan. */
    function refresh() {
      var uid = profile.uid, my = ++loadSeq;
      if (!uid) return Promise.resolve();
      return Promise.all([N.fetchProfile(uid), N.serverNow()]).then(function (r) {
        if (my !== loadSeq || profile.uid !== uid) return;
        nowMs = r[1];
        if (r[0].ok) { profile.row = r[0].row; profile.loaded = true; profile.loadError = false; }
        else {
          console.warn('[NGEBEL Profil]', r[0].error && r[0].error.message);
          profile.loadError = true;
          if (!profile.loaded) setStatus('Profil belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.', 'err');
        }
        paint();
        document.dispatchEvent(new CustomEvent('ngebel:profile-updated', { detail: { row: profile.row } }));
        if (profile.loaded && location.hash === '#profil' && !profile.hashDone) {
          profile.hashDone = true; setOpen(true); showSettings(true);
        }
      });
    }

    function loadProfile(session) {
      var uid = session.user.id;
      curSession = session;
      if (profile.uid === uid) { paint(); return; }
      profile = { uid: uid, row: null, loaded: false, loadError: false };
      dirty = false;
      paint();
      refresh();
    }

    function render(session) {
      if (!session || !session.user) {
        loadSeq++;
        curSession = null;
        profile = { uid: null, row: null, loaded: false, loadError: false };
        dirty = false;
        show('out');
        return;
      }
      show('in');
      loadProfile(session);
    }

    function friendlyError(err) {
      var m = String((err && (err.message || err)) || '');
      if (err && (err.code === '42501' || /row-level security|permission denied|jwt/i.test(m))) {
        return 'Anda tidak memiliki izin untuk menyimpan profil ini. Coba masuk ulang.';
      }
      if (err && err.code === '23505') return 'Profil sudah ada tetapi tidak dapat diperbarui. Muat ulang halaman lalu coba lagi.';
      if (/failed to fetch|network|load failed/i.test(m)) return 'Koneksi bermasalah. Periksa internet lalu coba lagi.';
      return 'Profil belum dapat disimpan. Coba lagi beberapa saat.';
    }

    /* Update baris milik sendiri. Bila baris belum ada, buat satu baris dengan id = user.id.
       full_name hanya dikirim bila memang berubah (agar trigger penguncian nama tidak terpicu oleh perubahan HP). */
    function writeOwn(sb, uid, fields) {
      function attempt(ph) {
        var row = Object.assign({}, fields, { phone: ph });
        return sb.from('profiles').update(row).eq('id', uid).select(PROFILE_COLS).then(function (r) {
          if (r.error || (r.data && r.data.length)) return r;
          return sb.from('profiles').insert(Object.assign({ id: uid }, row)).select(PROFILE_COLS);
        });
      }
      return attempt(fields.phone === undefined ? null : fields.phone).then(function (r) {
        if (r.error && r.error.code === '23502' && fields.phone === null) return attempt('');
        return r;
      });
    }

    function save() {
      if (saving || !profile.loaded) return;
      var lk = lock();
      var name = inName.value.trim();
      var phone = inPhone.value.trim();
      var oldName = String((profile.row && profile.row.full_name) || '').trim();
      var oldPhone = String((profile.row && profile.row.phone) || '').trim();
      var nameChanged = !lk.locked && name !== oldName;

      if (!lk.locked) {
        if (!name) { setStatus('Nama wajib diisi.', 'err'); inName.focus(); return; }
        if (name.length > 100) { setStatus('Nama maksimal 100 karakter.', 'err'); inName.focus(); return; }
      }
      if (phone && !/^[0-9+()\s-]{6,20}$/.test(phone)) {
        setStatus('Nomor HP tidak valid. Gunakan angka, spasi, +, -, atau tanda kurung (6-20 karakter), atau kosongkan.', 'err');
        inPhone.focus();
        return;
      }
      if (!nameChanged && phone === oldPhone) { setStatus('Tidak ada perubahan untuk disimpan.', 'err'); return; }

      saving = true;
      saveBtn.classList.add('loading');
      saveTxt.textContent = 'Menyimpan\u2026';
      setStatus('', '');
      lockForm();

      function finish() {
        saving = false;
        saveBtn.classList.remove('loading');
        saveTxt.textContent = 'Simpan Perubahan';
        lockForm();
      }

      N.getSession().then(function (session) {
        if (!session || !session.user) {
          finish();
          setAuth(null);
          setStatus('Sesi login berakhir. Silakan masuk kembali.', 'err');
          return;
        }
        var fields = { phone: phone || null };
        if (nameChanged) fields.full_name = name;
        return writeOwn(N.sb(), session.user.id, fields).then(function (r) {
          if (r.error) {
            console.warn('[NGEBEL Profil] simpan gagal:', r.error);
            /* Database menolak: ambil ulang untuk melihat status penguncian terbaru, jangan tampilkan sukses. */
            return refresh().then(function () {
              finish();
              var m = String(r.error.message || '');
              var lockedNow = lock().locked;
              if (nameChanged && (lockedNow || /nama|name|cooldown|bulan|month|lock|kunci/i.test(m)) && !/failed to fetch|network|jwt/i.test(m) && r.error.code !== '42501') {
                setStatus(LOCK_MSG, 'err');
              } else {
                setStatus(friendlyError(r.error), 'err');
              }
            });
          }
          if (!r.data || !r.data[0]) { finish(); setStatus('Profil belum dapat disimpan. Coba lagi beberapa saat.', 'err'); return; }
          /* Supabase mengonfirmasi: ambil ulang profil lalu perbarui semua komponen. */
          curSession = session;
          dirty = false;
          return refresh().then(function () {
            finish();
            var lk2 = lock();
            var msg = 'Profil berhasil diperbarui.';
            if (nameChanged) msg += lk2.locked ? ' Nama terkunci hingga ' + N.formatDate(lk2.unlockAt) + '.' : ' Nama terkunci selama satu bulan.';
            setStatus(msg, 'ok');
          });
        });
      }).catch(function (err) {
        finish();
        console.warn('[NGEBEL Profil] simpan gagal:', err);
        setStatus(friendlyError(err), 'err');
      });
    }

    form.addEventListener('submit', function (e) { e.preventDefault(); save(); });

    outBtn.addEventListener('click', function () {
      close();
      outBtn.disabled = true;
      var sb = N.sb();
      /* Sesi diakhiri lewat Supabase Auth. Bila permintaan ke server gagal, akhiri sesi di perangkat ini. */
      sb.auth.signOut().then(function (r) {
        if (r && r.error) return sb.auth.signOut({ scope: 'local' });
      }).catch(function () {
        return sb.auth.signOut({ scope: 'local' }).catch(function () {});
      }).then(function () {
        setAuth(null);
        outBtn.disabled = false;
        window.location.replace('index.html');
      });
    });

    show('load');
    N.watchAuth(render);
  };

  /* =======================================================
     DOM INITIALIZATION
     ======================================================= */

  function initialize() {
    initNav();

    try { N.initProfileMenu(); } catch (e) { console.warn('[NGEBEL Profil]', e); }

    var year = document.getElementById('year');

    if (year) {
      year.textContent = new Date().getFullYear();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }

})();

/* NGEBEL shared runtime: nav, Supabase client, Ads renderer */
(function () {
  'use strict';
  var CFG = {
    url: 'https://dikapquhusbwjccbqcsb.supabase.co',
    anon: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRpa2FwcXVodXNid2pjY2JxY3NiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjkxNjQ1NTQsImV4cCI6MjA4NDc0MDU1NH0.X278oHDF0be7oa25484eliSukSYAYvDbJyU6ysz83zA' // anon key bersifat publik; keamanan ada di RLS, bukan di kunci ini
  };
  var N = (window.NGEBEL = window.NGEBEL || {});

  /* ---------- Supabase (lazy, satu instance) ---------- */
  N.sb = function () {
    if (N._sb) return N._sb;
    if (!window.supabase) throw new Error('Supabase SDK belum dimuat');
    N._sb = window.supabase.createClient(CFG.url, CFG.anon);
    return N._sb;
  };
  N.storageUrl = function (bucket, path) { return CFG.url + '/storage/v1/object/public/' + bucket + '/' + path; };

  /* ---------- Util ---------- */
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  N.esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); };
  N.safeUrl = function (u) { return /^https?:\/\//i.test(u || '') ? u : ''; };
  N.rupiah = function (n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); };
  N.categories = {
    'penginapan': 'Penginapan', 'restoran': 'Restoran', 'kuliner': 'Kuliner', 'kafe-warung': 'Kafe dan warung',
    'oleh-oleh': 'Oleh-oleh', 'produk-umkm': 'Produk UMKM', 'jasa-wisata': 'Jasa wisata', 'aktivitas-wisata': 'Aktivitas wisata'
  };
  N.slugify = function (s) { return String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60); };

  /* ---------- Navigasi: dropdown desktop + expandable mobile ---------- */
  function initNav() {
    var toggle = document.getElementById('menuToggle'), nav = document.getElementById('siteNav');
    if (!toggle || !nav) return;
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open);
      toggle.textContent = open ? '\u2715' : '\u2630';
    });
    nav.querySelectorAll('.nav-drop > button').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var d = btn.parentElement, open = !d.classList.contains('open');
        nav.querySelectorAll('.nav-drop.open').forEach(function (x) { x.classList.remove('open'); x.firstElementChild.setAttribute('aria-expanded', 'false'); });
        d.classList.toggle('open', open); btn.setAttribute('aria-expanded', open);
      });
    });
    document.addEventListener('click', function (e) {
      if (!nav.contains(e.target)) nav.querySelectorAll('.nav-drop.open').forEach(function (x) { x.classList.remove('open'); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') nav.querySelectorAll('.nav-drop.open').forEach(function (x) { x.classList.remove('open'); x.firstElementChild.focus(); });
    });
  }

  /* ---------- Ads ---------- */
  var seen = {};
  function track(id, type) {
    try { N.sb().rpc('track_ad_event', { p_campaign: id, p_type: type }).then(function () {}, function () {}); } catch (e) {}
  }
  N.fetchAds = function (slot, category, limit) {
    return N.sb().rpc('get_active_ads', { p_slot: slot, p_category: category || null, p_limit: limit || 3 })
      .then(function (r) { if (r.error) throw r.error; return r.data || []; });
  };
  N.adCard = function (a) {
    var href = N.safeUrl(a.target_url) || ('bisnis-detail.html?slug=' + encodeURIComponent(a.business_slug));
    var ext = N.safeUrl(a.target_url) ? ' target="_blank" rel="noopener sponsored"' : '';
    return '<a class="card sponsor-card" data-ad="' + N.esc(a.campaign_id) + '" href="' + N.esc(href) + '"' + ext + '>' +
      '<img src="' + N.esc(N.safeUrl(a.image_url)) + '" alt="' + N.esc(a.title) + '" loading="lazy" width="120" height="100">' +
      '<div><span class="badge badge-sponsor">Promosi</span>' +
      (a.is_verified ? ' <span class="badge badge-verified">Terverifikasi</span>' : '') +
      '<h3>' + N.esc(a.title) + '</h3><p>' + N.esc(a.tagline || a.business_name) + '</p></div></a>';
  };
  /* Render iklan ke container; container disembunyikan bila tidak ada iklan aktif atau terjadi error. */
  N.mountAds = function (el, slot, opts) {
    opts = opts || {};
    var wrap = opts.hideTarget || el;
    wrap.hidden = true;
    return N.fetchAds(slot, opts.category, opts.limit).then(function (ads) {
      if (!ads.length) return;
      el.innerHTML = ads.map(N.adCard).join('');
      wrap.hidden = false;
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            var id = en.target.getAttribute('data-ad');
            if (en.isIntersecting && !seen[id]) { seen[id] = 1; track(id, 'impression'); io.unobserve(en.target); }
          });
        }, { threshold: 0.5 });
        el.querySelectorAll('[data-ad]').forEach(function (c) { io.observe(c); });
      }
      el.querySelectorAll('[data-ad]').forEach(function (c) {
        c.addEventListener('click', function () { track(c.getAttribute('data-ad'), 'click'); });
      });
    }).catch(function () { wrap.hidden = true; });
  };

  document.addEventListener('DOMContentLoaded', function () {
    initNav();
    var y = document.getElementById('year'); if (y) y.textContent = new Date().getFullYear();
  });
})();

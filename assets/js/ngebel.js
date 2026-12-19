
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
    'produk-umkm': 'Produk UMKM',
    'jasa-wisata': 'Jasa wisata',
    'aktivitas-wisata': 'Aktivitas wisata'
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

  function track(campaignId, eventType) {
    if (!campaignId) return;

    try {
      N.sb()
        .rpc('track_ad_event', {
          p_campaign: campaignId,
          p_type: eventType
        })
        .then(
          function () {},
          function (error) {
            console.warn('[NGEBEL Ads Tracking]', error);
          }
        );
    } catch (error) {
      console.warn('[NGEBEL Ads Tracking]', error);
    }
  }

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
        'bisnis-detail.html?slug=' +
        encodeURIComponent(ad.business_slug || '')
      );

    var external = targetUrl
      ? ' target="_blank" rel="noopener sponsored"'
      : '';

    var imageUrl = N.safeUrl(ad.image_url);

    return (
      '<a class="card sponsor-card"' +
      ' data-ad="' + N.esc(ad.campaign_id) + '"' +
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
            N.esc(ad.tagline || ad.business_name) +
          '</p>' +

        '</div>' +

      '</a>'
    );
  };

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
     DOM INITIALIZATION
     ======================================================= */

  function initialize() {
    initNav();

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

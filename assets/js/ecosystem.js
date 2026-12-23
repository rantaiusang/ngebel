/* ==========================================================================
   DIGITAL EKOSISTEM NGEBEL: daftar aplikasi
   Untuk menambah aplikasi, cukup tambahkan satu objek ke ECOSYSTEM_APPS.
   Tidak perlu mengubah navbar, CSS, atau halaman mana pun.

   Field:
     name   : nama platform (wajib)
     url    : tujuan, harus diawali https:// (wajib)
     desc   : deskripsi singkat
     status : 'live' | 'beta' | 'soon'   (default 'live')
     logo   : URL gambar logo (opsional). Jika kosong, dipakai inisial nama.
   ========================================================================== */
window.ECOSYSTEM_APPS = [
 {
    name: 'NOL PAY',
    url: 'https://nolpay.vercel.app',
    desc: 'Your Game, Your Power, Your NOL PAY.',
    status: 'live',
    logo: ''
  },
   
   {
    name: 'NOLD Apps',
    url: 'https://noldapps.vercel.app',
    desc: 'Platform aplikasi digital dalam ekosistem NGEBEL.',
    status: 'live',
    logo: ''
  },
{
    name: 'AURORRA PARFUM',
    url: 'https://aurorra.my.id',
    desc: 'Platform E-Comerce Parfum dalam ekosistem NGEBEL.',
    status: 'live',
    logo: ''
  },
   
   
  {
    name: 'Radar Investor',
    url: 'https://radarinvestor.com',
    desc: 'Platform informasi dan pemantauan peluang investasi.',
    status: 'live',
    logo: ''
  }
  // Contoh menambah aplikasi berikutnya:
  // { name: 'Nama Aplikasi', url: 'https://contoh.com', desc: 'Deskripsi singkat.', status: 'live', logo: 'https://.../logo.png' },
];

(function () {
  'use strict';
  var STATUS = { live: 'LIVE', beta: 'BETA', soon: 'SEGERA' };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function card(app) {
    var status = STATUS[app.status] ? app.status : 'live';
    var a = el('a', 'eco-card');
    a.href = app.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.setAttribute('aria-label', app.name + ', ' + STATUS[status] + ', buka di tab baru');

    var icon = el('span', 'eco-icon');
    icon.setAttribute('aria-hidden', 'true');
    if (/^https:\/\//i.test(app.logo || '')) {
      var img = el('img');
      img.src = app.logo; img.alt = ''; img.loading = 'lazy'; img.width = 44; img.height = 44;
      icon.appendChild(img);
    } else {
      icon.textContent = app.name.trim().slice(0, 2).toUpperCase();
    }

    var body = el('span', 'eco-body');
    var head = el('span', 'eco-head');
    head.appendChild(el('span', 'eco-name', app.name));
    head.appendChild(el('span', 'eco-status eco-' + status, STATUS[status]));
    body.appendChild(head);
    if (app.desc) body.appendChild(el('span', 'eco-desc', app.desc));

    a.addEventListener('click', function () {
      var d = a.closest('.nav-drop'); if (d) { d.classList.remove('open'); d.firstElementChild.setAttribute('aria-expanded', 'false'); }
    });

    var go = el('span', 'eco-go', '\u2197');
    go.setAttribute('aria-hidden', 'true');
    a.appendChild(icon); a.appendChild(body); a.appendChild(go);
    return a;
  }

  function render() {
    var host = document.getElementById('ecoGrid');
    if (!host) return;
    var apps = (window.ECOSYSTEM_APPS || []).filter(function (a) {
      return a && a.name && /^https:\/\//i.test(a.url || '');
    });
    host.textContent = '';
    if (!apps.length) { host.appendChild(el('p', 'eco-empty', 'Aplikasi akan segera hadir.')); return; }
    apps.forEach(function (a) { host.appendChild(card(a)); });
  }
  document.addEventListener('DOMContentLoaded', render);
})();

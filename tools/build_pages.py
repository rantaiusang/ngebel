import sys, os
sys.path.insert(0, os.path.dirname(__file__))
import shell

BASE = "https://ngebel.vercel.app/"
FONTS = "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Outfit:wght@400;500;600;700;800&display=swap"
OG_IMG = "https://dikapquhusbwjccbqcsb.supabase.co/storage/v1/object/public/images/Telaga-Ngebel.webp"

def page(fname, title, desc, current, body, script="", robots="index, follow", extra_head="", leaflet=False):
    url = BASE + fname
    return f'''<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{title}</title>
  <meta name="description" content="{desc}">
  <meta name="robots" content="{robots}">
  <meta name="theme-color" content="#071a22">
  <link rel="canonical" href="{url}">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="{OG_IMG}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="{FONTS}" rel="stylesheet">
  <link rel="manifest" href="manifest.json">
  <link rel="stylesheet" href="assets/css/ngebel.css">
  {extra_head}
</head>
<body class="ngebel">
  <a href="#main" class="sr-only">Lewati ke konten</a>
  {shell.header(current)}
  <main id="main">
{body}
  </main>
  {shell.footer()}
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4"></script>
  <script src="assets/js/ngebel.js"></script>
  <script src="assets/js/ecosystem.js"></script>
  <script>
{script}
  </script>
</body>
</html>
'''

def hero(h1, sub):
    return f'''    <section class="page-hero"><div class="container">
      <h1 class="page-title">{h1}</h1>
      <p class="section-desc">{sub}</p>
    </div></section>'''

# ------------------------------------------------------------------ DIREKTORI
DIR_BODY = hero("Direktori Usaha Lokal", "Penginapan, kuliner, oleh-oleh, dan jasa wisata di kawasan Telaga Ngebel.") + '''
    <section class="section" style="padding-top:var(--sp-5)"><div class="container">
      <div id="dirSponsor" hidden>
        <div class="section-heading"><h2 style="font-size:var(--fs-lg);margin:0">Promosi</h2></div>
        <div class="sponsor-grid" id="dirSponsorList" style="margin-bottom:var(--sp-5)"></div>
      </div>
      <form id="filters" class="card" style="padding:1rem;display:grid;gap:.75rem;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));margin-bottom:1.5rem" role="search">
        <div class="field" style="margin:0"><label for="q">Cari usaha</label><input id="q" type="search" placeholder="Nama atau deskripsi"></div>
        <div class="field" style="margin:0"><label for="cat">Kategori</label><select id="cat"><option value="">Semua kategori</option></select></div>
        <div class="field" style="margin:0"><label for="ver">Status</label><select id="ver"><option value="">Semua usaha</option><option value="1">Terverifikasi saja</option></select></div>
      </form>
      <div id="list" class="grid" aria-live="polite"></div>
    </div></section>'''
DIR_JS = '''
(function(){
  var N=NGEBEL, list=document.getElementById('list'), cat=document.getElementById('cat'), q=document.getElementById('q'), ver=document.getElementById('ver');
  var sponsorIds={}, t;
  Object.keys(N.categories).forEach(function(k){ cat.insertAdjacentHTML('beforeend','<option value="'+k+'">'+N.categories[k]+'</option>'); });
  var p=new URLSearchParams(location.search); if(p.get('kategori')&&N.categories[p.get('kategori')]) cat.value=p.get('kategori');
  function card(b){
    var img=N.safeUrl(b.cover_url);
    return '<a class="card" href="bisnis-detail.html?slug='+encodeURIComponent(b.slug)+'" style="text-decoration:none">'+
      '<div class="card-media">'+(img?'<img src="'+N.esc(img)+'" alt="'+N.esc(b.name)+'" loading="lazy" width="400" height="250">':'')+'</div>'+
      '<div class="card-body"><div style="display:flex;gap:.4rem;flex-wrap:wrap;margin-bottom:.4rem"><span class="badge">'+N.esc(N.categories[b.category]||b.category)+'</span>'+
      (sponsorIds[b.id]?'<span class="badge badge-sponsor">Promosi</span>':'')+(b.is_verified?'<span class="badge badge-verified">Terverifikasi</span>':'')+'</div>'+
      '<h3 style="margin:0 0 .3rem;font:600 var(--fs-lg) var(--font-display)">'+N.esc(b.name)+'</h3>'+
      '<p style="margin:0;color:var(--muted);font-size:var(--fs-sm)">'+N.esc(b.address||'')+'</p></div></a>';
  }
  function load(){
    list.innerHTML='<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
    var s=N.sb().from('business_profiles').select('id,name,slug,category,address,cover_url,is_verified').eq('status','published');
    if(cat.value) s=s.eq('category',cat.value);
    if(ver.value) s=s.eq('is_verified',true);
    var term=q.value.replace(/[,()%*]/g,' ').trim();
    if(term) s=s.or('name.ilike.%'+term+'%,description.ilike.%'+term+'%');
    s.order('is_verified',{ascending:false}).order('name').limit(60).then(function(r){
      if(r.error){ list.innerHTML='<div class="state state-error" style="grid-column:1/-1"><strong>Direktori belum dapat dimuat</strong>Periksa koneksi lalu muat ulang halaman.</div>'; return; }
      if(!r.data.length){ list.innerHTML='<div class="state" style="grid-column:1/-1"><strong>Belum ada usaha yang cocok</strong>Ubah kata kunci atau kategori. Pemilik usaha dapat <a class="text-link" href="portal-mitra.html">mendaftarkan usahanya</a>.</div>'; return; }
      list.innerHTML=r.data.map(card).join('');
    });
  }
  N.fetchAds('directory_top',null,4).then(function(ads){
    ads.forEach(function(a){sponsorIds[a.business_id]=1;});
    N.mountAds(document.getElementById('dirSponsorList'),'directory_top',{limit:4,hideTarget:document.getElementById('dirSponsor')});
  }).catch(function(){}).then(load);
  q.addEventListener('input',function(){clearTimeout(t);t=setTimeout(load,300);});
  cat.addEventListener('change',load); ver.addEventListener('change',load);
  document.getElementById('filters').addEventListener('submit',function(e){e.preventDefault();load();});
})();'''

# ------------------------------------------------------------------ DETAIL
DET_BODY = '''    <section class="section" style="padding-top:var(--sp-5)"><div class="container" id="detail" aria-live="polite">
      <div class="skeleton"></div>
    </div></section>'''
DET_JS = '''
(function(){
  var N=NGEBEL, box=document.getElementById('detail');
  var slug=new URLSearchParams(location.search).get('slug');
  function state(t,m,err){box.innerHTML='<div class="state '+(err?'state-error':'')+'"><strong>'+t+'</strong>'+m+' <a class="text-link" href="bisnis.html">Kembali ke direktori</a></div>';}
  if(!slug) return state('Usaha tidak ditemukan','Alamat halaman tidak lengkap.');
  N.sb().from('business_profiles').select('*').eq('slug',slug).eq('status','published').maybeSingle().then(function(r){
    if(r.error) return state('Data belum dapat dimuat','Coba lagi beberapa saat.',true);
    var b=r.data; if(!b) return state('Usaha tidak ditemukan','Usaha ini belum dipublikasikan atau sudah tidak tersedia.');
    document.title=b.name+' | Direktori Usaha NGEBEL';
    var wa=b.whatsapp?'https://wa.me/'+b.whatsapp+'?text='+encodeURIComponent('Halo, saya melihat '+b.name+' di NGEBEL.'):'';
    var cover=N.safeUrl(b.cover_url), gal=(b.gallery_urls||[]).map(N.safeUrl).filter(Boolean);
    var hasMap=b.latitude!=null&&b.longitude!=null;
    var map=hasMap?'<iframe title="Peta lokasi '+N.esc(b.name)+'" loading="lazy" style="width:100%;height:280px;border:0;border-radius:14px" src="https://www.openstreetmap.org/export/embed.html?bbox='+(b.longitude-0.006)+','+(b.latitude-0.004)+','+(b.longitude+0.006)+','+(b.latitude+0.004)+'&layer=mapnik&marker='+b.latitude+','+b.longitude+'"></iframe><p><a class="text-link" target="_blank" rel="noopener" href="https://www.google.com/maps?q='+b.latitude+','+b.longitude+'">Buka di Google Maps</a></p>':'';
    box.innerHTML='<a class="text-link" href="bisnis.html">Direktori usaha</a>'+
      '<div style="display:grid;gap:1.5rem;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin-top:1rem">'+
      '<div class="card"><div class="card-media">'+(cover?'<img src="'+N.esc(cover)+'" alt="'+N.esc(b.name)+'" width="800" height="500">':'')+'</div></div>'+
      '<div><div style="display:flex;gap:.4rem;flex-wrap:wrap"><span class="badge">'+N.esc(N.categories[b.category]||b.category)+'</span>'+(b.is_verified?'<span class="badge badge-verified">Terverifikasi</span>':'')+'</div>'+
      '<h1 class="page-title" style="margin:.6rem 0">'+N.esc(b.name)+'</h1>'+
      '<p style="color:var(--muted);white-space:pre-line">'+N.esc(b.description||'')+'</p>'+
      (b.address?'<p><strong>Alamat</strong><br>'+N.esc(b.address)+'</p>':'')+
      '<div style="display:flex;gap:.6rem;flex-wrap:wrap">'+(wa?'<a class="btn btn-primary" target="_blank" rel="noopener" href="'+N.esc(wa)+'">Hubungi via WhatsApp</a>':'')+
      (N.safeUrl(b.website_url)?'<a class="btn btn-outline" target="_blank" rel="noopener" href="'+N.esc(b.website_url)+'">Website</a>':'')+
      (N.safeUrl(b.instagram_url)?'<a class="btn btn-outline" target="_blank" rel="noopener" href="'+N.esc(b.instagram_url)+'">Instagram</a>':'')+'</div></div></div>'+
      (gal.length?'<div class="grid" style="margin-top:1.5rem">'+gal.map(function(u){return '<div class="card card-media"><img loading="lazy" src="'+N.esc(u)+'" alt="Foto '+N.esc(b.name)+'"></div>';}).join('')+'</div>':'')+
      (map?'<h2 style="margin-top:2rem">Lokasi</h2>'+map:'');
    var ld={"@context":"https://schema.org","@type":"LocalBusiness","name":b.name,"description":b.description||undefined,"image":cover||undefined,"telephone":b.whatsapp?'+'+b.whatsapp:undefined,"address":b.address?{"@type":"PostalAddress","streetAddress":b.address,"addressCountry":"ID"}:undefined,"geo":hasMap?{"@type":"GeoCoordinates","latitude":b.latitude,"longitude":b.longitude}:undefined};
    var s=document.createElement('script'); s.type='application/ld+json'; s.textContent=JSON.stringify(ld); document.head.appendChild(s);
  });
})();'''

# ------------------------------------------------------------------ PASANG IKLAN
ADS_BODY = hero("Pasang iklan usaha Anda di NGEBEL", "Tampil di depan pengunjung yang sedang merencanakan perjalanan ke Telaga Ngebel. Semua iklan diberi label Promosi dan ditinjau admin sebelum tayang.") + '''
    <section class="section" style="padding-top:var(--sp-5)"><div class="container">
      <h2 style="font:700 var(--fs-xl) var(--font-display)">Pilih paket</h2>
      <div id="packages" class="grid" style="margin-top:1rem" aria-live="polite"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>
      <p class="section-desc" style="margin-top:1rem">Harga dan lokasi tayang dapat berubah. Slot memiliki kapasitas terbatas, jadi penempatan baru dipastikan setelah pembayaran dikonfirmasi.</p>

      <h2 style="font:700 var(--fs-xl) var(--font-display);margin-top:var(--sp-6)">Cara kerja</h2>
      <ol style="color:var(--muted);display:grid;gap:.5rem;padding-left:1.25rem;max-width:70ch">
        <li>Masuk ke Portal Mitra dan lengkapi profil usaha. Admin meninjau sebelum usaha muncul di direktori.</li>
        <li>Ajukan kampanye: pilih paket, lokasi tayang, unggah foto, dan tulis judul.</li>
        <li>Admin meninjau materi iklan. Jika disetujui, Anda menerima tagihan.</li>
        <li>Setelah pembayaran dikonfirmasi, iklan aktif selama masa paket dan berhenti otomatis saat berakhir.</li>
      </ol>
      <div style="margin-top:1.5rem"><a class="btn btn-primary" href="portal-mitra.html">Mulai di Portal Mitra</a></div>
    </div></section>'''
ADS_JS = '''
(function(){
  var N=NGEBEL, box=document.getElementById('packages');
  N.sb().from('ad_packages').select('code,name,price_idr,duration_days,features').eq('is_active',true).order('price_idr').then(function(r){
    if(r.error) return box.innerHTML='<div class="state state-error" style="grid-column:1/-1"><strong>Paket belum dapat dimuat</strong>Muat ulang halaman atau hubungi kami melalui halaman Kontak.</div>';
    if(!r.data.length) return box.innerHTML='<div class="state" style="grid-column:1/-1"><strong>Paket belum tersedia</strong>Admin belum membuka paket iklan. Silakan cek kembali nanti.</div>';
    box.innerHTML=r.data.map(function(p){
      return '<article class="card card-body" style="display:grid;gap:.6rem"><h3 style="margin:0;font:700 var(--fs-xl) var(--font-display)">'+N.esc(p.name)+'</h3>'+
        '<div><b style="font:700 1.8rem var(--font-display)">'+N.rupiah(p.price_idr)+'</b> <span style="color:var(--muted)">/ '+p.duration_days+' hari</span></div>'+
        '<ul style="margin:0;padding-left:1.1rem;color:var(--muted);font-size:var(--fs-sm)">'+(p.features||[]).map(function(f){return '<li>'+N.esc(f)+'</li>';}).join('')+'</ul>'+
        '<a class="btn btn-outline" href="portal-mitra.html?paket='+encodeURIComponent(p.code)+'">Pilih '+N.esc(p.name)+'</a></article>';
    }).join('');
  });
})();'''

# ------------------------------------------------------------------ PORTAL MITRA
PORTAL_BODY = hero("Portal Mitra", "Kelola profil usaha, ajukan iklan, bayar, dan pantau hasilnya.") + '''
    <div class="container">
      <div id="gate" class="state" style="margin-top:2rem"><strong>Memeriksa sesi</strong>Mohon tunggu.</div>
      <div id="app" class="app" hidden>
        <div class="app-side" role="tablist" aria-label="Menu portal" id="tabs">
          <button role="tab" data-tab="ringkasan" aria-selected="true">Ringkasan</button>
          <button role="tab" data-tab="bisnis" aria-selected="false">Usaha saya</button>
          <button role="tab" data-tab="iklan" aria-selected="false">Iklan</button>
          <button role="tab" data-tab="bayar" aria-selected="false">Pembayaran</button>
          <button role="tab" data-tab="statistik" aria-selected="false">Statistik</button>
        </div>
        <section id="view" aria-live="polite"></section>
      </div>
    </div>'''
PORTAL_JS = r'''
(function(){
  var N=NGEBEL, sb=N.sb(), U=null, D={biz:[],camp:[],pay:[],stats:[],pk:[],sl:[]}, tab='ringkasan';
  var view=document.getElementById('view'), gate=document.getElementById('gate'), app=document.getElementById('app');
  var STATUS={draft:['Draft',''],pending_review:['Menunggu review','badge-warn'],approved:['Disetujui, belum dibayar','badge-ok'],awaiting_payment:['Menunggu pembayaran','badge-warn'],active:['Aktif','badge-ok'],rejected:['Ditolak','badge-bad'],paused:['Dijeda','badge-warn'],expired:['Berakhir','']};
  var BSTATUS={draft:'Draft',pending:'Menunggu persetujuan admin',published:'Terbit',suspended:'Ditangguhkan'};
  var PAYST={pending:['Menunggu pembayaran','badge-warn'],paid:['Lunas','badge-ok'],failed:['Gagal','badge-bad'],refunded:['Dikembalikan','']};
  function msg(t,ok){var d=document.createElement('div');d.className='notice '+(ok?'ok':'err');d.textContent=t;d.setAttribute('role','alert');view.prepend(d);setTimeout(function(){d.remove();},6000);}
  function bad(e){msg((e&&e.message)||'Terjadi kesalahan. Coba lagi.',false);}
  function badge(map,k){var m=map[k]||[k,''];return '<span class="badge '+m[1]+'">'+N.esc(m[0])+'</span>';}
  function fmtDate(d){return d?new Date(d).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'}):'-';}

  sb.auth.getSession().then(function(r){
    if(!r.data.session){
      sessionStorage.setItem('ngebel_next','portal-mitra.html'+location.search);
      gate.innerHTML='<strong>Masuk untuk membuka Portal Mitra</strong>Gunakan akun NGEBEL Anda. <div style="margin-top:1rem;display:flex;gap:.6rem;justify-content:center;flex-wrap:wrap"><a class="btn btn-primary" href="login.html">Masuk</a><a class="btn btn-outline" href="signup.html">Buat akun</a></div>';
      return;
    }
    U=r.data.session.user; load().then(function(){gate.hidden=true;app.hidden=false;render();});
  });

  function load(){
    return Promise.all([
      sb.from('business_profiles').select('*').eq('owner_id',U.id).order('created_at',{ascending:false}),
      sb.from('ad_campaigns').select('*,ad_packages(name,price_idr,duration_days),ad_slots(name),business_profiles(name)').order('created_at',{ascending:false}),
      sb.from('ad_payments').select('*,ad_campaigns(title)').order('created_at',{ascending:false}),
      sb.from('ad_daily_stats').select('*').order('day',{ascending:false}).limit(500),
      sb.from('ad_packages').select('*').eq('is_active',true).order('price_idr'),
      sb.from('ad_slots').select('*').eq('is_active',true)
    ]).then(function(a){
      var e=a.find(function(x){return x.error;}); if(e) throw e.error;
      D.biz=a[0].data;D.camp=a[1].data;D.pay=a[2].data;D.stats=a[3].data;D.pk=a[4].data;D.sl=a[5].data;
    }).catch(function(e){gate.hidden=false;gate.className='state state-error';gate.innerHTML='<strong>Data belum dapat dimuat</strong>'+N.esc(e.message||'')+' Pastikan migrasi database sudah dijalankan.';throw e;});
  }
  function reload(){return load().then(render).catch(bad);}

  document.getElementById('tabs').addEventListener('click',function(e){
    var b=e.target.closest('[data-tab]'); if(!b) return; tab=b.getAttribute('data-tab');
    document.querySelectorAll('#tabs button').forEach(function(x){x.setAttribute('aria-selected',x===b);}); render();
  });

  function render(){ ({ringkasan:rSummary,bisnis:rBiz,iklan:rAds,bayar:rPay,statistik:rStats})[tab](); }

  function sumStats(id){var i=0,c=0;D.stats.forEach(function(s){if(!id||s.campaign_id===id){i+=s.impressions;c+=s.clicks;}});return {i:i,c:c};}
  function rSummary(){
    var active=D.camp.filter(function(c){return c.status==='active';}), st=sumStats();
    var next=active.map(function(c){return c.ends_on;}).sort()[0];
    view.innerHTML='<div class="stat-row">'+
      '<div class="card stat"><b>'+D.biz.length+'</b><span>Usaha terdaftar</span></div>'+
      '<div class="card stat"><b>'+active.length+'</b><span>Iklan aktif</span></div>'+
      '<div class="card stat"><b>'+st.i+'</b><span>Tayangan</span></div>'+
      '<div class="card stat"><b>'+st.c+'</b><span>Klik</span></div></div>'+
      (next?'<p class="notice">Iklan aktif terdekat berakhir pada <b>'+fmtDate(next)+'</b>.</p>':'')+
      (!D.biz.length?'<div class="state"><strong>Mulai dengan mendaftarkan usaha</strong>Usaha perlu disetujui admin sebelum dapat memasang iklan.<div style="margin-top:1rem"><button class="btn btn-primary" data-go="bisnis">Daftarkan usaha</button></div></div>':'');
    var g=view.querySelector('[data-go]'); if(g) g.onclick=function(){document.querySelector('[data-tab="bisnis"]').click();};
  }

  function bizForm(b){
    b=b||{}; var cats=Object.keys(N.categories).map(function(k){return '<option value="'+k+'"'+(b.category===k?' selected':'')+'>'+N.categories[k]+'</option>';}).join('');
    return '<form id="bizForm" class="card card-body" style="margin-bottom:1.25rem"><h3 style="margin-top:0">'+(b.id?'Ubah usaha':'Daftarkan usaha')+'</h3>'+
      '<div class="field"><label for="f_name">Nama usaha</label><input id="f_name" required minlength="3" maxlength="120" value="'+N.esc(b.name)+'"></div>'+
      '<div class="field"><label for="f_cat">Kategori</label><select id="f_cat" required>'+cats+'</select></div>'+
      '<div class="field"><label for="f_desc">Deskripsi</label><textarea id="f_desc" maxlength="2000">'+N.esc(b.description)+'</textarea></div>'+
      '<div class="field"><label for="f_addr">Alamat</label><input id="f_addr" value="'+N.esc(b.address)+'"></div>'+
      '<div style="display:grid;gap:1rem;grid-template-columns:1fr 1fr"><div class="field"><label for="f_lat">Latitude</label><input id="f_lat" inputmode="decimal" value="'+N.esc(b.latitude)+'"></div><div class="field"><label for="f_lng">Longitude</label><input id="f_lng" inputmode="decimal" value="'+N.esc(b.longitude)+'"></div></div>'+
      '<div class="field"><label for="f_wa">WhatsApp</label><input id="f_wa" inputmode="numeric" placeholder="628123456789" value="'+N.esc(b.whatsapp)+'"><span class="hint">Format internasional tanpa tanda plus, 8-15 digit.</span></div>'+
      '<div class="field"><label for="f_web">Website</label><input id="f_web" type="url" placeholder="https://" value="'+N.esc(b.website_url)+'"></div>'+
      '<div class="field"><label for="f_ig">Instagram atau media sosial</label><input id="f_ig" type="url" placeholder="https://" value="'+N.esc(b.instagram_url)+'"></div>'+
      '<div class="field"><label for="f_cover">Foto utama</label><input id="f_cover" type="file" accept="image/jpeg,image/png,image/webp"><span class="hint">JPG, PNG, atau WebP, maksimal 2 MB.'+(b.cover_url?' Kosongkan untuk mempertahankan foto saat ini.':'')+'</span></div>'+
      '<div style="display:flex;gap:.6rem;flex-wrap:wrap"><button class="btn btn-primary" type="submit">'+(b.id?'Simpan perubahan':'Kirim untuk ditinjau')+'</button>'+(b.id?'<button class="btn btn-outline" type="button" id="cancelEdit">Batal</button>':'')+'</div></form>';
  }
  function upload(file){
    if(!file) return Promise.resolve(null);
    if(['image/jpeg','image/png','image/webp'].indexOf(file.type)<0) return Promise.reject(new Error('Format foto harus JPG, PNG, atau WebP.'));
    if(file.size>2*1024*1024) return Promise.reject(new Error('Ukuran foto maksimal 2 MB.'));
    var ext=file.type.split('/')[1].replace('jpeg','jpg'), path=U.id+'/'+Date.now()+'.'+ext;
    return sb.storage.from('business-media').upload(path,file,{contentType:file.type}).then(function(r){if(r.error)throw r.error;return N.storageUrl('business-media',path);});
  }
  function num(v){v=String(v).trim();return v===''?null:Number(v);}
  function rBiz(editing){
    var rows=D.biz.map(function(b){return '<tr><td>'+N.esc(b.name)+(b.is_verified?' <span class="badge badge-verified">Terverifikasi</span>':'')+'</td><td>'+N.esc(N.categories[b.category])+'</td><td>'+N.esc(BSTATUS[b.status]||b.status)+'</td><td><button class="btn btn-outline btn-sm" data-edit="'+b.id+'">Ubah</button></td></tr>';}).join('');
    var eb=editing?D.biz.find(function(x){return x.id===editing;}):null;
    view.innerHTML=bizForm(eb)+(D.biz.length?'<div class="table-wrap"><table class="tbl"><thead><tr><th>Usaha</th><th>Kategori</th><th>Status</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>':'');
    view.querySelectorAll('[data-edit]').forEach(function(b){b.onclick=function(){rBiz(b.getAttribute('data-edit'));scrollTo(0,0);};});
    var ce=document.getElementById('cancelEdit'); if(ce) ce.onclick=function(){rBiz();};
    document.getElementById('bizForm').onsubmit=function(ev){
      ev.preventDefault(); var btn=ev.target.querySelector('[type=submit]'); btn.disabled=true;
      var v=function(i){return document.getElementById(i).value.trim()||null;};
      upload(document.getElementById('f_cover').files[0]).then(function(url){
        var row={name:v('f_name'),category:v('f_cat'),description:v('f_desc'),address:v('f_addr'),latitude:num(document.getElementById('f_lat').value),longitude:num(document.getElementById('f_lng').value),whatsapp:v('f_wa'),website_url:v('f_web'),instagram_url:v('f_ig')};
        if(url) row.cover_url=url;
        if(eb) return sb.from('business_profiles').update(row).eq('id',eb.id);
        row.owner_id=U.id; row.status='pending'; row.slug=N.slugify(row.name)+'-'+Math.random().toString(36).slice(2,6);
        return sb.from('business_profiles').insert(row);
      }).then(function(r){if(r&&r.error)throw r.error;return reload();}).then(function(){msg(eb?'Perubahan disimpan.':'Usaha dikirim. Admin akan meninjau sebelum usaha tampil di direktori.',true);}).catch(bad).then(function(){btn.disabled=false;});
    };
  }

  function campForm(){
    var pub=D.biz.filter(function(b){return b.status==='published';});
    if(!pub.length) return '<div class="state" style="margin-bottom:1.25rem"><strong>Belum ada usaha yang terbit</strong>Iklan hanya dapat diajukan setelah usaha disetujui admin dan tampil di direktori.</div>';
    var want=new URLSearchParams(location.search).get('paket');
    var pk=D.pk.map(function(p){return '<option value="'+p.id+'"'+(p.code===want?' selected':'')+'>'+N.esc(p.name)+' - '+N.rupiah(p.price_idr)+' / '+p.duration_days+' hari</option>';}).join('');
    var sl=D.sl.map(function(s){return '<option value="'+s.id+'">'+N.esc(s.name)+'</option>';}).join('');
    return '<form id="campForm" class="card card-body" style="margin-bottom:1.25rem"><h3 style="margin-top:0">Ajukan iklan baru</h3>'+
      '<div class="field"><label for="c_biz">Usaha</label><select id="c_biz" required>'+pub.map(function(b){return '<option value="'+b.id+'">'+N.esc(b.name)+'</option>';}).join('')+'</select></div>'+
      '<div class="field"><label for="c_pk">Paket</label><select id="c_pk" required>'+pk+'</select></div>'+
      '<div class="field"><label for="c_sl">Lokasi tayang</label><select id="c_sl" required>'+sl+'</select><span class="hint">Penempatan dipastikan admin setelah pembayaran, sesuai kapasitas slot.</span></div>'+
      '<div class="field"><label for="c_title">Judul iklan</label><input id="c_title" required minlength="3" maxlength="80"></div>'+
      '<div class="field"><label for="c_tag">Kalimat singkat</label><input id="c_tag" maxlength="160"></div>'+
      '<div class="field"><label for="c_url">Tautan tujuan (opsional)</label><input id="c_url" type="url" placeholder="https://"><span class="hint">Kosongkan untuk mengarahkan ke halaman usaha di NGEBEL.</span></div>'+
      '<div class="field"><label for="c_img">Foto usaha</label><input id="c_img" type="file" accept="image/jpeg,image/png,image/webp" required><span class="hint">Gunakan foto asli usaha Anda. JPG, PNG, atau WebP, maksimal 2 MB.</span></div>'+
      '<button class="btn btn-primary" type="submit">Kirim untuk ditinjau</button></form>';
  }
  function rAds(){
    var rows=D.camp.map(function(c){
      var act='';
      if(c.status==='approved'||c.status==='awaiting_payment') act='<button class="btn btn-primary btn-sm" data-pay="'+c.id+'">Bayar</button>';
      if(c.status==='active'||c.status==='expired') act='<button class="btn btn-outline btn-sm" data-renew="'+c.id+'">Perpanjang</button>';
      if(c.status==='rejected') act='<button class="btn btn-outline btn-sm" data-resubmit="'+c.id+'">Ajukan ulang</button>';
      return '<tr><td>'+N.esc(c.title)+'<br><small style="color:var(--muted)">'+N.esc(c.business_profiles&&c.business_profiles.name)+' / '+N.esc(c.ad_slots&&c.ad_slots.name)+'</small></td><td>'+N.esc(c.ad_packages&&c.ad_packages.name)+'</td><td>'+badge(STATUS,c.status)+(c.admin_note?'<br><small>'+N.esc(c.admin_note)+'</small>':'')+'</td><td>'+(c.starts_on?fmtDate(c.starts_on)+' - '+fmtDate(c.ends_on):'-')+'</td><td>'+act+'</td></tr>';
    }).join('');
    view.innerHTML=campForm()+(D.camp.length?'<div class="table-wrap"><table class="tbl"><thead><tr><th>Kampanye</th><th>Paket</th><th>Status</th><th>Masa tayang</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="state"><strong>Belum ada kampanye</strong>Ajukan iklan pertama Anda dari formulir di atas.</div>');
    var f=document.getElementById('campForm');
    if(f) f.onsubmit=function(ev){
      ev.preventDefault(); var btn=ev.target.querySelector('[type=submit]'); btn.disabled=true;
      upload(document.getElementById('c_img').files[0]).then(function(url){
        return sb.from('ad_campaigns').insert({business_id:c('c_biz'),package_id:c('c_pk'),slot_id:c('c_sl'),title:c('c_title'),tagline:c('c_tag')||null,target_url:c('c_url')||null,image_url:url,status:'pending_review'});
      }).then(function(r){if(r.error)throw r.error;return reload();}).then(function(){tab='iklan';msg('Iklan dikirim untuk ditinjau admin.',true);}).catch(bad).then(function(){btn.disabled=false;});
      function c(i){return document.getElementById(i).value.trim();}
    };
    view.querySelectorAll('[data-pay]').forEach(function(b){b.onclick=function(){b.disabled=true;sb.rpc('create_payment_for_campaign',{p_campaign:b.getAttribute('data-pay')}).then(function(r){if(r.error)throw r.error;return load();}).then(function(){tab='bayar';document.querySelector('[data-tab="bayar"]').click();}).catch(function(e){bad(e);b.disabled=false;});};});
    view.querySelectorAll('[data-renew]').forEach(function(b){b.onclick=function(){b.disabled=true;sb.rpc('renew_campaign',{p_campaign:b.getAttribute('data-renew')}).then(function(r){if(r.error)throw r.error;return reload();}).then(function(){msg('Perpanjangan dibuat. Lanjutkan dengan pembayaran.',true);}).catch(function(e){bad(e);b.disabled=false;});};});
    view.querySelectorAll('[data-resubmit]').forEach(function(b){b.onclick=function(){sb.from('ad_campaigns').update({status:'pending_review'}).eq('id',b.getAttribute('data-resubmit')).then(function(r){if(r.error)throw r.error;return reload();}).catch(bad);};});
  }

  function rPay(){
    var instr=(window.NGEBEL_PAYMENT_INSTRUCTIONS||'');
    var rows=D.pay.map(function(p){
      var act=p.status==='pending'?'<input type="file" accept="image/jpeg,image/png,image/webp" data-proof="'+p.id+'" aria-label="Unggah bukti transfer">':(p.proof_url?'<a class="text-link" target="_blank" rel="noopener" href="'+N.esc(N.safeUrl(p.proof_url))+'">Bukti</a>':'');
      return '<tr><td>'+N.esc(p.ad_campaigns&&p.ad_campaigns.title)+'</td><td>'+N.rupiah(p.amount_idr)+'</td><td>'+badge(PAYST,p.status)+'</td><td>'+act+'</td></tr>';
    }).join('');
    view.innerHTML='<div class="notice" style="margin-bottom:1rem">'+(instr?N.esc(instr):'Instruksi pembayaran belum dikonfigurasi oleh admin. Hubungi admin melalui halaman <a class="text-link" href="contact.html">Kontak</a> untuk mendapatkan rekening tujuan. Iklan aktif setelah admin mengonfirmasi pembayaran.')+'</div>'+
      (D.pay.length?'<div class="table-wrap"><table class="tbl"><thead><tr><th>Kampanye</th><th>Jumlah</th><th>Status</th><th>Bukti transfer</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="state"><strong>Belum ada tagihan</strong>Tagihan dibuat setelah iklan Anda disetujui.</div>');
    view.querySelectorAll('[data-proof]').forEach(function(i){i.onchange=function(){
      upload(i.files[0]).then(function(url){return sb.rpc('submit_payment_proof',{p_payment:i.getAttribute('data-proof'),p_proof_url:url});}).then(function(r){if(r.error)throw r.error;return reload();}).then(function(){msg('Bukti transfer terkirim. Admin akan memverifikasi.',true);}).catch(bad);
    };});
  }

  function rStats(){
    if(!D.camp.length){view.innerHTML='<div class="state"><strong>Belum ada data</strong>Statistik muncul setelah iklan Anda tayang.</div>';return;}
    var rows=D.camp.map(function(c){var s=sumStats(c.id);return '<tr><td>'+N.esc(c.title)+'</td><td>'+s.i+'</td><td>'+s.c+'</td><td>'+(s.i?(s.c/s.i*100).toFixed(1)+'%':'-')+'</td></tr>';}).join('');
    var daily=D.stats.slice(0,14).map(function(s){return '<tr><td>'+fmtDate(s.day)+'</td><td>'+s.impressions+'</td><td>'+s.clicks+'</td></tr>';}).join('');
    view.innerHTML='<div class="table-wrap" style="margin-bottom:1.25rem"><table class="tbl"><thead><tr><th>Kampanye</th><th>Tayangan</th><th>Klik</th><th>Rasio klik</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
      (daily?'<h3>Harian</h3><div class="table-wrap"><table class="tbl"><thead><tr><th>Tanggal</th><th>Tayangan</th><th>Klik</th></tr></thead><tbody>'+daily+'</tbody></table></div>':'');
  }
})();'''

# ------------------------------------------------------------------ ADMIN IKLAN
ADMIN_BODY = hero("Admin NGEBEL Ads", "Kelola usaha, kampanye, pembayaran, paket, dan laporan iklan.") + '''
    <div class="container">
      <div id="gate" class="state" style="margin-top:2rem"><strong>Memeriksa akses</strong>Mohon tunggu.</div>
      <div id="app" class="app" hidden>
        <div class="app-side" role="tablist" aria-label="Menu admin" id="tabs">
          <button role="tab" data-tab="camp" aria-selected="true">Kampanye</button>
          <button role="tab" data-tab="pay" aria-selected="false">Pembayaran</button>
          <button role="tab" data-tab="biz" aria-selected="false">Usaha</button>
          <button role="tab" data-tab="cfg" aria-selected="false">Paket dan slot</button>
          <button role="tab" data-tab="rep" aria-selected="false">Laporan</button>
        </div>
        <section id="view" aria-live="polite"></section>
      </div>
    </div>'''
ADMIN_JS = r'''
(function(){
  var N=NGEBEL, sb=N.sb(), D={}, tab='camp';
  var view=document.getElementById('view'), gate=document.getElementById('gate'), app=document.getElementById('app');
  function msg(t,ok){var d=document.createElement('div');d.className='notice '+(ok?'ok':'err');d.textContent=t;d.setAttribute('role','alert');view.prepend(d);setTimeout(function(){d.remove();},6000);}
  function bad(e){msg((e&&e.message)||'Terjadi kesalahan.',false);}
  function fd(d){return d?new Date(d).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'}):'-';}
  function chk(r){if(r.error)throw r.error;return r;}

  sb.auth.getSession().then(function(r){
    if(!r.data.session){sessionStorage.setItem('ngebel_next','admin-iklan.html');gate.innerHTML='<strong>Masuk diperlukan</strong>Halaman ini khusus admin. <div style="margin-top:1rem"><a class="btn btn-primary" href="login.html">Masuk</a></div>';return;}
    return sb.from('ngebelusers').select('role').eq('id',r.data.session.user.id).maybeSingle().then(function(u){
      if(!u.data||u.data.role!=='admin'){gate.className='state state-error';gate.innerHTML='<strong>Akses ditolak</strong>Akun ini bukan admin.';return;}
      return load().then(function(){gate.hidden=true;app.hidden=false;render();});
    });
  });
  function load(){
    return Promise.all([
      sb.from('ad_campaigns').select('*,business_profiles(name),ad_packages(name,price_idr),ad_slots(name)').order('created_at',{ascending:false}),
      sb.from('ad_payments').select('*,ad_campaigns(title,business_profiles(name))').order('created_at',{ascending:false}),
      sb.from('business_profiles').select('*').order('created_at',{ascending:false}),
      sb.from('ad_packages').select('*').order('price_idr'),
      sb.from('ad_slots').select('*').order('code'),
      sb.from('ad_daily_stats').select('*')
    ]).then(function(a){a.forEach(chk);D.camp=a[0].data;D.pay=a[1].data;D.biz=a[2].data;D.pk=a[3].data;D.sl=a[4].data;D.st=a[5].data;})
    .catch(function(e){gate.hidden=false;gate.className='state state-error';gate.innerHTML='<strong>Data belum dapat dimuat</strong>'+N.esc(e.message||'')+' Pastikan migrasi database sudah dijalankan.';throw e;});
  }
  function reload(){return load().then(render).catch(bad);}
  document.getElementById('tabs').addEventListener('click',function(e){var b=e.target.closest('[data-tab]');if(!b)return;tab=b.getAttribute('data-tab');document.querySelectorAll('#tabs button').forEach(function(x){x.setAttribute('aria-selected',x===b);});render();});
  function render(){({camp:rCamp,pay:rPay,biz:rBiz,cfg:rCfg,rep:rRep})[tab]();}
  function empty(t,m){return '<div class="state"><strong>'+t+'</strong>'+m+'</div>';}
  function act(sel,fn){view.querySelectorAll(sel).forEach(function(b){b.onclick=function(){b.disabled=true;Promise.resolve(fn(b)).then(reload).catch(function(e){bad(e);b.disabled=false;});};});}

  function rCamp(){
    if(!D.camp.length){view.innerHTML=empty('Belum ada kampanye','Kampanye dari mitra akan muncul di sini.');return;}
    var slots=function(c){return D.sl.map(function(s){return '<option value="'+s.id+'"'+(s.id===c.slot_id?' selected':'')+'>'+N.esc(s.name)+'</option>';}).join('');};
    view.innerHTML='<div class="table-wrap"><table class="tbl"><thead><tr><th>Kampanye</th><th>Status</th><th>Masa tayang</th><th>Tindakan</th></tr></thead><tbody>'+D.camp.map(function(c){
      var a='';
      if(c.status==='pending_review') a='<button class="btn btn-primary btn-sm" data-ok="'+c.id+'">Setujui</button> <button class="btn btn-danger btn-sm" data-no="'+c.id+'">Tolak</button>';
      if(c.status==='active') a='<button class="btn btn-outline btn-sm" data-pause="'+c.id+'">Jeda</button>';
      if(c.status==='paused') a='<button class="btn btn-outline btn-sm" data-resume="'+c.id+'">Aktifkan</button>';
      return '<tr><td><img src="'+N.esc(N.safeUrl(c.image_url))+'" alt="" width="64" height="48" style="object-fit:cover;border-radius:8px;float:left;margin-right:.6rem" loading="lazy">'+N.esc(c.title)+'<br><small style="color:var(--muted)">'+N.esc(c.business_profiles&&c.business_profiles.name)+' / '+N.esc(c.ad_packages&&c.ad_packages.name)+'</small></td>'+
        '<td><span class="badge">'+N.esc(c.status)+'</span></td><td>'+fd(c.starts_on)+' - '+fd(c.ends_on)+'</td>'+
        '<td>'+a+'<div style="margin-top:.4rem"><select data-slot="'+c.id+'" aria-label="Slot" style="min-height:36px;background:var(--bg-soft);color:var(--white);border:1px solid var(--border);border-radius:8px">'+slots(c)+'</select></div></td></tr>';
    }).join('')+'</tbody></table></div>';
    act('[data-ok]',function(b){return sb.rpc('admin_review_campaign',{p_campaign:b.getAttribute('data-ok'),p_approve:true,p_note:null}).then(chk);});
    act('[data-no]',function(b){var n=prompt('Alasan penolakan (dilihat mitra):');if(n===null){b.disabled=false;return Promise.reject(new Error('Dibatalkan'));}return sb.rpc('admin_review_campaign',{p_campaign:b.getAttribute('data-no'),p_approve:false,p_note:n}).then(chk);});
    act('[data-pause]',function(b){return sb.from('ad_campaigns').update({status:'paused'}).eq('id',b.getAttribute('data-pause')).then(chk);});
    act('[data-resume]',function(b){return sb.from('ad_campaigns').update({status:'active'}).eq('id',b.getAttribute('data-resume')).then(chk);});
    view.querySelectorAll('[data-slot]').forEach(function(s){s.onchange=function(){sb.from('ad_campaigns').update({slot_id:s.value}).eq('id',s.getAttribute('data-slot')).then(chk).then(function(){msg('Slot diperbarui.',true);}).catch(bad);};});
  }
  function rPay(){
    if(!D.pay.length){view.innerHTML=empty('Belum ada pembayaran','Tagihan muncul setelah kampanye disetujui dan mitra membuatnya.');return;}
    view.innerHTML='<div class="table-wrap"><table class="tbl"><thead><tr><th>Kampanye</th><th>Jumlah</th><th>Status</th><th>Bukti</th><th></th></tr></thead><tbody>'+D.pay.map(function(p){
      var c=p.ad_campaigns||{};
      return '<tr><td>'+N.esc(c.title)+'<br><small style="color:var(--muted)">'+N.esc(c.business_profiles&&c.business_profiles.name)+'</small></td><td>'+N.rupiah(p.amount_idr)+'</td><td>'+N.esc(p.status)+'</td><td>'+(p.proof_url?'<a class="text-link" target="_blank" rel="noopener" href="'+N.esc(N.safeUrl(p.proof_url))+'">Lihat</a>':'-')+'</td><td>'+(p.status==='pending'?'<button class="btn btn-primary btn-sm" data-conf="'+p.id+'">Konfirmasi lunas</button>':'')+'</td></tr>';
    }).join('')+'</tbody></table></div>';
    act('[data-conf]',function(b){if(!confirm('Konfirmasi pembayaran ini sudah diterima? Iklan akan langsung aktif.')){b.disabled=false;return Promise.reject(new Error('Dibatalkan'));}return sb.rpc('admin_confirm_payment',{p_payment:b.getAttribute('data-conf')}).then(chk);});
  }
  function rBiz(){
    if(!D.biz.length){view.innerHTML=empty('Belum ada usaha','Pendaftaran mitra akan muncul di sini.');return;}
    view.innerHTML='<div class="table-wrap"><table class="tbl"><thead><tr><th>Usaha</th><th>Status</th><th>Verifikasi</th><th>Tindakan</th></tr></thead><tbody>'+D.biz.map(function(b){
      var a=[];
      if(b.status!=='published') a.push('<button class="btn btn-primary btn-sm" data-st="published" data-id="'+b.id+'">Terbitkan</button>');
      if(b.status!=='suspended') a.push('<button class="btn btn-danger btn-sm" data-st="suspended" data-id="'+b.id+'">Tangguhkan</button>');
      a.push('<button class="btn btn-outline btn-sm" data-ver="'+b.id+'" data-v="'+(b.is_verified?0:1)+'">'+(b.is_verified?'Cabut verifikasi':'Verifikasi')+'</button>');
      return '<tr><td>'+N.esc(b.name)+'<br><small style="color:var(--muted)">'+N.esc(N.categories[b.category])+'</small></td><td>'+N.esc(b.status)+'</td><td>'+(b.is_verified?'Ya':'Belum')+'</td><td>'+a.join(' ')+'</td></tr>';
    }).join('')+'</tbody></table></div>';
    act('[data-st]',function(b){return sb.from('business_profiles').update({status:b.getAttribute('data-st')}).eq('id',b.getAttribute('data-id')).then(chk);});
    act('[data-ver]',function(b){var v=b.getAttribute('data-v')==='1';return sb.from('business_profiles').update({is_verified:v,verified_at:v?new Date().toISOString():null}).eq('id',b.getAttribute('data-ver')).then(chk);});
  }
  function rCfg(){
    view.innerHTML='<h3 style="margin-top:0">Paket</h3><div class="table-wrap" style="margin-bottom:1.5rem"><table class="tbl"><thead><tr><th>Paket</th><th>Harga (Rp)</th><th>Hari</th><th>Prioritas</th><th>Aktif</th><th></th></tr></thead><tbody>'+D.pk.map(function(p){
      return '<tr data-pk="'+p.id+'"><td>'+N.esc(p.name)+'</td><td><input type="number" min="0" step="1000" value="'+p.price_idr+'" data-f="price_idr" style="width:110px"></td><td><input type="number" min="1" value="'+p.duration_days+'" data-f="duration_days" style="width:70px"></td><td><input type="number" min="1" value="'+p.priority+'" data-f="priority" style="width:70px"></td><td><input type="checkbox" '+(p.is_active?'checked':'')+' data-f="is_active"></td><td><button class="btn btn-primary btn-sm" data-savepk="'+p.id+'">Simpan</button></td></tr>';
    }).join('')+'</tbody></table></div><h3>Slot iklan</h3><div class="table-wrap"><table class="tbl"><thead><tr><th>Slot</th><th>Kapasitas</th><th>Aktif</th><th></th></tr></thead><tbody>'+D.sl.map(function(s){
      return '<tr data-sl="'+s.id+'"><td>'+N.esc(s.name)+'</td><td><input type="number" min="1" value="'+s.max_items+'" data-f="max_items" style="width:70px"></td><td><input type="checkbox" '+(s.is_active?'checked':'')+' data-f="is_active"></td><td><button class="btn btn-primary btn-sm" data-savesl="'+s.id+'">Simpan</button></td></tr>';
    }).join('')+'</tbody></table></div>';
    function vals(tr){var o={};tr.querySelectorAll('[data-f]').forEach(function(i){o[i.getAttribute('data-f')]=i.type==='checkbox'?i.checked:Number(i.value);});return o;}
    act('[data-savepk]',function(b){return sb.from('ad_packages').update(vals(b.closest('tr'))).eq('id',b.getAttribute('data-savepk')).then(chk);});
    act('[data-savesl]',function(b){return sb.from('ad_slots').update(vals(b.closest('tr'))).eq('id',b.getAttribute('data-savesl')).then(chk);});
  }
  function rRep(){
    if(!D.camp.length){view.innerHTML=empty('Belum ada data','Laporan muncul setelah ada kampanye.');return;}
    var agg={};D.st.forEach(function(s){var a=agg[s.campaign_id]=agg[s.campaign_id]||{i:0,c:0};a.i+=s.impressions;a.c+=s.clicks;});
    view.innerHTML='<div class="table-wrap"><table class="tbl"><thead><tr><th>Kampanye</th><th>Usaha</th><th>Tayangan</th><th>Klik</th><th>Rasio klik</th></tr></thead><tbody>'+D.camp.map(function(c){var a=agg[c.id]||{i:0,c:0};return '<tr><td>'+N.esc(c.title)+'</td><td>'+N.esc(c.business_profiles&&c.business_profiles.name)+'</td><td>'+a.i+'</td><td>'+a.c+'</td><td>'+(a.i?(a.c/a.i*100).toFixed(1)+'%':'-')+'</td></tr>';}).join('')+'</tbody></table></div>';
  }
})();'''

def main():
    out = {
      'bisnis.html': page('bisnis.html','Direktori Usaha Lokal Ngebel | NGEBEL','Temukan penginapan, kuliner, oleh-oleh, produk UMKM, dan jasa wisata di kawasan Telaga Ngebel, Ponorogo.','direktori',DIR_BODY,DIR_JS),
      'bisnis-detail.html': page('bisnis-detail.html','Detail Usaha | NGEBEL','Informasi usaha lokal di kawasan Telaga Ngebel: alamat, foto, peta, dan kontak.','direktori',DET_BODY,DET_JS),
      'pasang-iklan.html': page('pasang-iklan.html','Pasang Iklan Usaha di Ngebel | NGEBEL','Promosikan penginapan, kuliner, dan jasa wisata Anda kepada pengunjung Telaga Ngebel. Paket mulai Rp100.000 per bulan.','pasang-iklan',ADS_BODY,ADS_JS),
      'portal-mitra.html': page('portal-mitra.html','Portal Mitra | NGEBEL','Kelola profil usaha, iklan, pembayaran, dan statistik di Portal Mitra NGEBEL.','portal-mitra',PORTAL_BODY,PORTAL_JS,robots='noindex, nofollow'),
      'admin-iklan.html': page('admin-iklan.html','Admin NGEBEL Ads | NGEBEL','Panel admin NGEBEL Ads.','portal-mitra',ADMIN_BODY,ADMIN_JS,robots='noindex, nofollow'),
    }
    for f, html in out.items():
        open(os.path.join(os.path.dirname(__file__), '..', f), 'w', encoding='utf8').write(html)
        print('wrote', f, len(html))

if __name__ == '__main__':
    main()

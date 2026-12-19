"""Template header/footer NGEBEL (statis, SEO-friendly). Dipakai untuk memperbarui halaman publik & membuat halaman baru."""
import re

def header(current=""):
    def cur(k): return ' aria-current="page"' if current == k else ''
    biz_active = ' has-current' if current in ('direktori','pasang-iklan','portal-mitra') else ''
    return f'''<header class="site-header">
    <div class="container site-header-inner">
      <a href="index.html" class="brand" aria-label="NGEBEL Beranda">
        <div class="brand-mark">N</div>
        <div><div class="brand-name">NGEBEL</div><span class="brand-sub">Digital Tourism &amp; Local Business</span></div>
      </a>
      <button class="site-menu-toggle" id="menuToggle" aria-label="Buka navigasi" aria-expanded="false" aria-controls="siteNav">&#9776;</button>
      <nav class="site-nav" id="siteNav" aria-label="Navigasi utama">
        <a href="index.html"{cur('home')}>Beranda</a>
        <a href="explore.html"{cur('explore')}>Destinasi</a>
        <a href="map.html"{cur('map')}>Peta Wisata</a>
        <a href="panduan.html"{cur('panduan')}>Panduan</a>
        <div class="nav-drop{biz_active}">
          <button type="button" aria-expanded="false" aria-haspopup="true">Bisnis</button>
          <div class="drop-menu">
            <a href="bisnis.html"{cur('direktori')}>Direktori Usaha<small>Temukan penginapan, kuliner, dan jasa lokal</small></a>
            <a href="pasang-iklan.html"{cur('pasang-iklan')}>Pasang Iklan<small>Promosikan usaha Anda ke pengunjung Ngebel</small></a>
            <a href="portal-mitra.html"{cur('portal-mitra')}>Portal Mitra<small>Kelola bisnis, iklan, dan pembayaran</small></a>
          </div>
        </div>
        <div class="nav-drop">
          <button type="button" aria-expanded="false" aria-haspopup="true">Digital Ekosistem</button>
          <div class="drop-menu eco-menu">
            <p class="eco-title">Platform digital NGEBEL</p>
            <div class="eco-grid" id="ecoGrid"></div>
          </div>
        </div>
        <a href="about.html"{cur('about')}>Tentang</a>
        <a href="contact.html"{cur('contact')}>Kontak</a>
        <a href="https://app.ngebel.com" class="nav-cta">Portal Sistem</a>
      </nav>
    </div>
  </header>'''

def footer():
    return '''<footer class="site-footer">
    <div class="container">
      <div class="sf-grid">
        <div class="sf-about">
          <a href="index.html" class="brand"><div class="brand-mark">N</div><div><div class="brand-name">NGEBEL</div></div></a>
          <p>Platform digital untuk mengenal destinasi, usaha lokal, dan peluang di kawasan Telaga Ngebel, Ponorogo.</p>
        </div>
        <div><h4>Jelajahi</h4><a href="explore.html">Destinasi</a><a href="map.html">Peta Wisata</a><a href="panduan.html">Panduan</a></div>
        <div><h4>Bisnis</h4><a href="bisnis.html">Direktori Usaha</a><a href="pasang-iklan.html">Pasang Iklan</a><a href="portal-mitra.html">Portal Mitra</a></div>
        <div><h4>Informasi</h4><a href="about.html">Tentang Ngebel</a><a href="contact.html">Kontak</a><a href="https://app.ngebel.com">Portal Sistem</a></div>
      </div>
      <div class="sf-bottom"><span>&copy; <span id="year"></span> NGEBEL. Seluruh hak dilindungi.</span><span>Konten berlabel Promosi adalah iklan berbayar.</span></div>
    </div>
  </footer>'''

HEAD_LINKS = '<link rel="stylesheet" href="assets/css/ngebel.css">\n  '
OLD_NAV_JS = re.compile(r"(?:// *MOBILE NAVIGATION\s*)?const menuToggle[\s\S]*?getFullYear\(\);\s*", re.M)

def patch(html, current):
    html = re.sub(r'<header class="header">[\s\S]*?</header>', lambda m: header(current), html, count=1)
    html = re.sub(r'<footer>[\s\S]*?</footer>', lambda m: footer(), html, count=1)
    if 'assets/css/ngebel.css' not in html:
        html = html.replace('<style>', HEAD_LINKS + '<style>', 1)
    html = OLD_NAV_JS.sub('', html, count=1)
    if 'assets/js/ecosystem.js' not in html:
        html = html.replace('<script src="assets/js/ngebel.js"></script>','<script src="assets/js/ngebel.js"></script>\n<script src="assets/js/ecosystem.js"></script>',1)
    if 'assets/js/ngebel.js' not in html:
        html = html.replace('</body>', '<script src="assets/js/ngebel.js"></script>\n</body>', 1)
    return html

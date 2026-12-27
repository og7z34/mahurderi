/* ==========================================================================
   Mahur Deri — tek dosya uygulama
   Tasarım ve akış aynı. Veri katmanı, hata yönetimi ve onay dönüşü düzeltildi.
   ========================================================================== */

const SUPABASE_URL = 'https://byzcguokywrtqsmhqkwz.supabase.co';
const SUPABASE_KEY = 'sb_publishable_lo_r2cRa8Tec7GAHRN2eKQ_MbUrZtYf';
const CDN_GORSEL = 'https://lorienseparis.com/cdn/shop/files/';
const CANLI_ADRES = 'https://og7z34.github.io/mahurderi/';

/* ---------- kısayollar ---------- */
const $ = (s, k = document) => k.querySelector(s);
const $$ = (s, k = document) => Array.from(k.querySelectorAll(s));
const sayi = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const PARA = (v) => sayi(v).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' });
const kirp = (v, n) => String(v ?? '').trim().slice(0, n);
const KACIS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const kacis = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => KACIS[c]);
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

/* Onay bağlantısı nereye dönecek: canlıda site kökü, yerelde bulunduğun adres. */
function donusAdresi() {
  if (location.protocol === 'file:') return CANLI_ADRES;
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return location.origin + location.pathname;
  return location.origin + location.pathname;
}

let toastZaman;
function toast(mesaj) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = mesaj;
  el.classList.add('on');
  clearTimeout(toastZaman);
  toastZaman = setTimeout(() => el.classList.remove('on'), 3000);
}

function kilit(buton, metin) {
  if (!buton) return () => {};
  const eskiMetin = buton.textContent;
  const eskiDurum = buton.disabled;
  buton.disabled = true;
  if (metin) buton.textContent = metin;
  return () => { buton.disabled = eskiDurum; buton.textContent = eskiMetin; };
}

/* ---------- hata çevirisi ---------- */
const HATA_HARITA = [
  [/failed to fetch|networkerror|load failed|network request failed|fetch failed/i, 'Sunucuya ulaşılamadı.'],
  [/email rate limit exceeded|over_email_send_rate_limit/i, 'Çok fazla doğrulama e-postası gönderildi. Birkaç dakika bekleyip tekrar dene.'],
  [/email not confirmed/i, 'E-postanı henüz doğrulamadın. Gelen kutundaki bağlantıya tıkla, sonra giriş yap.'],
  [/invalid login credentials/i, 'E-posta veya şifre hatalı.'],
  [/user already registered|already been registered|already registered/i, 'Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene.'],
  [/password should be at least|password is too short/i, 'Şifre çok kısa. En az 8 karakter kullan.'],
  [/for security purposes|after \d+ seconds/i, 'Çok sık deneme yapıldı. Birkaç saniye bekleyip tekrar dene.'],
  [/jwt expired|invalid jwt|session.*expired/i, 'Oturumun sona erdi. Yeniden giriş yap.'],
  [/permission denied|row-level security/i, 'Bu kayda erişim iznin yok.']
];

const agHatasi = (hata) =>
  hata?.code === 'TIMEOUT' ||
  hata?.name === 'AuthRetryableFetchError' ||
  hata?.status === 0 ||
  /failed to fetch|network|load failed|fetch failed/i.test(hata?.message || '');

function cevir(hata, varsayilan = 'İşlem tamamlanamadı. Lütfen tekrar dene.') {
  const ham = `${hata?.message || hata || ''}`;
  console.error('[mahur]', hata?.code || '', ham, hata);
  if (hata?.code === 'TIMEOUT') return 'Sunucu 30 saniyede yanıt vermedi. Bağlantını kontrol edip tekrar dene.';
  if (hata?.code === 'KUTUPHANE_YOK') return 'Supabase kütüphanesi yüklenemedi. Sayfayı yenile.';
  for (const [kalip, mesaj] of HATA_HARITA) if (kalip.test(ham)) return mesaj;
  return varsayilan;
}

/* ---------- teşhis ---------- */
async function teshis() {
  const satirlar = [];
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/health?apikey=${SUPABASE_KEY}`, { cache: 'no-store' });
    satirlar.push(`kimlik ${r.status}`);
  } catch { satirlar.push('kimlik ulaşılamıyor'); }
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/?apikey=${SUPABASE_KEY}`, { cache: 'no-store' });
    satirlar.push(`veri ${r.status}`);
  } catch { satirlar.push('veri ulaşılamıyor'); }
  return satirlar.join(' · ');
}

function teshisDugmesiEkle() {
  if ($('#teshisBtn')) return;
  const kutu = document.createElement('div');
  kutu.className = 'mini';
  kutu.id = 'teshisBtn';
  kutu.style.cssText = 'margin-top:10px;cursor:pointer;text-decoration:underline';
  kutu.textContent = 'Bağlantıyı test et';
  kutu.onclick = async () => {
    kutu.textContent = 'Test ediliyor…';
    kutu.textContent = await teshis();
  };
  $('#authSheet .sheet-card').appendChild(kutu);
}

function onayBaglantisiEkle() {
  if ($('#onayTekrar')) return;
  const kutu = document.createElement('div');
  kutu.className = 'mini';
  kutu.id = 'onayTekrar';
  kutu.style.cssText = 'margin-top:8px;cursor:pointer;text-decoration:underline';
  kutu.textContent = 'Doğrulama e-postası gelmedi mi? Tekrar gönder';
  kutu.onclick = () => onayTekrarGonder($('#aMail').value.trim().toLowerCase());
  $('#authSheet .sheet-card').appendChild(kutu);
}

/* ---------- durum ---------- */
const durum = {
  user: null,
  urunler: [],
  sepet: [],
  kategori: 'tumu',
  sepetAcik: false,
  formAcik: false,
  siparisSuruyor: false,
  authMod: 'giris',
  authCalisiyor: false
};

const olaylar = new Map();
function dinle(ad, islev) {
  if (!olaylar.has(ad)) olaylar.set(ad, new Set());
  olaylar.get(ad).add(islev);
}
function yay(ad, veri) {
  const set = olaylar.get(ad);
  if (!set) return;
  for (const islev of set) {
    try { islev(veri); } catch (hata) { console.error('[mahur] dinleyici:', ad, hata); }
  }
}

/* ---------- istemci (tek örnek, CDN yedeği) ---------- */
let db = null;

async function istemciKur() {
  const kaynaklar = [
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm',
    'https://unpkg.com/@supabase/supabase-js@2/+esm',
    'https://esm.sh/@supabase/supabase-js@2'
  ];
  for (const kaynak of kaynaklar) {
    try {
      const mod = await import(kaynak);
      return mod.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'mahur_oturum'
        },
        global: { headers: { 'x-application-name': 'mahur-deri' } }
      });
    } catch (hata) {
      console.warn('[mahur] kütüphane kaynağı başarısız:', kaynak, hata?.message);
    }
  }
  const hata = new Error('Supabase kütüphanesi yüklenemedi');
  hata.code = 'KUTUPHANE_YOK';
  throw hata;
}

function zamanAsimi(istek, ms = 30000) {
  let zamanlayici;
  const sinir = new Promise((_, reddet) => {
    zamanlayici = setTimeout(() => {
      const hata = new Error('İstek zaman aşımına uğradı');
      hata.code = 'TIMEOUT';
      reddet(hata);
    }, ms);
  });
  return Promise.race([Promise.resolve(istek), sinir]).finally(() => clearTimeout(zamanlayici));
}

async function agTekrar(fn, deneme = 2) {
  let son;
  for (let i = 0; i <= deneme; i++) {
    try { return await fn(); }
    catch (hata) {
      son = hata;
      if (!agHatasi(hata) || i === deneme) throw hata;
      await bekle(800 * (i + 1));
    }
  }
  throw son;
}

async function authCagri(fn) {
  const sonuc = await agTekrar(fn);
  if (sonuc?.error) throw sonuc.error;
  return sonuc?.data;
}

/* ---------- yedek katalog ---------- */
const YEDEK = [
  { id: 1, slug: 'panter', name: 'Panter', category: 'cüzdan', price: 669.99, old_price: 1339.98, badge: 'yeni',
    description: 'Kabartma amblemli, çift renk hakiki deri cüzdan.', image_url: CDN_GORSEL + 'Mermer_uzerinde_panter_amblemli_deri_cuzdan-2.png?v=1797529551&width=1200',
    colors: [{ ad: 'Siyah/taba', kod: '#1a1512' }, { ad: 'Kahve', kod: '#4a2f1d' }], capacity_cards: 12, capacity_cash: '40 banknot', closure: 'Kapaklı' },
  { id: 2, slug: 'vento', name: 'Vento', category: 'cüzdan', price: 599, old_price: 1198, badge: '',
    description: 'Çıtçıtlı kapak, on kart gözü ve banknot bölmesi.', image_url: CDN_GORSEL + 'loriense-vento-genis.jpg?v=1797984129&width=2400',
    colors: [{ ad: 'Taba', kod: '#b07a45' }, { ad: 'Fildişi', kod: '#e8dcc8' }, { ad: 'Siyah', kod: '#17130f' }], capacity_cards: 10, capacity_cash: '50 banknot', closure: 'Çıtçıtlı kapak' },
  { id: 3, slug: 'nero', name: 'Nero', category: 'kartlık', price: 499.99, old_price: 999.98, badge: '',
    description: 'Yalnız kart taşıyanlar için ince, sert kartlık.', image_url: CDN_GORSEL + 'Mermer_uzerinde_acik_siyah_kartlik-1.png?v=1797540701&width=900',
    colors: [{ ad: 'Siyah', kod: '#141110' }, { ad: 'Kahve', kod: '#3a271a' }], capacity_cards: 10, capacity_cash: 'Yok', closure: 'İkiye katlanır' },
  { id: 4, slug: 'milano', name: 'Milano', category: 'çanta', price: 1699, old_price: 3398, badge: '',
    description: 'Fermuarlı el çantası, üç renkte.', image_url: CDN_GORSEL + 'Espresso_kahverengi_LORIENSE_deri_clutch.png?v=1797844883&width=1200',
    colors: [{ ad: 'Espresso', kod: '#3b241a' }, { ad: 'Taba', kod: '#a06b3d' }, { ad: 'Siyah', kod: '#131010' }], capacity_cards: 0, capacity_cash: 'İç bölme', closure: 'Fermuar' },
  { id: 5, slug: 'kanguru', name: 'Kanguru', category: 'cüzdan', price: 579.99, old_price: 1159.98, badge: '',
    description: 'Klasik erkek cüzdanı, iki renk.', image_url: CDN_GORSEL + 'Krem_mermerde_acik_kestane_deri_cuzdan-3.png?v=1797530613&width=900',
    colors: [{ ad: 'Kestane', kod: '#5a3520' }, { ad: 'Siyah', kod: '#151110' }], capacity_cards: 7, capacity_cash: '50 banknot', closure: 'İkiye katlanır' },
  { id: 6, slug: 'magno', name: 'Magno', category: 'cüzdan', price: 629.99, old_price: 1259.98, badge: '',
    description: 'Mıknatıslı kapak, az kart ve biraz nakit.', image_url: CDN_GORSEL + '64680b82-19fd-4da5-b118-b24c07037767.png?v=1797538889&width=900',
    colors: [{ ad: 'Koyu kahve', kod: '#3b2a1e' }, { ad: 'Taba', kod: '#a26c3e' }], capacity_cards: 4, capacity_cash: '25 banknot', closure: 'Mıknatıslı' },
  { id: 7, slug: 'ravel', name: 'Ravel', category: 'kartlık', price: 529.99, old_price: 1059.98, badge: '',
    description: 'Kemerli kartlık, kimliğin için şeffaf göz.', image_url: CDN_GORSEL + 'loriense-uclu-genis-2.jpg?v=1797985835&width=2400',
    colors: [{ ad: 'Tütün', kod: '#7a4a24' }], capacity_cards: 7, capacity_cash: '—', closure: 'Kemerli' },
  { id: 8, slug: 'duo', name: 'Duo', category: 'kartlık', price: 549.99, old_price: 1099.98, badge: '',
    description: 'Çıtçıtlı kartlık, iki renk bir arada.', image_url: CDN_GORSEL + 'Siyah_ve_taba_DUO_kartlik-1.png?v=1797531444&width=1200',
    colors: [{ ad: 'Siyah/taba', kod: '#1a1512' }], capacity_cards: 9, capacity_cash: '2.000 TL’ye kadar', closure: 'Çıtçıtlı' }
];

function renkleriCoz(ham) {
  let liste = ham;
  if (typeof liste === 'string') { try { liste = JSON.parse(liste); } catch { liste = []; } }
  if (!Array.isArray(liste)) return [];
  return liste.map((r) => {
    if (typeof r === 'string') return { ad: kirp(r, 40), kod: '#8a7a68' };
    return { ad: kirp(r?.ad, 40), kod: kirp(r?.kod, 24) || '#8a7a68' };
  }).filter((r) => r.ad);
}

function normalize(satir) {
  if (!satir || satir.id == null) return null;
  const id = Number(satir.id);
  const fiyat = sayi(satir.price);
  const ad = kirp(satir.name, 80);
  if (!Number.isFinite(id) || id <= 0 || fiyat <= 0 || !ad) return null;
  return {
    id,
    slug: kirp(satir.slug, 80) || String(id),
    name: ad,
    category: kirp(satir.category, 40),
    description: kirp(satir.description, 400),
    price: fiyat,
    old_price: sayi(satir.old_price) > fiyat ? sayi(satir.old_price) : 0,
    image_url: kirp(satir.image_url, 500),
    colors: renkleriCoz(satir.colors),
    capacity_cards: sayi(satir.capacity_cards),
    capacity_cash: kirp(satir.capacity_cash, 40),
    closure: kirp(satir.closure, 40),
    badge: kirp(satir.badge, 24)
  };
}

const yedekListe = () => YEDEK.map(normalize).filter(Boolean);

async function urunleriYukle() {
  try {
    const { data, error } = await zamanAsimi(
      db.from('products')
        .select('id,slug,name,category,description,price,old_price,image_url,colors,capacity_cards,capacity_cash,closure,badge,sort,active')
        .eq('active', true)
        .order('sort', { ascending: true })
        .order('id', { ascending: true })
    );
    if (error) throw error;
    const liste = (data || []).map(normalize).filter(Boolean);
    durum.urunler = liste.length ? liste : yedekListe();
  } catch (hata) {
    console.error('[mahur] ürünler yüklenemedi:', hata);
    durum.urunler = yedekListe();
  }
}

const urunBul = (id) => durum.urunler.find((p) => p.id === Number(id)) || null;

/* ---------- sepet ---------- */
const AZAMI_ADET = 20;
const sepetAnahtar = () => 'mahur_sepet_' + (durum.user ? durum.user.id : 'misafir');

function sepetTemizleSatir(satir) {
  if (!satir) return null;
  const id = Number(satir.id);
  const fiyat = sayi(satir.fiyat);
  if (!Number.isFinite(id) || id <= 0 || fiyat <= 0) return null;
  return {
    id,
    ad: kirp(satir.ad, 80) || 'Ürün',
    fiyat,
    resim: kirp(satir.resim, 500),
    renk: kirp(satir.renk, 40),
    adet: Math.min(AZAMI_ADET, Math.max(1, Math.trunc(sayi(satir.adet)) || 1))
  };
}

function sepetYukle() {
  let ham = [];
  try { ham = JSON.parse(localStorage.getItem(sepetAnahtar()) || '[]'); } catch { ham = []; }
  if (!Array.isArray(ham)) ham = [];
  durum.sepet = ham.map(sepetTemizleSatir).filter(Boolean);
  yay('sepet');
}

function sepetKaydet() {
  try { localStorage.setItem(sepetAnahtar(), JSON.stringify(durum.sepet)); }
  catch (hata) { console.error(hata); toast('Sepet kaydedilemedi.'); }
  yay('sepet');
}

const toplam = () => Math.round(durum.sepet.reduce((t, i) => t + i.fiyat * i.adet, 0) * 100) / 100;

function sepeteEkle(id, adet = 1, renk = null) {
  const urun = urunBul(id);
  if (!urun) { toast('Ürün bulunamadı.'); return; }
  const secili = kirp(renk ?? urun.colors?.[0]?.ad ?? '', 40);
  const mevcut = durum.sepet.find((i) => i.id === urun.id && i.renk === secili);
  if (mevcut) {
    if (mevcut.adet >= AZAMI_ADET) { toast(`Bir renkten en çok ${AZAMI_ADET} adet alınabilir.`); acSepet(); return; }
    mevcut.adet = Math.min(AZAMI_ADET, mevcut.adet + Math.max(1, adet));
  } else {
    durum.sepet.push({ id: urun.id, ad: urun.name, fiyat: urun.price, resim: urun.image_url, renk: secili, adet: Math.min(AZAMI_ADET, Math.max(1, adet)) });
  }
  sepetKaydet();
  toast(`${urun.name} sepete eklendi`);
  acSepet();
}

function adetDegistir(sira, fark) {
  const satir = durum.sepet[sira];
  if (!satir) return;
  const yeni = satir.adet + fark;
  if (yeni < 1) durum.sepet.splice(sira, 1);
  else if (yeni > AZAMI_ADET) { toast(`Bir renkten en çok ${AZAMI_ADET} adet alınabilir.`); return; }
  else satir.adet = yeni;
  sepetKaydet();
}

function satirSil(sira) {
  if (!durum.sepet[sira]) return;
  durum.sepet.splice(sira, 1);
  sepetKaydet();
}

function sepetiBosalt(yayinla = true) {
  durum.sepet = [];
  try {
    localStorage.removeItem(sepetAnahtar());
    localStorage.removeItem('mahur_not');
    localStorage.removeItem('mahur_paket');
    localStorage.removeItem('mahur_bekleyen_siparis');
  } catch (hata) { console.error(hata); }
  if (yayinla) yay('sepet');
}

function misafirSepetiBirlestir() {
  let ham = [];
  try { ham = JSON.parse(localStorage.getItem('mahur_sepet_misafir') || '[]'); } catch { ham = []; }
  if (!Array.isArray(ham) || !ham.length) return;
  for (const parca of ham.map(sepetTemizleSatir).filter(Boolean)) {
    const mevcut = durum.sepet.find((i) => i.id === parca.id && i.renk === parca.renk);
    if (mevcut) mevcut.adet = Math.min(AZAMI_ADET, mevcut.adet + parca.adet);
    else durum.sepet.push(parca);
  }
  try { localStorage.removeItem('mahur_sepet_misafir'); } catch (hata) { console.error(hata); }
  sepetKaydet();
}

const notOku = () => { try { return kirp(localStorage.getItem('mahur_not') || '', 140); } catch { return ''; } };
const notYaz = (v) => { try { localStorage.setItem('mahur_not', kirp(v, 140)); } catch (hata) { console.error(hata); } };
const paketOku = () => { try { return localStorage.getItem('mahur_paket') === 'standart' ? 'standart' : 'hediye'; } catch { return 'hediye'; } };
const paketYaz = (v) => { try { localStorage.setItem('mahur_paket', v === 'standart' ? 'standart' : 'hediye'); } catch (hata) { console.error(hata); } };

function rozetGuncelle() {
  const rozet = $('#count');
  if (rozet) rozet.textContent = String(durum.sepet.reduce((t, i) => t + i.adet, 0));
}

function cizSepet() {
  const dbody = $('#dbody');
  const dfoot = $('#dfoot');
  durum.formAcik = false;

  if (!durum.sepet.length) {
    dbody.innerHTML = '<div class="empty">Sepet boş.<br>Koleksiyondan bir parça seç.</div>';
    dfoot.innerHTML = '<button class="btn block ghost" id="kapat2">Koleksiyona dön</button>';
    $('#kapat2').onclick = kapatSepet;
    return;
  }

  dbody.innerHTML = durum.sepet.map((i, sira) => `
    <div class="line">
      <img src="${kacis(i.resim)}" alt="">
      <div class="li"><b>${kacis(i.ad)}</b><span>${kacis(i.renk)}</span>
        <div class="qty">
          <button data-az="${sira}" aria-label="Azalt">−</button><span>${i.adet}</span><button data-cok="${sira}" aria-label="Artır">+</button>
          <button data-sil="${sira}" style="width:auto;border:none;margin-left:auto;color:var(--muted);font-size:11.5px">kaldır</button>
        </div>
      </div>
      <div style="font-size:13px;font-weight:500">${PARA(i.fiyat * i.adet)}</div>
    </div>`).join('') + `
    <label for="not">Hediye notu (en çok 140 karakter)</label>
    <textarea id="not" maxlength="140" rows="2" placeholder="Her gün yanında taşıyacağın bir şey olsun istedim.">${kacis(notOku())}</textarea>
    <label for="paket">Teslimat</label>
    <select id="paket">
      <option value="hediye"${paketOku() === 'hediye' ? ' selected' : ''}>Hediye kutusunda gönder</option>
      <option value="standart"${paketOku() === 'standart' ? ' selected' : ''}>Standart paket</option>
    </select>`;

  dfoot.innerHTML = `<div class="tot"><span>Ara toplam</span><span>${PARA(toplam())}</span></div>
    <button class="btn block" id="odev">Sipariş talebi gönder</button>
    <div class="mini">${durum.user ? 'Ödeme alınmaz, talebin kaydedilir.' : 'Devam etmek için giriş yapman gerekir.'}</div>`;

  $('#not').oninput = (o) => notYaz(o.target.value);
  $('#paket').onchange = (o) => paketYaz(o.target.value);
  $('#odev').onclick = () => {
    if (!durum.user) {
      try { localStorage.setItem('mahur_bekleyen_siparis', '1'); } catch (hata) { console.error(hata); }
      yay('giris-iste', 'Sipariş vermek için önce giriş yap.');
      return;
    }
    yay('form-iste');
  };

  $$('[data-az]', dbody).forEach((b) => (b.onclick = () => adetDegistir(Number(b.dataset.az), -1)));
  $$('[data-cok]', dbody).forEach((b) => (b.onclick = () => adetDegistir(Number(b.dataset.cok), 1)));
  $$('[data-sil]', dbody).forEach((b) => (b.onclick = () => satirSil(Number(b.dataset.sil))));
}

function acSepet() {
  durum.sepetAcik = true;
  $('#drawer').classList.add('on');
  $('#overlay').classList.add('on');
  cizSepet();
}

function kapatSepet() {
  durum.sepetAcik = false;
  durum.formAcik = false;
  $('#drawer').classList.remove('on');
  $('#overlay').classList.remove('on');
}

/* ---------- onay dönüşü ---------- */
function adresTemizle() {
  try {
    const temiz = location.origin + location.pathname + location.search.replace(/[?&](code|error|error_code|error_description|type)=[^&]*/g, '');
    history.replaceState({}, '', location.origin + location.pathname);
  } catch (hata) { console.error(hata); }
}

async function onayDonusu() {
  const url = new URL(location.href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const kod = url.searchParams.get('code');
  const hataKodu = url.searchParams.get('error_code') || hash.get('error_code');
  const hataAciklama = url.searchParams.get('error_description') || hash.get('error_description');

  if (hataKodu) {
    const mesaj = /expired/i.test(`${hataKodu} ${hataAciklama}`)
      ? 'Doğrulama bağlantısının süresi dolmuş. Yeni bağlantı isteyebilirsin.'
      : 'Doğrulama bağlantısı geçersiz. Yeniden kayıt deneyebilirsin.';
    setTimeout(() => {
      toast(mesaj);
      authAc('giris', mesaj);
    }, 300);
    adresTemizle();
    return;
  }

  if (kod) {
    try {
      const { error } = await db.auth.exchangeCodeForSession(kod);
      if (error) throw error;
      toast('E-posta adresin doğrulandı');
    } catch (hata) {
      console.error('[mahur] kod değişimi:', hata);
      toast('Doğrulama tamamlanamadı. Giriş yapmayı dene.');
    }
    adresTemizle();
    return;
  }

  if (hash.get('access_token') || hash.get('type') === 'signup') {
    setTimeout(() => {
      toast('E-posta adresin doğrulandı');
      adresTemizle();
    }, 900);
  }
}

/* ---------- kimlik ---------- */
const MAIL_KALIBI = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function authKapat() {
  $('#authSheet').classList.remove('on');
  $('#aPass').value = '';
  $('#authErr').textContent = '';
}

function authAc(mod = 'giris', mesaj) {
  durum.authMod = mod;
  const giris = mod === 'giris';
  $('#authTitle').textContent = giris ? 'Giriş yap' : 'Kayıt ol';
  $('#authSubmit').textContent = giris ? 'Giriş yap' : 'Hesap oluştur';
  $('#authSub').textContent = mesaj || (giris ? 'Sepetin ve siparişlerin hesabına bağlanır.' : 'Sipariş verebilmek için kısa bir hesap aç.');
  $('#authSwap').innerHTML = giris ? 'Hesabın yok mu? <b>Kayıt ol</b>' : 'Hesabın var mı? <b>Giriş yap</b>';
  $('#authErr').textContent = '';
  $('#authSwap').querySelector('b').onclick = () => authAc(giris ? 'kayit' : 'giris', mesaj);
  $('#aPass').setAttribute('autocomplete', giris ? 'current-password' : 'new-password');
  $('#authSheet').classList.add('on');
  teshisDugmesiEkle();
  onayBaglantisiEkle();
  setTimeout(() => $('#aMail').focus(), 50);
}

function authDogrula(mail, sifre) {
  if (!mail) return 'E-posta adresini yaz.';
  if (!MAIL_KALIBI.test(mail)) return 'Geçerli bir e-posta adresi yaz (örn. ad@site.com).';
  if (!sifre) return 'Şifreni yaz.';
  if (durum.authMod === 'kayit') {
    if (sifre.length < 8) return 'Şifre en az 8 karakter olmalı.';
    if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(sifre) || !/\d/.test(sifre)) return 'Şifre en az bir harf ve bir rakam içermeli.';
  }
  return '';
}

async function agHatasiniAnlat(hata) {
  if (!agHatasi(hata)) return cevir(hata);
  const ayrinti = await teshis();
  return `Sunucuya ulaşılamadı. Tarayıcı supabase.co adresini engelliyor olabilir — reklam engelleyicisini/Brave Shields'i kapat, VPN'i kapat veya başka bir ağ dene. (${ayrinti})`;
}

async function onayTekrarGonder(mail) {
  if (!db) return;
  if (!mail || !MAIL_KALIBI.test(mail)) {
    $('#authErr').textContent = 'Önce geçerli e-posta adresini yaz.';
    return;
  }
  const birak = kilit($('#authSubmit'), 'Gönderiliyor…');
  try {
    await authCagri(() => db.auth.resend({
      type: 'signup',
      email: mail,
      options: { emailRedirectTo: donusAdresi() }
    }));
    $('#authErr').textContent = '';
    $('#authSub').textContent = 'Yeni doğrulama bağlantısı gönderildi. Gelen kutunu kontrol et.';
    toast('Doğrulama e-postası tekrar gönderildi');
  } catch (hata) {
    $('#authErr').textContent = cevir(hata, 'E-posta gönderilemedi.');
  } finally {
    birak();
  }
}

async function girisYap() {
  if (durum.authCalisiyor || !db) return;
  const mail = $('#aMail').value.trim().toLowerCase();
  const sifre = $('#aPass').value;
  const hataMetni = authDogrula(mail, sifre);
  if (hataMetni) { $('#authErr').textContent = hataMetni; return; }

  durum.authCalisiyor = true;
  const birak = kilit($('#authSubmit'), durum.authMod === 'giris' ? 'Giriş yapılıyor…' : 'Hesap açılıyor…');
  $('#authErr').textContent = '';

  try {
    if (durum.authMod === 'giris') {
      await authCagri(() => db.auth.signInWithPassword({ email: mail, password: sifre }));
      authKapat();
      toast('Giriş yapıldı');
      return;
    }

    const data = await authCagri(() => db.auth.signUp({
      email: mail,
      password: sifre,
      options: { emailRedirectTo: donusAdresi() }
    }));

    const zatenVar = data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0;
    if (zatenVar) {
      $('#authErr').textContent = 'Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene.';
      return;
    }

    if (!data?.session) {
      $('#authSub').textContent = 'Doğrulama bağlantısı e-postana gitti. Bağlantıya tıkladığında bu sayfaya dönecek ve oturum açılacak.';
      $('#aPass').value = '';
      toast('Doğrulama e-postası gönderildi');
      return;
    }

    authKapat();
    toast('Hesap açıldı');
  } catch (hata) {
    const zamanAsimiOldu = hata?.code === 'TIMEOUT';
    $('#authErr').textContent = zamanAsimiOldu
      ? 'İstek 30 saniyede dönmedi. E-posta gönderimi takılmış olabilir; hesabın oluştuysa giriş yapmayı dene.'
      : await agHatasiniAnlat(hata);
  } finally {
    durum.authCalisiyor = false;
    birak();
  }
}

async function cikisYap() {
  if (!db) return;
  try {
    await authCagri(() => db.auth.signOut());
    toast('Çıkış yapıldı');
  } catch (hata) {
    toast(await agHatasiniAnlat(hata));
  }
}

async function oturumYukle() {
  try {
    const data = await authCagri(() => db.auth.getSession());
    durum.user = data?.session?.user ?? null;
  } catch (hata) {
    console.error('[mahur] oturum okunamadı:', hata);
    durum.user = null;
  }
  yay('oturum', durum.user);
}

function authBaslat() {
  db.auth.onAuthStateChange((_olay, oturum) => {
    const yeni = oturum?.user ?? null;
    const degisti = (yeni?.id ?? null) !== (durum.user?.id ?? null);
    durum.user = yeni;
    if (degisti) setTimeout(() => yay('oturum', yeni), 0);
  });
}

/* ---------- hesap ---------- */
const DURUM_ETIKET = {
  yeni: 'Yeni', hazirlaniyor: 'Hazırlanıyor', kargoda: 'Kargoda',
  teslim: 'Teslim edildi', teslim_edildi: 'Teslim edildi', iptal: 'İptal', iade: 'İade'
};
const durumEtiket = (s) => DURUM_ETIKET[String(s || '').toLowerCase()] || String(s || '—');

let hesapYukleniyor = false;

async function hesapAc() {
  if (!durum.user || !db) return;
  const govde = $('#accBody');
  $('#accMail').textContent = durum.user.email || '—';
  govde.innerHTML = '<div class="empty">Yükleniyor…</div>';
  $('#accountSheet').classList.add('on');
  if (hesapYukleniyor) return;
  hesapYukleniyor = true;

  try {
    const { data, error } = await zamanAsimi(
      db.from('orders')
        .select('id,code,status,total,created_at,order_items(name,qty,color)')
        .eq('user_id', durum.user.id)
        .order('created_at', { ascending: false })
    );
    if (error) throw error;

    if (!data || !data.length) {
      govde.innerHTML = '<div class="empty">Henüz sipariş talebin yok.</div>';
      return;
    }

    govde.innerHTML = data.map((siparis) => {
      const kalemler = (siparis.order_items || [])
        .map((k) => `<li>${k.qty} × ${kacis(k.name)}${k.color ? ` · ${kacis(k.color)}` : ''}</li>`)
        .join('');
      return `<div class="ord">
        <div class="oh"><span class="oc">${kacis(siparis.code)}</span><span class="st">${kacis(durumEtiket(siparis.status))}</span></div>
        <div style="color:var(--muted);font-size:12px">${new Date(siparis.created_at).toLocaleDateString('tr-TR')} · ${PARA(siparis.total)}</div>
        <ul>${kalemler || '<li>Kalem bilgisi yok</li>'}</ul>
      </div>`;
    }).join('');
  } catch (hata) {
    console.error('[mahur] siparişler:', hata);
    govde.innerHTML = `<div class="empty">${kacis(cevir(hata, 'Siparişler yüklenemedi.'))}</div>`;
  } finally {
    hesapYukleniyor = false;
  }
}

/* ---------- sipariş ---------- */
const HARFLER = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function kodUret() {
  const bayt = crypto.getRandomValues(new Uint8Array(4));
  let govde = '';
  for (const b of bayt) govde += HARFLER[b % HARFLER.length];
  return 'MHR-' + govde;
}

const rpcYok = (hata) =>
  hata?.code === 'PGRST202' || hata?.code === '404' ||
  /could not find the function|function .* does not exist/i.test(hata?.message || '');

async function ikiAdimda(ana, kalemler) {
  let sonHata = null;
  for (let deneme = 0; deneme < 3; deneme++) {
    const { data, error } = await zamanAsimi(
      db.from('orders').insert({ ...ana, code: kodUret() }).select('id,code,total').single()
    );
    if (error) {
      if (error.code === '23505') { sonHata = error; continue; }
      throw error;
    }
    const { error: kalemHatasi } = await zamanAsimi(
      db.from('order_items').insert(kalemler.map((k) => ({ ...k, order_id: data.id })))
    );
    if (kalemHatasi) {
      try { await zamanAsimi(db.from('orders').delete().eq('id', data.id)); }
      catch (e) { console.error('[mahur] yarım sipariş temizlenemedi:', data.id, e); }
      throw kalemHatasi;
    }
    return data;
  }
  throw sonHata || new Error('Sipariş numarası üretilemedi');
}

async function siparisOlustur(ana, kalemler) {
  try {
    const { data, error } = await zamanAsimi(
      db.rpc('mahur_siparis_olustur', { p_order: { ...ana, code: kodUret() }, p_items: kalemler })
    );
    if (error) throw error;
    return data;
  } catch (hata) {
    if (rpcYok(hata)) {
      console.warn('[mahur] RPC yok, iki aşamalı yola geçiliyor.');
      return await ikiAdimda(ana, kalemler);
    }
    throw hata;
  }
}

function formAc() {
  if (!durum.user) {
    try { localStorage.setItem('mahur_bekleyen_siparis', '1'); } catch (hata) { console.error(hata); }
    yay('giris-iste', 'Sipariş vermek için önce giriş yap.');
    return;
  }
  if (!durum.sepet.length) { toast('Sepet boş.'); return; }

  durum.formAcik = true;
  $('#dbody').innerHTML = `
    <div class="f2">
      <div><label for="ad">Ad soyad</label><input id="ad" autocomplete="name"></div>
      <div><label for="tel">Telefon</label><input id="tel" inputmode="tel" autocomplete="tel" placeholder="05xx xxx xx xx"></div>
    </div>
    <div class="f2">
      <div><label for="il">İl</label><input id="il" autocomplete="address-level1"></div>
      <div><label for="ep">E-posta</label><input id="ep" type="email" autocomplete="email" value="${kacis(durum.user.email || '')}"></div>
    </div>
    <label for="adres">Adres</label><textarea id="adres" rows="3" autocomplete="street-address"></textarea>
    <div style="font-size:12.5px;color:var(--muted);margin-top:14px">${durum.sepet.length} kalem · ${PARA(toplam())}</div>
    <div class="err" id="hata"></div>`;

  $('#dfoot').innerHTML = '<button class="btn block" id="gonder">Talebi tamamla</button><button class="btn block ghost" id="geri" style="margin-top:8px">Sepete dön</button>';
  $('#geri').onclick = cizSepet;
  $('#gonder').onclick = gonder;
}

async function gonder() {
  if (durum.siparisSuruyor || !db) return;

  const ad = kirp($('#ad').value, 80);
  const tel = kirp($('#tel').value, 24).replace(/[\s()\-.]/g, '');
  const il = kirp($('#il').value, 60);
  const ep = kirp($('#ep').value, 120).toLowerCase();
  const adres = kirp($('#adres').value, 500);
  const hataEl = $('#hata');

  if (!durum.user) return yay('giris-iste', 'Oturum bulunamadı, yeniden giriş yap.');
  if (!durum.sepet.length) { hataEl.textContent = 'Sepet boş, önce ürün ekle.'; return; }
  if (ad.length < 3) { hataEl.textContent = 'Ad soyad en az 3 karakter olmalı.'; return; }
  if (tel.replace(/\D/g, '').length < 10) { hataEl.textContent = 'Geçerli bir telefon numarası yaz.'; return; }
  if (il.length < 2) { hataEl.textContent = 'İl alanını doldur.'; return; }
  if (ep && !MAIL_KALIBI.test(ep)) { hataEl.textContent = 'E-posta adresi geçersiz.'; return; }
  if (adres.length < 8) { hataEl.textContent = 'Adresi biraz daha açık yaz (en az 8 karakter).'; return; }
  if (toplam() <= 0) { hataEl.textContent = 'Sepet toplamı geçersiz.'; return; }

  durum.siparisSuruyor = true;
  hataEl.textContent = '';
  const birak = kilit($('#gonder'), 'Kaydediliyor…');

  try {
    const ana = {
      user_id: durum.user.id,
      customer_name: ad,
      phone: tel,
      email: ep || null,
      city: il,
      address: adres,
      gift_note: notOku() || null,
      delivery: paketOku(),
      total: toplam(),
      status: 'yeni'
    };
    const kalemler = durum.sepet.map((i) => ({
      product_id: i.id, name: i.ad, price: i.fiyat, qty: i.adet, color: i.renk || null
    }));

    const sonuc = await siparisOlustur(ana, kalemler);
    const kod = sonuc?.code || '—';

    sepetiBosalt(false);
    yay('sepet');

    $('#dbody').innerHTML = `<div class="done"><div class="eyebrow">Talebin alındı</div><div class="code">${kacis(kod)}</div>
      <p style="font-size:13px;color:var(--muted)">Sipariş numaran bu. "Hesabım"dan takip edebilirsin.</p></div>`;
    $('#dfoot').innerHTML = '<button class="btn block" id="kapat3">Tamam</button>';
    $('#kapat3').onclick = kapatSepet;
    toast('Sipariş talebin kaydedildi');
  } catch (hata) {
    hataEl.textContent = agHatasi(hata)
      ? await agHatasiniAnlat(hata)
      : cevir(hata, 'Sipariş kaydedilemedi. Bilgilerin kaybolmadı, tekrar deneyebilirsin.');
  } finally {
    durum.siparisSuruyor = false;
    birak();
  }
}

async function takip() {
  const cikti = $('#trackOut');
  const kod = kirp($('#trackCode').value, 24).toUpperCase();
  if (!kod) { cikti.textContent = 'Sipariş numarasını yaz.'; return; }
  if (!durum.user) { cikti.textContent = 'Takip için giriş yap.'; return; }
  if (!db) { cikti.textContent = 'Bağlantı kurulamadı, sayfayı yenile.'; return; }

  cikti.textContent = 'Sorgulanıyor…';
  try {
    const { data, error } = await zamanAsimi(
      db.from('orders').select('code,status,created_at').eq('code', kod).eq('user_id', durum.user.id).maybeSingle()
    );
    if (error) throw error;
    if (!data) { cikti.textContent = 'Bu numaraya ait bir sipariş bulunamadı.'; return; }
    cikti.innerHTML = `${kacis(data.code)} · ${new Date(data.created_at).toLocaleDateString('tr-TR')} · <b>${kacis(durumEtiket(data.status))}</b>`;
  } catch (hata) {
    cikti.textContent = cevir(hata, 'Sipariş sorgulanamadı, tekrar dene.');
  }
}

/* ---------- arayüz ---------- */
const grid = $('#grid');
const modal = $('#modal');

function kartHTML(p) {
  const yedekGorsel = `https://picsum.photos/seed/${kacis(encodeURIComponent(p.slug))}/900/1125`;
  const resim = p.image_url
    ? `<img src="${kacis(p.image_url)}" alt="${kacis(p.name)} deri ${kacis(p.category)}" loading="lazy" onerror="this.onerror=null;this.src='${yedekGorsel}'">`
    : `<img src="${yedekGorsel}" alt="${kacis(p.name)}" loading="lazy">`;
  return `<article class="card" data-id="${p.id}">
    <div class="ph">${resim}${p.badge ? `<span class="tag">${kacis(p.badge)}</span>` : ''}</div>
    <h3>${kacis(p.name)}</h3><p class="desc">${kacis(p.description)}</p>
    <div class="price">${PARA(p.price)}${p.old_price ? `<s>${PARA(p.old_price)}</s>` : ''}</div>
    <div class="row"><button class="btn ekle" data-id="${p.id}">Sepete ekle</button>
      <button class="fav" data-fav="${p.id}" aria-label="Favori">♡</button></div>
  </article>`;
}

function listele() {
  const liste = durum.kategori === 'tumu' ? durum.urunler : durum.urunler.filter((p) => p.category === durum.kategori);
  grid.innerHTML = liste.length
    ? liste.map(kartHTML).join('')
    : '<div class="empty" style="grid-column:1/-1">Bu kategoride ürün yok.</div>';
  $('#secCount').textContent = String(liste.length).padStart(2, '0') + ' parça';
}

function kapatModal() {
  modal.classList.remove('on');
  modal.innerHTML = '';
  document.body.style.overflow = '';
}

function detay(id) {
  const p = urunBul(id);
  if (!p) return;
  const renkler = p.colors.length ? p.colors : [{ ad: 'Standart', kod: '#8a7a68' }];

  modal.innerHTML = `<img src="${kacis(p.image_url)}" alt="${kacis(p.name)}">
    <div class="info"><button class="x" id="mClose">×</button>
      <div class="eyebrow">${kacis(p.category)}</div><h2>${kacis(p.name)}</h2>
      <p class="md">${kacis(p.description)}</p>
      <div class="price" style="font-size:18px">${PARA(p.price)}${p.old_price ? `<s>${PARA(p.old_price)}</s>` : ''}</div>
      <label>Renk</label>
      <div class="swatches">${renkler.map((c, i) => `<button class="sw ${i === 0 ? 'on' : ''}" data-renk="${kacis(c.ad)}" aria-label="${kacis(c.ad)}"><i style="background:${kacis(c.kod)}"></i></button>`).join('')}</div>
      <ul class="specs">
        <li><span>Kart gözü</span><b>${p.capacity_cards || '—'}</b></li>
        <li><span>Nakit</span><b>${kacis(p.capacity_cash) || '—'}</b></li>
        <li><span>Kapanış</span><b>${kacis(p.closure) || '—'}</b></li>
        <li><span>Malzeme</span><b>Hakiki deri</b></li>
      </ul>
      <button class="btn block" id="mEkle">Sepete ekle</button>
      <div class="mini">2 yıl atölye garantisi · 14 gün iade</div>
    </div>`;

  modal.classList.add('on');
  document.body.style.overflow = 'hidden';

  let secili = renkler[0].ad;
  $$('.sw', modal).forEach((b) => {
    b.onclick = () => {
      $$('.sw', modal).forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      secili = b.dataset.renk;
    };
  });
  $('#mEkle').onclick = () => { sepeteEkle(p.id, 1, secili); kapatModal(); };
  $('#mClose').onclick = kapatModal;
}

/* ---------- olay bağlama ---------- */
function basligiGuncelle() {
  const buton = $('#authBtn');
  if (durum.user) { buton.textContent = 'Hesabım'; buton.onclick = hesapAc; }
  else { buton.textContent = 'Giriş'; buton.onclick = () => authAc('giris'); }
}

dinle('oturum', (kullanici) => {
  basligiGuncelle();
  if (kullanici) misafirSepetiBirlestir();
  sepetYukle();
  rozetGuncelle();

  if (kullanici) {
    let bekleyen = false;
    try { bekleyen = localStorage.getItem('mahur_bekleyen_siparis') === '1'; } catch { bekleyen = false; }
    if (bekleyen) {
      try { localStorage.removeItem('mahur_bekleyen_siparis'); } catch (hata) { console.error(hata); }
      if (durum.sepet.length) setTimeout(() => { acSepet(); formAc(); }, 250);
    }
  }
});

dinle('sepet', () => {
  rozetGuncelle();
  if (durum.sepetAcik && !durum.formAcik) cizSepet();
});
dinle('form-iste', formAc);
dinle('giris-iste', (mesaj) => authAc('giris', mesaj));

grid.addEventListener('click', (olay) => {
  const ekle = olay.target.closest('.ekle');
  if (ekle) { sepeteEkle(Number(ekle.dataset.id)); return; }
  const fav = olay.target.closest('[data-fav]');
  if (fav) { const acik = fav.classList.toggle('on'); fav.textContent = acik ? '♥' : '♡'; return; }
  const kart = olay.target.closest('.card');
  if (kart) detay(Number(kart.dataset.id));
});

$('#tabs').addEventListener('click', (olay) => {
  const sekme = olay.target.closest('.tab');
  if (!sekme) return;
  $$('.tab').forEach((x) => x.classList.remove('on'));
  sekme.classList.add('on');
  durum.kategori = sekme.dataset.cat;
  listele();
});

$('#openCart').onclick = acSepet;
$('#closeCart').onclick = kapatSepet;
$('#overlay').onclick = kapatSepet;
$('#authClose').onclick = authKapat;
$('#authSubmit').onclick = girisYap;
$('#trackBtn').onclick = takip;
$('#accClose').onclick = () => $('#accountSheet').classList.remove('on');
$('#logout').onclick = async () => {
  const b = $('#logout');
  b.disabled = true;
  try { await cikisYap(); $('#accountSheet').classList.remove('on'); }
  finally { b.disabled = false; }
};

$('#trackCode').addEventListener('keydown', (o) => { if (o.key === 'Enter') { o.preventDefault(); takip(); } });
$('#aPass').addEventListener('keydown', (o) => { if (o.key === 'Enter') { o.preventDefault(); girisYap(); } });

document.addEventListener('keydown', (o) => {
  if (o.key !== 'Escape') return;
  if (modal.classList.contains('on')) kapatModal();
  else if ($('#drawer').classList.contains('on')) kapatSepet();
});

window.addEventListener('online', () => toast('Bağlantı geri geldi'));
window.addEventListener('offline', () => toast('Bağlantı kesildi'));
window.addEventListener('unhandledrejection', (o) => console.error('[mahur] yakalanmamış Promise:', o.reason));

/* ---------- açılış ---------- */
basligiGuncelle();

try {
  db = await istemciKur();
  authBaslat();
  await onayDonusu();
  await oturumYukle();
  await urunleriYukle();
} catch (hata) {
  console.error('[mahur] açılış:', hata);
  durum.urunler = yedekListe();
  grid.insertAdjacentHTML('beforebegin',
    `<div class="empty">${kacis(cevir(hata, 'Bağlantı kurulamadı. Sayfayı yenile.'))}</div>`);
}

listele();
rozetGuncelle();
sepetYukle();

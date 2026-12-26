/* ---------- AYARLAR ---------- */
const SUPABASE_URL = 'https://byzcguokywrtqsmhqkwz.supabase.co';
const SUPABASE_KEY = 'sb_publishable_lo_r2cRa8Tec7GAHRN2eKQ_MbUrZtYf';
const PARA = n => n.toLocaleString('tr-TR', {style:'currency', currency:'TRY'});

const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
const db = createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = s => document.querySelector(s);
const grid = $('#grid'), dbody = $('#dbody'), dfoot = $('#dfoot'), modal = $('#modal');
const toastEl = $('#toast');
const toast = m => { toastEl.textContent = m; toastEl.classList.add('on'); setTimeout(() => toastEl.classList.remove('on'), 2200); };

/* ---------- YEDEK VERİ ---------- */
const CDN = 'https://lorienseparis.com/cdn/shop/files/';
const YEDEK = [
  {id:1, slug:'panter', name:'Panter', category:'cüzdan', price:669.99, old_price:1339.98, badge:'yeni',
   description:'Kabartma amblemli, çift renk hakiki deri cüzdan.', image_url:CDN+'Mermer_uzerinde_panter_amblemli_deri_cuzdan-2.png?v=1797529551&width=1200',
   colors:[{ad:'Siyah/taba',kod:'#1a1512'},{ad:'Kahve',kod:'#4a2f1d'}], capacity_cards:12, capacity_cash:'40 banknot', closure:'Kapaklı'},
  {id:2, slug:'vento', name:'Vento', category:'cüzdan', price:599, old_price:1198, badge:'',
   description:'Çıtçıtlı kapak, on kart gözü ve banknot bölmesi.', image_url:CDN+'loriense-vento-genis.jpg?v=1797984129&width=2400',
   colors:[{ad:'Taba',kod:'#b07a45'},{ad:'Fildişi',kod:'#e8dcc8'},{ad:'Siyah',kod:'#17130f'}], capacity_cards:10, capacity_cash:'50 banknot', closure:'Çıtçıtlı kapak'},
  {id:3, slug:'nero', name:'Nero', category:'kartlık', price:499.99, old_price:999.98, badge:'',
   description:'Yalnız kart taşıyanlar için ince, sert kartlık.', image_url:CDN+'Mermer_uzerinde_acik_siyah_kartlik-1.png?v=1797540701&width=900',
   colors:[{ad:'Siyah',kod:'#141110'},{ad:'Kahve',kod:'#3a271a'}], capacity_cards:10, capacity_cash:'Yok', closure:'İkiye katlanır'},
  {id:4, slug:'milano', name:'Milano', category:'çanta', price:1699, old_price:3398, badge:'',
   description:'Fermuarlı el çantası, üç renkte.', image_url:CDN+'Espresso_kahverengi_LORIENSE_deri_clutch.png?v=1797844883&width=1200',
   colors:[{ad:'Espresso',kod:'#3b241a'},{ad:'Taba',kod:'#a06b3d'},{ad:'Siyah',kod:'#131010'}], capacity_cards:0, capacity_cash:'İç bölme', closure:'Fermuar'},
  {id:5, slug:'kanguru', name:'Kanguru', category:'cüzdan', price:579.99, old_price:1159.98, badge:'',
   description:'Klasik erkek cüzdanı, iki renk.', image_url:CDN+'Krem_mermerde_acik_kestane_deri_cuzdan-3.png?v=1797530613&width=900',
   colors:[{ad:'Kestane',kod:'#5a3520'},{ad:'Siyah',kod:'#151110'}], capacity_cards:7, capacity_cash:'50 banknot', closure:'İkiye katlanır'},
  {id:6, slug:'magno', name:'Magno', category:'cüzdan', price:629.99, old_price:1259.98, badge:'',
   description:'Mıknatıslı kapak, az kart ve biraz nakit.', image_url:CDN+'64680b82-19fd-4da5-b118-b24c07037767.png?v=1797538889&width=900',
   colors:[{ad:'Koyu kahve',kod:'#3b2a1e'},{ad:'Taba',kod:'#a26c3e'}], capacity_cards:4, capacity_cash:'25 banknot', closure:'Mıknatıslı'},
  {id:7, slug:'ravel', name:'Ravel', category:'kartlık', price:529.99, old_price:1059.98, badge:'',
   description:'Kemerli kartlık, kimliğin için şeffaf göz.', image_url:CDN+'loriense-uclu-genis-2.jpg?v=1797985835&width=2400',
   colors:[{ad:'Tütün',kod:'#7a4a24'}], capacity_cards:7, capacity_cash:'—', closure:'Kemerli'},
  {id:8, slug:'duo', name:'Duo', category:'kartlık', price:549.99, old_price:1099.98, badge:'',
   description:'Çıtçıtlı kartlık, iki renk bir arada.', image_url:CDN+'Siyah_ve_taba_DUO_kartlik-1.png?v=1797531444&width=1200',
   colors:[{ad:'Siyah/taba',kod:'#1a1512'}], capacity_cards:9, capacity_cash:'2.000 TL’ye kadar', closure:'Çıtçıtlı'}
];

/* ---------- DURUM ---------- */
let urunler = YEDEK.slice();
let user = null;
let sepet = [];
let aktifKategori = 'tumu';

const sepetKey = () => 'mahur_sepet_' + (user ? user.id : 'misafir');
const sepetYukle = () => { try { sepet = JSON.parse(localStorage.getItem(sepetKey()) || '[]'); } catch { sepet = []; } };
const sepetKaydet = () => { localStorage.setItem(sepetKey(), JSON.stringify(sepet)); rozet(); cizSepet(); };
const rozet = () => { $('#count').textContent = sepet.reduce((a, i) => a + i.adet, 0); };

/* ---------- OTURUM ---------- */
async function oturumYukle() {
  const { data } = await db.auth.getSession();
  user = data.session?.user ?? null;
  baslikGuncelle(); sepetYukle(); rozet();
}

function baslikGuncelle() {
  const b = $('#authBtn');
  if (user) { b.textContent = 'Hesabım'; b.onclick = hesapAc; }
  else { b.textContent = 'Giriş'; b.onclick = () => authAc('giris'); }
}

db.auth.onAuthStateChange((_e, s) => { user = s?.user ?? null; baslikGuncelle(); sepetYukle(); rozet(); });

/* ---------- GİRİŞ / KAYIT ---------- */
let authMod = 'giris';
function authAc(mod, mesaj) {
  authMod = mod;
  $('#authTitle').textContent = mod === 'giris' ? 'Giriş yap' : 'Kayıt ol';
  $('#authSubmit').textContent = mod === 'giris' ? 'Giriş yap' : 'Hesap oluştur';
  $('#authSub').textContent = mesaj || (mod === 'giris' ? 'Sepetin ve siparişlerin hesabına bağlanır.' : 'Sipariş verebilmek için kısa bir hesap aç.');
  $('#authSwap').innerHTML = mod === 'giris' ? 'Hesabın yok mu? <b>Kayıt ol</b>' : 'Hesabın var mı? <b>Giriş yap</b>';
  $('#authErr').textContent = '';
  $('#authSwap').querySelector('b').onclick = () => authAc(mod === 'giris' ? 'kayit' : 'giris', mesaj);
  $('#authSheet').classList.add('on');
}
const authKapat = () => { $('#authSheet').classList.remove('on'); $('#aPass').value = ''; };
$('#authClose').onclick = authKapat;

$('#authSubmit').onclick = async () => {
  const mail = $('#aMail').value.trim(), pass = $('#aPass').value;
  if (!mail.includes('@') || pass.length < 6) { $('#authErr').textContent = 'Geçerli e-posta ve en az 6 karakterli şifre gir.'; return; }
  const btn = $('#authSubmit'); btn.disabled = true;
  const { error } = authMod === 'giris'
    ? await db.auth.signInWithPassword({ email: mail, password: pass })
    : await db.auth.signUp({ email: mail, password: pass });
  btn.disabled = false;
  if (error) { $('#authErr').textContent = error.message; return; }
  const misafir = JSON.parse(localStorage.getItem('mahur_sepet_misafir') || '[]');
  authKapat();
  if (misafir.length) {
    sepetYukle();
    misafir.forEach(m => { const v = sepet.find(i => i.id === m.id && i.renk === m.renk); v ? v.adet += m.adet : sepet.push(m); });
    localStorage.removeItem('mahur_sepet_misafir');
    sepetKaydet();
  }
  toast(authMod === 'kayit' ? 'Hesap açıldı' : 'Giriş yapıldı');
  $('#aPass').value = '';
};

/* ---------- HESABIM ---------- */
async function hesapAc() {
  $('#accMail').textContent = user.email;
  $('#accBody').innerHTML = '<div class="empty">Yükleniyor…</div>';
  $('#accountSheet').classList.add('on');
  const { data, error } = await db.from('orders')
    .select('code, status, total, created_at, order_items(name, qty)')
    .order('created_at', { ascending: false });
  if (error) { $('#accBody').innerHTML = '<div class="empty">Siparişler yüklenemedi.</div>'; return; }
  if (!data.length) { $('#accBody').innerHTML = '<div class="empty">Henüz sipariş talebin yok.</div>'; return; }
  $('#accBody').innerHTML = data.map(o => `
    <div class="ord">
      <div class="oh"><span class="oc">${o.code}</span><span class="st">${o.status}</span></div>
      <div style="color:var(--muted);font-size:12px">${new Date(o.created_at).toLocaleDateString('tr-TR')} · ${PARA(o.total)}</div>
      <ul>${(o.order_items || []).map(i => `<li>${i.qty} × ${i.name}</li>`).join('')}</ul>
    </div>`).join('');
}
$('#accClose').onclick = () => $('#accountSheet').classList.remove('on');
$('#logout').onclick = async () => { await db.auth.signOut(); $('#accountSheet').classList.remove('on'); toast('Çıkış yapıldı'); };

/* ---------- ÜRÜNLER ---------- */
async function veriYukle() {
  const { data, error } = await db.from('products').select('*').eq('active', true).order('sort');
  if (!error && data?.length) urunler = data;
}

const kartHTML = p => `<article class="card" data-id="${p.id}">
  <div class="ph"><img src="${p.image_url || ''}" alt="${p.name} deri ${p.category}" loading="lazy"
    onerror="this.onerror=null;this.src='https://picsum.photos/seed/${p.slug}/900/1125'">
    ${p.badge ? `<span class="tag">${p.badge}</span>` : ''}</div>
  <h3>${p.name}</h3><p class="desc">${p.description || ''}</p>
  <div class="price">${PARA(p.price)}${p.old_price ? `<s>${PARA(p.old_price)}</s>` : ''}</div>
  <div class="row"><button class="btn ekle" data-id="${p.id}">Sepete ekle</button>
    <button class="fav" data-fav="${p.id}" aria-label="Favori">♡</button></div>
</article>`;

function listele() {
  const liste = aktifKategori === 'tumu' ? urunler : urunler.filter(p => p.category === aktifKategori);
  grid.innerHTML = liste.map(kartHTML).join('');
  $('#secCount').textContent = String(liste.length).padStart(2, '0') + ' parça';
}

grid.addEventListener('click', e => {
  const ekleBtn = e.target.closest('.ekle');
  if (ekleBtn) { sepeteEkle(Number(ekleBtn.dataset.id)); return; }
  const fav = e.target.closest('[data-fav]');
  if (fav) { fav.classList.toggle('on'); fav.textContent = fav.classList.contains('on') ? '♥' : '♡'; return; }
  const kart = e.target.closest('.card');
  if (kart) detay(Number(kart.dataset.id));
});

$('#tabs').addEventListener('click', e => {
  const t = e.target.closest('.tab'); if (!t) return;
  document.querySelectorAll('.tab').forEach(x => x.classList.remove('on'));
  t.classList.add('on'); aktifKategori = t.dataset.cat; listele();
});

/* ---------- SEPET ---------- */
function sepeteEkle(id, adet = 1, renk = null) {
  const p = urunler.find(x => x.id === id); if (!p) return;
  const r = renk || (p.colors?.[0]?.ad ?? '');
  const v = sepet.find(i => i.id === id && i.renk === r);
  if (v) v.adet += adet; else sepet.push({ id, ad: p.name, fiyat: p.price, resim: p.image_url, renk: r, adet });
  sepetKaydet(); toast(`${p.name} sepete eklendi`); acSepet();
}

function cizSepet() {
  if (!sepet.length) {
    dbody.innerHTML = '<div class="empty">Sepet boş.<br>Koleksiyondan bir parça seç.</div>';
    dfoot.innerHTML = '<button class="btn block ghost" id="kapat2">Koleksiyona dön</button>';
    $('#kapat2').onclick = kapatSepet; return;
  }
  dbody.innerHTML = sepet.map((i, ix) => `
    <div class="line">
      <img src="${i.resim || ''}" alt="">
      <div class="li"><b>${i.ad}</b><span>${i.renk}</span>
        <div class="qty"><button data-az="${ix}">−</button><span>${i.adet}</span><button data-cok="${ix}">+</button>
          <button data-sil="${ix}" style="width:auto;border:none;margin-left:auto;color:var(--muted);font-size:11.5px">kaldır</button></div>
      </div>
      <div style="font-size:13px;font-weight:500">${PARA(i.fiyat * i.adet)}</div>
    </div>`).join('') + `
    <label for="not">Hediye notu (en çok 140 karakter)</label>
    <textarea id="not" maxlength="140" rows="2" placeholder="Her gün yanında taşıyacağın bir şey olsun istedim.">${localStorage.getItem('mahur_not') || ''}</textarea>
    <label for="paket">Teslimat</label>
    <select id="paket"><option value="hediye">Hediye kutusunda gönder</option><option value="standart">Standart paket</option></select>`;

  const toplam = sepet.reduce((a, i) => a + i.fiyat * i.adet, 0);
  dfoot.innerHTML = `<div class="tot"><span>Ara toplam</span><span>${PARA(toplam)}</span></div>
    <button class="btn block" id="odev">Sipariş talebi gönder</button>
    <div class="mini">${user ? 'Ödeme alınmaz, talebin kaydedilir.' : 'Devam etmek için giriş yapman gerekir.'}</div>`;
  $('#odev').onclick = () => { if (!user) return authAc('giris', 'Sipariş vermek için önce giriş yap.'); formAc(); };
  $('#not').oninput = e => localStorage.setItem('mahur_not', e.target.value);
  dbody.querySelectorAll('[data-az]').forEach(b => b.onclick = () => { const i = sepet[+b.dataset.az]; i.adet > 1 ? i.adet-- : sepet.splice(+b.dataset.az, 1); sepetKaydet(); });
  dbody.querySelectorAll('[data-cok]').forEach(b => b.onclick = () => { sepet[+b.dataset.cok].adet++; sepetKaydet(); });
  dbody.querySelectorAll('[data-sil]').forEach(b => b.onclick = () => { sepet.splice(+b.dataset.sil, 1); sepetKaydet(); });
}

const acSepet = () => { $('#drawer').classList.add('on'); $('#overlay').classList.add('on'); cizSepet(); };
const kapatSepet = () => { $('#drawer').classList.remove('on'); $('#overlay').classList.remove('on'); };
$('#openCart').onclick = acSepet;
$('#closeCart').onclick = kapatSepet;
$('#overlay').onclick = kapatSepet;

/* ---------- SİPARİŞ ---------- */
function formAc() {
  const toplam = sepet.reduce((a, i) => a + i.fiyat * i.adet, 0);
  dbody.innerHTML = `
    <div class="f2">
      <div><label for="ad">Ad soyad</label><input id="ad"></div>
      <div><label for="tel">Telefon</label><input id="tel" inputmode="tel" placeholder="05xx xxx xx xx"></div>
    </div>
    <div class="f2">
      <div><label for="il">İl</label><input id="il"></div>
      <div><label for="ep">E-posta</label><input id="ep" type="email" value="${user.email}"></div>
    </div>
    <label for="adres">Adres</label><textarea id="adres" rows="3"></textarea>
    <div style="font-size:12.5px;color:var(--muted);margin-top:14px">${sepet.length} kalem · ${PARA(toplam)}</div>
    <div class="err" id="hata"></div>`;
  dfoot.innerHTML = '<button class="btn block" id="gonder">Talebi tamamla</button><button class="btn block ghost" id="geri" style="margin-top:8px">Sepete dön</button>';
  $('#geri').onclick = cizSepet;
  $('#gonder').onclick = gonder;
}

async function gonder() {
  const ad = $('#ad').value.trim(), tel = $('#tel').value.replace(/\s/g, ''), il = $('#il').value.trim(), adres = $('#adres').value.trim();
  if (ad.length < 3 || tel.length < 10 || !il || adres.length < 8) { $('#hata').textContent = 'Ad, telefon, il ve adres alanlarını doldur.'; return; }
  const btn = $('#gonder'); btn.disabled = true; btn.textContent = 'Kaydediliyor…';

  const kod = 'MHR-' + Math.random().toString(36).slice(2, 5).toUpperCase() + Date.now().toString(36).slice(-4).toUpperCase();
  const kayit = {
    user_id: user.id, code: kod, customer_name: ad, phone: tel, email: $('#ep').value.trim() || null,
    city: il, address: adres, gift_note: localStorage.getItem('mahur_not') || null,
    delivery: $('#paket')?.value || 'hediye', total: sepet.reduce((a, i) => a + i.fiyat * i.adet, 0), status: 'yeni',
    order_items: sepet.map(i => ({ product_id: i.id, name: i.ad, price: i.fiyat, qty: i.adet, color: i.renk }))
  };
  const { error } = await db.from('orders').insert(kayit);
  if (error) { $('#hata').textContent = error.message; btn.disabled = false; btn.textContent = 'Talebi tamamla'; return; }

  sepet = []; sepetKaydet(); localStorage.removeItem('mahur_not');
  dbody.innerHTML = `<div class="done"><div class="eyebrow">Talebin alındı</div><div class="code">${kod}</div>
    <p style="font-size:13px;color:var(--muted)">Sipariş numaran bu. "Hesabım"dan takip edebilirsin.</p></div>`;
  dfoot.innerHTML = '<button class="btn block" id="kapat3">Tamam</button>';
  $('#kapat3').onclick = kapatSepet;
}

/* ---------- DETAY ---------- */
function detay(id) {
  const p = urunler.find(x => x.id === id); if (!p) return;
  modal.innerHTML = `<img src="${p.image_url || ''}" alt="${p.name}">
    <div class="info"><button class="x" id="mClose">×</button>
      <div class="eyebrow">${p.category}</div><h2>${p.name}</h2>
      <p class="md">${p.description || ''}</p>
      <div class="price" style="font-size:18px">${PARA(p.price)}${p.old_price ? `<s>${PARA(p.old_price)}</s>` : ''}</div>
      <label>Renk</label>
      <div class="swatches">${(p.colors || []).map((c, i) => `<button class="sw ${i === 0 ? 'on' : ''}" data-renk="${c.ad}"><i style="background:${c.kod}"></i></button>`).join('')}</div>
      <ul class="specs">
        <li><span>Kart gözü</span><b>${p.capacity_cards || '—'}</b></li>
        <li><span>Nakit</span><b>${p.capacity_cash || '—'}</b></li>
        <li><span>Kapanış</span><b>${p.closure || '—'}</b></li>
        <li><span>Malzeme</span><b>Hakiki deri</b></li>
      </ul>
      <button class="btn block" id="mEkle">Sepete ekle</button>
      <div class="mini">2 yıl atölye garantisi · 14 gün iade</div>
    </div>`;
  modal.classList.add('on'); document.body.style.overflow = 'hidden';
  let secili = p.colors?.[0]?.ad || '';
  modal.querySelectorAll('.sw').forEach(b => b.onclick = () => {
    modal.querySelectorAll('.sw').forEach(x => x.classList.remove('on')); b.classList.add('on'); secili = b.dataset.renk;
  });
  $('#mEkle').onclick = () => { sepeteEkle(p.id, 1, secili); kapatModal(); };
  $('#mClose').onclick = kapatModal;
}
const kapatModal = () => { modal.classList.remove('on'); modal.innerHTML = ''; document.body.style.overflow = ''; };

/* ---------- TAKİP ---------- */
$('#trackBtn').onclick = async () => {
  const kod = $('#trackCode').value.trim().toUpperCase(), out = $('#trackOut');
  if (!kod) return;
  if (!user) { out.textContent = 'Takip için giriş yap.'; return; }
  const { data, error } = await db.from('orders').select('code,status,created_at').eq('code', kod).maybeSingle();
  out.innerHTML = error || !data ? 'Kayıt bulunamadı.' : `${data.code} · ${new Date(data.created_at).toLocaleDateString('tr-TR')} · <b>${data.status}</b>`;
};

/* ---------- BAŞLAT ---------- */
await oturumYukle();
await veriYukle();
listele();

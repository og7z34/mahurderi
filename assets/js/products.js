import { $, PARA, esc, toast, agHatasi } from './core.js';
import { durum } from './state.js';
import { dbAl, zamanli } from './supabase.js';
import { sepeteEkle } from './cart.js';

const CDN = 'https://lorienseparis.com/cdn/shop/files/';

const YEDEK = [
  { id: 1, slug: 'panter', name: 'Panter', category: 'cüzdan', price: 669.99, old_price: 1339.98, badge: 'yeni',
    description: 'Kabartma amblemli, çift renk hakiki deri cüzdan.', image_url: CDN + 'Mermer_uzerinde_panter_amblemli_deri_cuzdan-2.png?v=1797529551&width=1200',
    colors: [{ ad: 'Siyah/taba', kod: '#1a1512' }, { ad: 'Kahve', kod: '#4a2f1d' }], capacity_cards: 12, capacity_cash: '40 banknot', closure: 'Kapaklı' },
  { id: 2, slug: 'vento', name: 'Vento', category: 'cüzdan', price: 599, old_price: 1198, badge: '',
    description: 'Çıtçıtlı kapak, on kart gözü ve banknot bölmesi.', image_url: CDN + 'loriense-vento-genis.jpg?v=1797984129&width=2400',
    colors: [{ ad: 'Taba', kod: '#b07a45' }, { ad: 'Fildişi', kod: '#e8dcc8' }, { ad: 'Siyah', kod: '#17130f' }], capacity_cards: 10, capacity_cash: '50 banknot', closure: 'Çıtçıtlı kapak' },
  { id: 3, slug: 'nero', name: 'Nero', category: 'kartlık', price: 499.99, old_price: 999.98, badge: '',
    description: 'Yalnız kart taşıyanlar için ince, sert kartlık.', image_url: CDN + 'Mermer_uzerinde_acik_siyah_kartlik-1.png?v=1797540701&width=900',
    colors: [{ ad: 'Siyah', kod: '#141110' }, { ad: 'Kahve', kod: '#3a271a' }], capacity_cards: 10, capacity_cash: 'Yok', closure: 'İkiye katlanır' },
  { id: 4, slug: 'milano', name: 'Milano', category: 'çanta', price: 1699, old_price: 3398, badge: '',
    description: 'Fermuarlı el çantası, üç renkte.', image_url: CDN + 'Espresso_kahverengi_LORIENSE_deri_clutch.png?v=1797844883&width=1200',
    colors: [{ ad: 'Espresso', kod: '#3b241a' }, { ad: 'Taba', kod: '#a06b3d' }, { ad: 'Siyah', kod: '#131010' }], capacity_cards: 0, capacity_cash: 'İç bölme', closure: 'Fermuar' },
  { id: 5, slug: 'kanguru', name: 'Kanguru', category: 'cüzdan', price: 579.99, old_price: 1159.98, badge: '',
    description: 'Klasik erkek cüzdanı, iki renk.', image_url: CDN + 'Krem_mermerde_acik_kestane_deri_cuzdan-3.png?v=1797530613&width=900',
    colors: [{ ad: 'Kestane', kod: '#5a3520' }, { ad: 'Siyah', kod: '#151110' }], capacity_cards: 7, capacity_cash: '50 banknot', closure: 'İkiye katlanır' },
  { id: 6, slug: 'magno', name: 'Magno', category: 'cüzdan', price: 629.99, old_price: 1259.98, badge: '',
    description: 'Mıknatıslı kapak, az kart ve biraz nakit.', image_url: CDN + '64680b82-19fd-4da5-b118-b24c07037767.png?v=1797538889&width=900',
    colors: [{ ad: 'Koyu kahve', kod: '#3b2a1e' }, { ad: 'Taba', kod: '#a26c3e' }], capacity_cards: 4, capacity_cash: '25 banknot', closure: 'Mıknatıslı' },
  { id: 7, slug: 'ravel', name: 'Ravel', category: 'kartlık', price: 529.99, old_price: 1059.98, badge: '',
    description: 'Kemerli kartlık, kimliğin için şeffaf göz.', image_url: CDN + 'loriense-uclu-genis-2.jpg?v=1797985835&width=2400',
    colors: [{ ad: 'Tütün', kod: '#7a4a24' }], capacity_cards: 7, capacity_cash: '—', closure: 'Kemerli' },
  { id: 8, slug: 'duo', name: 'Duo', category: 'kartlık', price: 549.99, old_price: 1099.98, badge: '',
    description: 'Çıtçıtlı kartlık, iki renk bir arada.', image_url: CDN + 'Siyah_ve_taba_DUO_kartlik-1.png?v=1797531444&width=1200',
    colors: [{ ad: 'Siyah/taba', kod: '#1a1512' }], capacity_cards: 9, capacity_cash: '2.000 TL’ye kadar', closure: 'Çıtçıtlı' }
];

const duzelt = p => {
  const id = Number(p?.id);
  const fiyat = Number(p?.price);
  if (!Number.isFinite(id) || !Number.isFinite(fiyat) || !p?.name) return null;
  return {
    id,
    slug: String(p.slug ?? id),
    name: String(p.name),
    category: String(p.category ?? ''),
    description: String(p.description ?? ''),
    price: fiyat,
    old_price: Number.isFinite(Number(p.old_price)) ? Number(p.old_price) : null,
    image_url: String(p.image_url ?? ''),
    colors: Array.isArray(p.colors)
      ? p.colors.filter(c => c && c.ad).map(c => ({ ad: String(c.ad), kod: String(c.kod || '#8a8a8a') }))
      : [],
    capacity_cards: Number.isFinite(Number(p.capacity_cards)) ? Number(p.capacity_cards) : 0,
    capacity_cash: String(p.capacity_cash ?? ''),
    closure: String(p.closure ?? ''),
    badge: String(p.badge ?? '')
  };
};

export async function urunleriYukle() {
  try {
    const db = await dbAl();
    const { data, error } = await zamanli(
      db.from('products')
        .select('id,slug,name,category,description,price,old_price,image_url,colors,capacity_cards,capacity_cash,closure,badge,sort,active')
        .eq('active', true)
        .order('sort', { ascending: true })
        .order('id', { ascending: true })
    );
    if (error) throw error;

    const liste = (data || []).map(duzelt).filter(Boolean);
    if (!liste.length) throw new Error('Aktif ürün bulunamadı.');

    durum.urunler = liste;
    durum.gercekVeri = true;
  } catch (e) {
    console.error('[ürünler]', e);
    durum.urunler = YEDEK.map(duzelt).filter(Boolean);
    durum.gercekVeri = false;
    toast(agHatasi(e) ? 'Bağlantı kurulamadı, ürünler yerel listeden gösteriliyor.' : 'Ürünler yüklenemedi, yerel liste gösteriliyor.');
  }
}

const kartHTML = p => `<article class="card" data-id="${p.id}">
  <div class="ph"><img src="${esc(p.image_url)}" alt="${esc(p.name)} deri ${esc(p.category)}" loading="lazy"
    onerror="this.onerror=null;this.src='https://picsum.photos/seed/${encodeURIComponent(p.slug)}/900/1125'">
    ${p.badge ? `<span class="tag">${esc(p.badge)}</span>` : ''}</div>
  <h3>${esc(p.name)}</h3><p class="desc">${esc(p.description)}</p>
  <div class="price">${PARA(p.price)}${p.old_price ? `<s>${PARA(p.old_price)}</s>` : ''}</div>
  <div class="row"><button class="btn ekle" data-id="${p.id}">Sepete ekle</button>
    <button class="fav" data-fav="${p.id}" aria-label="Favori">♡</button></div>
</article>`;

export function listele() {
  const grid = $('#grid');
  if (!grid) return;
  const liste = durum.aktifKategori === 'tumu'
    ? durum.urunler
    : durum.urunler.filter(p => p.category === durum.aktifKategori);

  grid.innerHTML = liste.length
    ? liste.map(kartHTML).join('')
    : '<div class="empty" style="grid-column:1/-1">Bu kategoride parça yok.</div>';

  $('#secCount').textContent = String(liste.length).padStart(2, '0') + ' parça';
}

export function detay(id) {
  const p = durum.urunler.find(x => x.id === Number(id));
  if (!p) return;
  const modal = $('#modal');

  modal.innerHTML = `<img src="${esc(p.image_url)}" alt="${esc(p.name)}">
    <div class="info"><button class="x" id="mClose" aria-label="Kapat">×</button>
      <div class="eyebrow">${esc(p.category)}</div><h2>${esc(p.name)}</h2>
      <p class="md">${esc(p.description)}</p>
      <div class="price" style="font-size:18px">${PARA(p.price)}${p.old_price ? `<s>${PARA(p.old_price)}</s>` : ''}</div>
      <label>Renk</label>
      <div class="swatches">${p.colors.map((c, i) => `<button class="sw ${i === 0 ? 'on' : ''}" data-renk="${esc(c.ad)}"><i style="background:${esc(c.kod)}"></i></button>`).join('')}</div>
      <ul class="specs">
        <li><span>Kart gözü</span><b>${esc(p.capacity_cards || '—')}</b></li>
        <li><span>Nakit</span><b>${esc(p.capacity_cash || '—')}</b></li>
        <li><span>Kapanış</span><b>${esc(p.closure || '—')}</b></li>
        <li><span>Malzeme</span><b>Hakiki deri</b></li>
      </ul>
      <button class="btn block" id="mEkle">Sepete ekle</button>
      <div class="mini">2 yıl atölye garantisi · 14 gün iade</div>
    </div>`;

  modal.classList.add('on');
  document.body.style.overflow = 'hidden';

  let secili = p.colors[0]?.ad || '';
  modal.querySelectorAll('.sw').forEach(b => {
    b.onclick = () => {
      modal.querySelectorAll('.sw').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      secili = b.dataset.renk;
    };
  });

  $('#mEkle').onclick = () => { sepeteEkle(p.id, 1, secili); kapatModal(); };
  $('#mClose').onclick = kapatModal;
}

export function kapatModal() {
  const modal = $('#modal');
  modal.classList.remove('on');
  modal.innerHTML = '';
  document.body.style.overflow = '';
}

export function bagla() {
  const grid = $('#grid');

  grid.addEventListener('click', e => {
    const ekle = e.target.closest('.ekle');
    if (ekle) { sepeteEkle(Number(ekle.dataset.id)); return; }

    const fav = e.target.closest('[data-fav]');
    if (fav) {
      fav.classList.toggle('on');
      fav.textContent = fav.classList.contains('on') ? '♥' : '♡';
      return;
    }

    const kart = e.target.closest('.card');
    if (kart) detay(kart.dataset.id);
  });

  $('#tabs').addEventListener('click', e => {
    const t = e.target.closest('.tab');
    if (!t) return;
    document.querySelectorAll('.tab').forEach(x => x.classList.remove('on'));
    t.classList.add('on');
    durum.aktifKategori = t.dataset.cat;
    listele();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#modal').classList.contains('on')) kapatModal();
  });
}

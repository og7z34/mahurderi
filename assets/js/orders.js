import { $, PARA, esc, toast, depo, hataMetni, GECERLI_EP, agHatasi } from './core.js';
import { durum, sepetKaydet } from './state.js';
import { dbAl, zamanli } from './supabase.js';
import { cizSepet, kapatSepet, rozetGuncelle } from './cart.js';
import { authAc } from './auth.js';

let gonderiyor = false;

const siparisHatasi = e => {
  const m = e?.message || '';
  if (/AUTH_REQUIRED/i.test(m)) return 'Oturum bulunamadı, tekrar giriş yap.';
  if (/EMPTY_CART/i.test(m)) return 'Sepetin boş.';
  if (/MISSING_FIELDS/i.test(m)) return 'Zorunlu alanları doldur.';
  if (/duplicate|23505/i.test(m)) return 'Sipariş kodu çakıştı, tekrar dene.';
  if (/permission denied/i.test(m)) return 'Sipariş kaydedilemedi, tekrar giriş yap.';
  if (agHatasi(e)) return 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.';
  return hataMetni(e, 'Sipariş oluşturulamadı. Tekrar dene.');
};

function basariPaneli(kod) {
  const dbody = $('#dbody');
  const dfoot = $('#dfoot');
  dbody.innerHTML = `<div class="done"><div class="eyebrow">Talebin alındı</div>
    <div class="code">${esc(kod)}</div>
    <p style="font-size:13px;color:var(--muted)">Sipariş numaran bu. "Hesabım"dan takip edebilirsin.</p></div>`;
  dfoot.innerHTML = '<button class="btn block" id="kapat3">Tamam</button>';
  $('#kapat3').onclick = kapatSepet;
}

export async function gonder() {
  if (gonderiyor) return;

  const hata = $('#hata');
  const yaz = m => { if (hata) hata.textContent = m; };

  const ad = ($('#ad')?.value || '').trim();
  const tel = ($('#tel')?.value || '').replace(/\s/g, '');
  const il = ($('#il')?.value || '').trim();
  const ep = ($('#ep')?.value || '').trim();
  const adres = ($('#adres')?.value || '').trim();

  if (ad.length < 3) return yaz('Ad soyad en az 3 karakter olmalı.');
  if (tel.replace(/\D/g, '').length < 10) return yaz('Geçerli bir telefon numarası gir.');
  if (!il) return yaz('İl alanını doldur.');
  if (adres.length < 8) return yaz('Adresi biraz daha açık yaz.');
  if (ep && !GECERLI_EP.test(ep)) return yaz('E-posta biçimi hatalı.');
  if (!durum.sepet.length) return yaz('Sepetin boş.');
  if (!durum.user) { authAc('giris', 'Sipariş vermek için önce giriş yap.'); return; }

  const btn = $('#gonder');
  gonderiyor = true;
  if (btn) { btn.disabled = true; btn.textContent = 'Kaydediliyor…'; }
  yaz('');

  try {
    const db = await dbAl();
    const { data, error } = await zamanli(db.rpc('create_order', {
      p_order: {
        customer_name: ad,
        phone: tel,
        email: ep || null,
        city: il,
        address: adres,
        gift_note: (durum.not || '').slice(0, 140) || null,
        delivery: durum.teslimat === 'standart' ? 'standart' : 'hediye'
      },
      p_items: durum.sepet.map(i => ({
        product_id: i.id,
        name: i.ad,
        price: i.fiyat,
        qty: i.adet,
        color: i.renk
      }))
    }));

    if (error) throw error;
    if (!data || typeof data !== 'string') throw new Error('Sipariş kodu alınamadı.');

    durum.sepet = [];
    sepetKaydet();
    rozetGuncelle();
    depo.sil('mahur_not');
    durum.not = '';
    basariPaneli(data);
  } catch (e) {
    console.error('[sipariş]', e);
    yaz(siparisHatasi(e));
    if (btn) { btn.disabled = false; btn.textContent = 'Talebi tamamla'; }
  } finally {
    gonderiyor = false;
  }
}

export async function takipEt() {
  const kod = ($('#trackCode')?.value || '').trim().toUpperCase();
  const out = $('#trackOut');
  if (!kod) { out.textContent = 'Takip kodu gir.'; return; }
  if (!durum.user) { out.textContent = 'Takip için giriş yap.'; return; }

  out.textContent = 'Sorgulanıyor…';
  try {
    const db = await dbAl();
    const { data, error } = await zamanli(
      db.from('orders').select('code,status,created_at')
        .eq('code', kod).eq('user_id', durum.user.id).maybeSingle()
    );
    if (error) throw error;
    out.innerHTML = !data
      ? 'Kayıt bulunamadı. Kod yalnızca kendi siparişlerinde çalışır.'
      : `${esc(data.code)} · ${new Date(data.created_at).toLocaleDateString('tr-TR')} · <b>${esc(data.status)}</b>`;
  } catch (e) {
    console.error('[takip]', e);
    out.textContent = hataMetni(e, 'Sorgu yapılamadı.');
  }
}

export function bagla() {
  $('#trackBtn').onclick = takipEt;
  $('#trackCode').addEventListener('keydown', e => {
    if (e.key === 'Enter') takipEt();
  });
}

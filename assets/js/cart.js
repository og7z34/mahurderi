import { $, PARA, esc, toast, depo, agHatasi } from './core.js';
import { durum, sepetKaydet, sepetAdet, sepetToplam } from './state.js';
import { authAc } from './auth.js';
import { gonder } from './orders.js';

export function rozetGuncelle() {
  const el = $('#count');
  if (el) el.textContent = String(sepetAdet());
}

export function acSepet() {
  $('#drawer').classList.add('on');
  $('#overlay').classList.add('on');
  cizSepet();
}

export function kapatSepet() {
  $('#drawer').classList.remove('on');
  $('#overlay').classList.remove('on');
}

export function sepeteEkle(id, adet = 1, renk = null) {
  const p = durum.urunler.find(x => x.id === Number(id));
  if (!p) { toast('Ürün bulunamadı.'); return; }

  const miktar = Math.max(1, Math.floor(Number(adet) || 1));
  const secilen = renk ?? p.colors?.[0]?.ad ?? '';
  const mevcut = durum.sepet.find(i => i.id === p.id && i.renk === secilen);

  if (mevcut) mevcut.adet = Math.min(99, mevcut.adet + miktar);
  else durum.sepet.push({
    id: p.id,
    ad: p.name,
    fiyat: Number(p.price) || 0,
    resim: p.image_url || '',
    renk: secilen,
    adet: miktar
  });

  sepetKaydet();
  rozetGuncelle();
  toast(`${p.name} sepete eklendi`);
  acSepet();
}

export function cizSepet() {
  const dbody = $('#dbody');
  const dfoot = $('#dfoot');
  if (!dbody || !dfoot) return;

  if (!durum.sepet.length) {
    dbody.innerHTML = '<div class="empty">Sepet boş.<br>Koleksiyondan bir parça seç.</div>';
    dfoot.innerHTML = '<button class="btn block ghost" id="kapat2">Koleksiyona dön</button>';
    $('#kapat2').onclick = kapatSepet;
    return;
  }

  dbody.innerHTML = durum.sepet.map((i, ix) => `
    <div class="line">
      <img src="${esc(i.resim)}" alt="">
      <div class="li"><b>${esc(i.ad)}</b><span>${esc(i.renk)}</span>
        <div class="qty"><button data-az="${ix}" aria-label="Azalt">−</button><span>${i.adet}</span><button data-cok="${ix}" aria-label="Artır">+</button>
          <button data-sil="${ix}" style="width:auto;border:none;margin-left:auto;color:var(--muted);font-size:11.5px">kaldır</button></div>
      </div>
      <div style="font-size:13px;font-weight:500">${PARA(Math.round(i.fiyat * 100) * i.adet / 100)}</div>
    </div>`).join('') + `
    <label for="not">Hediye notu (en çok 140 karakter)</label>
    <textarea id="not" maxlength="140" rows="2" placeholder="Her gün yanında taşıyacağın bir şey olsun istedim.">${esc(durum.not)}</textarea>
    <label for="paket">Teslimat</label>
    <select id="paket">
      <option value="hediye"${durum.teslimat === 'hediye' ? ' selected' : ''}>Hediye kutusunda gönder</option>
      <option value="standart"${durum.teslimat === 'standart' ? ' selected' : ''}>Standart paket</option>
    </select>`;

  dfoot.innerHTML = `<div class="tot"><span>Ara toplam</span><span>${PARA(sepetToplam())}</span></div>
    <button class="btn block" id="odev">Sipariş talebi gönder</button>
    <div class="mini">${durum.user ? 'Ödeme alınmaz, talebin kaydedilir.' : 'Devam etmek için giriş yapman gerekir.'}</div>`;

  $('#odev').onclick = () => {
    if (!durum.user) { authAc('giris', 'Sipariş vermek için önce giriş yap.'); return; }
    formAc();
  };

  const not = $('#not');
  not.oninput = e => { durum.not = e.target.value; depo.metinYaz('mahur_not', e.target.value); };
  $('#paket').onchange = e => { durum.teslimat = e.target.value === 'standart' ? 'standart' : 'hediye'; };

  dbody.querySelectorAll('[data-az]').forEach(b => {
    b.onclick = () => {
      const i = durum.sepet[Number(b.dataset.az)];
      if (!i) return;
      if (i.adet > 1) i.adet -= 1;
      else durum.sepet.splice(Number(b.dataset.az), 1);
      sepetKaydet(); rozetGuncelle(); cizSepet();
    };
  });

  dbody.querySelectorAll('[data-cok]').forEach(b => {
    b.onclick = () => {
      const i = durum.sepet[Number(b.dataset.cok)];
      if (!i) return;
      i.adet = Math.min(99, i.adet + 1);
      sepetKaydet(); rozetGuncelle(); cizSepet();
    };
  });

  dbody.querySelectorAll('[data-sil]').forEach(b => {
    b.onclick = () => {
      durum.sepet.splice(Number(b.dataset.sil), 1);
      sepetKaydet(); rozetGuncelle(); cizSepet();
    };
  });
}

export function formAc() {
  const dbody = $('#dbody');
  const dfoot = $('#dfoot');

  durum.not = $('#not')?.value ?? durum.not;
  durum.teslimat = $('#paket')?.value === 'standart' ? 'standart' : (durum.teslimat || 'hediye');

  dbody.innerHTML = `
    <div class="f2">
      <div><label for="ad">Ad soyad</label><input id="ad" autocomplete="name"></div>
      <div><label for="tel">Telefon</label><input id="tel" inputmode="tel" autocomplete="tel" placeholder="05xx xxx xx xx"></div>
    </div>
    <div class="f2">
      <div><label for="il">İl</label><input id="il" autocomplete="address-level1"></div>
      <div><label for="ep">E-posta</label><input id="ep" type="email" autocomplete="email" value="${esc(durum.user?.email || '')}"></div>
    </div>
    <label for="adres">Adres</label><textarea id="adres" rows="3" autocomplete="street-address"></textarea>
    <div style="font-size:12.5px;color:var(--muted);margin-top:14px">${durum.sepet.length} kalem · ${PARA(sepetToplam())}</div>
    <div class="err" id="hata"></div>`;

  dfoot.innerHTML = '<button class="btn block" id="gonder">Talebi tamamla</button><button class="btn block ghost" id="geri" style="margin-top:8px">Sepete dön</button>';

  $('#geri').onclick = cizSepet;
  $('#gonder').onclick = gonder;
  $('#ad').focus();
}

export function bagla() {
  $('#openCart').onclick = acSepet;
  $('#closeCart').onclick = kapatSepet;
  $('#overlay').onclick = kapatSepet;

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if ($('#modal')?.classList.contains('on')) return;
    if ($('#drawer').classList.contains('on')) kapatSepet();
  });
}

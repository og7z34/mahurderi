/*
 * MAHUR DERI - TEK DOSYA UYGULAMASI
 * core, state, supabase, auth, cart, orders, products ve account
 */
const App = {
  core: {}, state: {}, supabase: {}, auth: {}, cart: {},
  orders: {}, products: {}, account: {}
};

// ---- CORE ----
App.core = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const PARA = n => {
    const v = Number(n);
    return (Number.isFinite(v) ? v : 0).toLocaleString('tr-TR', {
      style: 'currency', currency: 'TRY'
    });
  };

  const kurus = n => {
    const v = Number(n);
    return Number.isFinite(v) ? Math.round(v * 100) : 0;
  };

  const KACIS = {
    '&': '&amp;', '<': '&lt;', '>': '&gt;',
    '"': '&quot;', "'": '&#39;'
  };

  const esc = v =>
    String(v ?? '').replace(/[&<>"']/g, c => KACIS[c]);

  const GECERLI_EP = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  let toastZaman;

  function toast(mesaj) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = mesaj;
    el.classList.add('on');
    clearTimeout(toastZaman);
    toastZaman = setTimeout(() => el.classList.remove('on'), 2600);
  }

  const depo = {
    al(anahtar, varsayilan = null) {
      try {
        const v = localStorage.getItem(anahtar);
        return v === null ? varsayilan : JSON.parse(v);
      } catch {
        return varsayilan;
      }
    },

    yaz(anahtar, deger) {
      try {
        localStorage.setItem(anahtar, JSON.stringify(deger));
        return true;
      } catch {
        return false;
      }
    },

    sil(anahtar) {
      try { localStorage.removeItem(anahtar); } catch {}
    },

    metinAl(anahtar, varsayilan = '') {
      try {
        return localStorage.getItem(anahtar) ?? varsayilan;
      } catch {
        return varsayilan;
      }
    },

    metinYaz(anahtar, deger) {
      try { localStorage.setItem(anahtar, deger); } catch {}
    }
  };

  const agHatasi = e =>
    e instanceof TypeError ||
    /failed to fetch|networkerror|load failed|fetch|timeout|zaman aşımı/i.test(e?.message || '');

  const AUTH_HATALARI = [
    [/invalid login credentials/i, 'E-posta veya şifre hatalı.'],
    [/email not confirmed/i, 'E-postanı doğrulaman gerekiyor. Gelen kutundaki bağlantıya tıkla.'],
    [/already registered|user already/i, 'Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene.'],
    [/rate limit|too many requests|over_email_send_rate_limit/i, 'E-posta gönderim sınırı aşıldı. Birkaç dakika sonra tekrar dene.'],
    [/password should be at least|password is too short|weak password/i, 'Şifre çok kısa. En az 6 karakter kullan.'],
    [/signups? not allowed|signup is disabled/i, 'Yeni kayıtlar şu an kapalı.'],
    [/invalid email|email address .* is invalid/i, 'E-posta adresi geçersiz görünüyor.'],
    [/jwt|token has expired/i, 'Oturum süresi doldu, tekrar giriş yap.']
  ];

  function hataMetni(e, varsayilan = 'İşlem tamamlanamadı. Tekrar dene.') {
    if (agHatasi(e)) {
      return 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.';
    }
    const m = e?.message || '';
    for (const [kalip, metin] of AUTH_HATALARI) {
      if (kalip.test(m)) return metin;
    }
    return varsayilan;
  }

  return {
    $, $$, PARA, kurus, esc, GECERLI_EP,
    toast, depo, agHatasi, hataMetni
  };
})();


// ---- STATE ----
App.state = (() => {
  const { depo } = App.core;

  const durum = {
    user: null,
    urunler: [],
    gercekVeri: false,
    sepet: [],
    aktifKategori: 'tumu',
    teslimat: 'hediye',
    not: depo.metinAl('mahur_not', '')
  };

  const sepetAnahtari = () =>
    'mahur_sepet_' + (durum.user ? durum.user.id : 'misafir');

  const duzelt = i => {
    const id = Number(i?.id);
    if (!Number.isFinite(id)) return null;

    const adet = Math.floor(Number(i?.adet));
    if (!Number.isFinite(adet) || adet < 1) return null;

    const fiyat = Number(i?.fiyat);

    return {
      id,
      ad: String(i?.ad ?? ''),
      fiyat: Number.isFinite(fiyat) && fiyat >= 0 ? fiyat : 0,
      resim: String(i?.resim ?? ''),
      renk: String(i?.renk ?? ''),
      adet: Math.min(99, adet)
    };
  };

  function sepetYukle() {
    const veri = depo.al(sepetAnahtari(), []);
    durum.sepet = Array.isArray(veri)
      ? veri.map(duzelt).filter(Boolean)
      : [];
  }

  function sepetKaydet() {
    depo.yaz(sepetAnahtari(), durum.sepet);
  }

  const sepetAdet = () =>
    durum.sepet.reduce((a, i) => a + i.adet, 0);

  const sepetToplam = () =>
    durum.sepet.reduce(
      (a, i) => a + Math.round(i.fiyat * 100) * i.adet, 0
    ) / 100;

  return {
    durum, sepetYukle, sepetKaydet,
    sepetAdet, sepetToplam
  };
})();


// ---- SUPABASE ----
App.supabase = (() => {
  const PROJE_URL =
    'https://byzcguokywrtqsmhqkwz.supabase.co';

  const YAYIN_ANAHTARI =
    'sb_publishable_lo_r2cRa8Tec7GAHRN2eKQ_MbUrZtYf';

  const ZAMAN_ASIMI = 15000;

  let istemci = null;
  let soz = null;

  const hazir = () => istemci !== null;

  function dbAl() {
    if (istemci) return Promise.resolve(istemci);
    if (soz) return soz;

    soz = (async () => {
      let modul;

      try {
        modul = await import(
          'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'
        );
      } catch (e) {
        soz = null;
        throw new Error(
          'Bağlantı kütüphanesi yüklenemedi. İnternetini kontrol et.'
        );
      }

      istemci = modul.createClient(
        PROJE_URL,
        YAYIN_ANAHTARI,
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        }
      );

      return istemci;
    })();

    return soz;
  }

  function zamanli(sozDegeri) {
    return Promise.race([
      sozDegeri,
      new Promise((_, reddet) =>
        setTimeout(
          () => reddet(new Error('Zaman aşımı')),
          ZAMAN_ASIMI
        )
      )
    ]);
  }

  return { hazir, dbAl, zamanli };
})();


// ---- AUTH ----
App.auth = (() => {
  const { $, GECERLI_EP, depo, hataMetni, toast } = App.core;
  const { durum, sepetYukle, sepetKaydet } = App.state;
  const { dbAl, zamanli } = App.supabase;

  const rozetGuncelle = (...args) =>
    App.cart.rozetGuncelle(...args);

  const cizSepet = (...args) =>
    App.cart.cizSepet(...args);

  let mod = 'giris';
  let mesgul = false;
  let sonKullaniciId = null;

  function baslikGuncelle() {
    const b = $('#authBtn');
    if (!b) return;

    if (durum.user) {
      b.textContent = 'Hesabım';
      b.onclick = () => App.account.hesapAc();
    } else {
      b.textContent = 'Giriş';
      b.onclick = () => authAc('giris');
    }
  }

  function authAc(yeniMod, mesaj) {
    mod = yeniMod === 'kayit' ? 'kayit' : 'giris';

    $('#authTitle').textContent =
      mod === 'giris' ? 'Giriş yap' : 'Kayıt ol';

    $('#authSubmit').textContent =
      mod === 'giris' ? 'Giriş yap' : 'Hesap oluştur';

    $('#authSub').textContent = mesaj || (
      mod === 'giris'
        ? 'Sepetin ve siparişlerin hesabına bağlanır.'
        : 'Sipariş verebilmek için kısa bir hesap aç.'
    );

    $('#authSwap').innerHTML = mod === 'giris'
      ? 'Hesabın yok mu? <b>Kayıt ol</b>'
      : 'Hesabın var mı? <b>Giriş yap</b>';

    $('#authErr').textContent = '';

    $('#authSwap').querySelector('b').onclick =
      () => authAc(mod === 'giris' ? 'kayit' : 'giris', mesaj);

    $('#authSheet').classList.add('on');
    $('#aMail').focus();
  }

  function authKapat() {
    $('#authSheet').classList.remove('on');
    $('#aPass').value = '';
    $('#authErr').textContent = '';
  }

  function misafirSepetiBirlestir() {
    const misafir = depo.al('mahur_sepet_misafir', []);

    if (!Array.isArray(misafir) || !misafir.length) return;

    sepetYukle();

    for (const m of misafir) {
      const id = Number(m?.id);
      const adet = Math.floor(Number(m?.adet));

      if (!Number.isFinite(id) || !Number.isFinite(adet) || adet < 1) {
        continue;
      }

      const renk = String(m?.renk ?? '');

      const v = durum.sepet.find(
        i => i.id === id && i.renk === renk
      );

      if (v) {
        v.adet = Math.min(99, v.adet + adet);
      } else {
        durum.sepet.push({
          id,
          ad: String(m?.ad ?? ''),
          fiyat: Number(m?.fiyat) || 0,
          resim: String(m?.resim ?? ''),
          renk,
          adet: Math.min(99, adet)
        });
      }
    }

    sepetKaydet();
    depo.sil('mahur_sepet_misafir');
  }

  function oturumKur(kullanici) {
    const yeni = kullanici ?? null;
    const oncekiId = sonKullaniciId;

    sonKullaniciId = yeni?.id ?? null;
    durum.user = yeni;

    sepetYukle();

    if (yeni && yeni.id !== oncekiId) {
      misafirSepetiBirlestir();
    }

    rozetGuncelle();
    cizSepet();
    baslikGuncelle();
  }

  async function girisYap(mail, pass, btn, hataKutu) {
    const db = await dbAl();

    const { data, error } = await zamanli(
      db.auth.signInWithPassword({
        email: mail,
        password: pass
      })
    );

    if (error) throw error;
    if (!data?.session) throw new Error('Oturum açılamadı.');

    return 'giris';
  }

  async function kayitOl(mail, pass, btn, hataKutu) {
    const db = await dbAl();

    const { data, error } = await zamanli(
      db.auth.signUp({
        email: mail,
        password: pass
      })
    );

    if (error) throw error;

    return data?.session ? 'giris' : 'dogrulama';
  }

  function authBagla() {
    $('#authClose').onclick = authKapat;

    $('#authSwap').querySelector('b').onclick =
      () => authAc(mod === 'giris' ? 'kayit' : 'giris');

    $('#authSubmit').onclick = async () => {
      if (mesgul) return;

      const mail = $('#aMail').value.trim();
      const pass = $('#aPass').value;
      const hataKutu = $('#authErr');
      const btn = $('#authSubmit');
      const islem = mod;

      hataKutu.textContent = '';

      if (!mail) {
        hataKutu.textContent = 'E-posta adresini gir.';
        $('#aMail').focus();
        return;
      }

      if (!GECERLI_EP.test(mail)) {
        hataKutu.textContent = 'Geçerli bir e-posta adresi gir.';
        $('#aMail').focus();
        return;
      }

      if (!pass) {
        hataKutu.textContent = 'Şifreni gir.';
        $('#aPass').focus();
        return;
      }

      if (pass.length < 6) {
        hataKutu.textContent = 'Şifre en az 6 karakter olmalı.';
        $('#aPass').focus();
        return;
      }

      mesgul = true;

      const eskiMetin = btn.textContent;
      btn.disabled = true;

      btn.textContent =
        islem === 'giris' ? 'Giriş yapılıyor…' : 'Hesap açılıyor…';

      try {
        const sonuc = islem === 'giris'
          ? await girisYap(mail, pass, btn, hataKutu)
          : await kayitOl(mail, pass, btn, hataKutu);

        if (sonuc === 'dogrulama') {
          authKapat();
          toast('Doğrulama e-postası gönderildi. Gelen kutunu kontrol et.');
          $('#authSub').textContent =
            'E-postanı doğruladıktan sonra giriş yapabilirsin.';
        } else {
          authKapat();
          toast(islem === 'kayit' ? 'Hesap açıldı' : 'Giriş yapıldı');
        }

        $('#aPass').value = '';
      } catch (e) {
        console.error('[auth]', e);
        hataKutu.textContent = hataMetni(
          e,
          'Giriş yapılamadı. Bilgilerini kontrol et.'
        );
      } finally {
        mesgul = false;
        btn.disabled = false;
        btn.textContent = eskiMetin;
      }
    };

    $('#aPass').addEventListener('keydown', e => {
      if (e.key === 'Enter') $('#authSubmit').click();
    });
  }

  async function cikisYap() {
    try {
      const db = await dbAl();
      await db.auth.signOut();
    } catch (e) {
      console.error('[çıkış]', e);
      toast(hataMetni(e, 'Çıkış yapılamadı.'));
      return false;
    }

    return true;
  }

  return {
    baslikGuncelle,
    authAc,
    authKapat,
    oturumKur,
    authBagla,
    cikisYap
  };
})();


// ---- CART ----
App.cart = (() => {
  const { $, PARA, esc, toast, depo } = App.core;
  const { durum, sepetKaydet, sepetAdet, sepetToplam } = App.state;

  const authAc = (...args) =>
    App.auth.authAc(...args);

  const gonder = (...args) =>
    App.orders.gonder(...args);

  function rozetGuncelle() {
    const el = $('#count');
    if (el) el.textContent = String(sepetAdet());
  }

  function acSepet() {
    $('#drawer').classList.add('on');
    $('#overlay').classList.add('on');
    cizSepet();
  }

  function kapatSepet() {
    $('#drawer').classList.remove('on');
    $('#overlay').classList.remove('on');
  }

  function sepeteEkle(id, adet = 1, renk = null) {
    const p = durum.urunler.find(x => x.id === Number(id));

    if (!p) {
      toast('Ürün bulunamadı.');
      return;
    }

    const miktar = Math.max(1, Math.floor(Number(adet) || 1));
    const secilen = renk ?? p.colors?.[0]?.ad ?? '';

    const mevcut = durum.sepet.find(
      i => i.id === p.id && i.renk === secilen
    );

    if (mevcut) {
      mevcut.adet = Math.min(99, mevcut.adet + miktar);
    } else {
      durum.sepet.push({
        id: p.id,
        ad: p.name,
        fiyat: Number(p.price) || 0,
        resim: p.image_url || '',
        renk: secilen,
        adet: miktar
      });
    }

    sepetKaydet();
    rozetGuncelle();
    toast(`${p.name} sepete eklendi`);
    acSepet();
  }

  function cizSepet() {
    const dbody = $('#dbody');
    const dfoot = $('#dfoot');

    if (!dbody || !dfoot) return;

    if (!durum.sepet.length) {
      dbody.innerHTML =
        '<div class="empty">Sepet boş.<br>Koleksiyondan bir parça seç.</div>';

      dfoot.innerHTML =
        '<button class="btn block ghost" id="kapat2">Koleksiyona dön</button>';

      $('#kapat2').onclick = kapatSepet;
      return;
    }

    dbody.innerHTML = durum.sepet.map((i, ix) => `
      <div class="line">
        <img src="${esc(i.resim)}" alt="">
        <div class="li">
          <b>${esc(i.ad)}</b>
          <span>${esc(i.renk)}</span>
          <div class="qty">
            <button data-az="${ix}" aria-label="Azalt">−</button>
            <span>${i.adet}</span>
            <button data-cok="${ix}" aria-label="Artır">+</button>
            <button data-sil="${ix}" style="width:auto;border:none;margin-left:auto;color:var(--muted);font-size:11.5px">kaldır</button>
          </div>
        </div>
        <div style="font-size:13px;font-weight:500">
          ${PARA(Math.round(i.fiyat * 100) * i.adet / 100)}
        </div>
      </div>
    `).join('') + `
      <label for="not">Hediye notu (en çok 140 karakter)</label>
      <textarea id="not" maxlength="140" rows="2"
        placeholder="Her gün yanında taşıyacağın bir şey olsun istedim.">${esc(durum.not)}</textarea>

      <label for="paket">Teslimat</label>
      <select id="paket">
        <option value="hediye"${durum.teslimat === 'hediye' ? ' selected' : ''}>Hediye kutusunda gönder</option>
        <option value="standart"${durum.teslimat === 'standart' ? ' selected' : ''}>Standart paket</option>
      </select>
    `;

    dfoot.innerHTML = `
      <div class="tot">
        <span>Ara toplam</span>
        <span>${PARA(sepetToplam())}</span>
      </div>
      <button class="btn block" id="odev">Sipariş talebi gönder</button>
      <div class="mini">
        ${durum.user
          ? 'Ödeme alınmaz, talebin kaydedilir.'
          : 'Devam etmek için giriş yapman gerekir.'}
      </div>
    `;

    $('#odev').onclick = () => {
      if (!durum.user) {
        authAc('giris', 'Sipariş vermek için önce giriş yap.');
        return;
      }

      formAc();
    };

    const not = $('#not');

    not.oninput = e => {
      durum.not = e.target.value;
      depo.metinYaz('mahur_not', e.target.value);
    };

    $('#paket').onchange = e => {
      durum.teslimat =
        e.target.value === 'standart' ? 'standart' : 'hediye';
    };

    dbody.querySelectorAll('[data-az]').forEach(b => {
      b.onclick = () => {
        const i = durum.sepet[Number(b.dataset.az)];
        if (!i) return;

        if (i.adet > 1) {
          i.adet -= 1;
        } else {
          durum.sepet.splice(Number(b.dataset.az), 1);
        }

        sepetKaydet();
        rozetGuncelle();
        cizSepet();
      };
    });

    dbody.querySelectorAll('[data-cok]').forEach(b => {
      b.onclick = () => {
        const i = durum.sepet[Number(b.dataset.cok)];
        if (!i) return;

        i.adet = Math.min(99, i.adet + 1);

        sepetKaydet();
        rozetGuncelle();
        cizSepet();
      };
    });

    dbody.querySelectorAll('[data-sil]').forEach(b => {
      b.onclick = () => {
        durum.sepet.splice(Number(b.dataset.sil), 1);

        sepetKaydet();
        rozetGuncelle();
        cizSepet();
      };
    });
  }

  function formAc() {
    const dbody = $('#dbody');
    const dfoot = $('#dfoot');

    durum.not = $('#not')?.value ?? durum.not;

    durum.teslimat =
      $('#paket')?.value === 'standart'
        ? 'standart'
        : (durum.teslimat || 'hediye');

    dbody.innerHTML = `
      <div class="f2">
        <div>
          <label for="ad">Ad soyad</label>
          <input id="ad" autocomplete="name">
        </div>
        <div>
          <label for="tel">Telefon</label>
          <input id="tel" inputmode="tel"
            autocomplete="tel" placeholder="05xx xxx xx xx">
        </div>
      </div>

      <div class="f2">
        <div>
          <label for="il">İl</label>
          <input id="il" autocomplete="address-level1">
        </div>
        <div>
          <label for="ep">E-posta</label>
          <input id="ep" type="email" autocomplete="email"
            value="${esc(durum.user?.email || '')}">
        </div>
      </div>

      <label for="adres">Adres</label>
      <textarea id="adres" rows="3" autocomplete="street-address"></textarea>

      <div style="font-size:12.5px;color:var(--muted);margin-top:14px">
        ${durum.sepet.length} kalem · ${PARA(sepetToplam())}
      </div>

      <div class="err" id="hata"></div>
    `;

    dfoot.innerHTML = `
      <button class="btn block" id="gonder">Talebi tamamla</button>
      <button class="btn block ghost" id="geri" style="margin-top:8px">Sepete dön</button>
    `;

    $('#geri').onclick = cizSepet;
    $('#gonder').onclick = gonder;
    $('#ad').focus();
  }

  function bagla() {
    $('#openCart').onclick = acSepet;
    $('#closeCart').onclick = kapatSepet;
    $('#overlay').onclick = kapatSepet;

    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if ($('#modal')?.classList.contains('on')) return;
      if ($('#drawer').classList.contains('on')) kapatSepet();
    });
  }

  return {
    rozetGuncelle, acSepet, kapatSepet,
    sepeteEkle, cizSepet, formAc, bagla
  };
})();


// ---- ORDERS ----
App.orders = (() => {
  const {
    $, PARA, esc, toast, depo, hataMetni, GECERLI_EP, agHatasi
  } = App.core;

  const { durum, sepetKaydet } = App.state;
  const { dbAl, zamanli } = App.supabase;

  const kapatSepet = (...args) =>
    App.cart.kapatSepet(...args);

  const rozetGuncelle = (...args) =>
    App.cart.rozetGuncelle(...args);

  const authAc = (...args) =>
    App.auth.authAc(...args);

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

    dbody.innerHTML = `
      <div class="done">
        <div class="eyebrow">Talebin alındı</div>
        <div class="code">${esc(kod)}</div>
        <p style="font-size:13px;color:var(--muted)">
          Sipariş numaran bu. "Hesabım"dan takip edebilirsin.
        </p>
      </div>
    `;

    dfoot.innerHTML =
      '<button class="btn block" id="kapat3">Tamam</button>';

    $('#kapat3').onclick = kapatSepet;
  }

  async function gonder() {
    if (gonderiyor) return;

    const hata = $('#hata');
    const yaz = m => {
      if (hata) hata.textContent = m;
    };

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

    if (!durum.user) {
      authAc('giris', 'Sipariş vermek için önce giriş yap.');
      return;
    }

    const btn = $('#gonder');

    gonderiyor = true;

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Kaydediliyor…';
    }

    yaz('');

    try {
      const db = await dbAl();

      const { data, error } = await zamanli(
        db.rpc('create_order', {
          p_order: {
            customer_name: ad,
            phone: tel,
            email: ep || null,
            city: il,
            address: adres,
            gift_note: (durum.not || '').slice(0, 140) || null,
            delivery: durum.teslimat === 'standart'
              ? 'standart'
              : 'hediye'
          },

          p_items: durum.sepet.map(i => ({
            product_id: i.id,
            name: i.ad,
            price: i.fiyat,
            qty: i.adet,
            color: i.renk
          }))
        })
      );

      if (error) throw error;

      if (!data || typeof data !== 'string') {
        throw new Error('Sipariş kodu alınamadı.');
      }

      durum.sepet = [];
      sepetKaydet();
      rozetGuncelle();

      depo.sil('mahur_not');
      durum.not = '';

      basariPaneli(data);

    } catch (e) {
      console.error('[sipariş]', e);
      yaz(siparisHatasi(e));

      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Talebi tamamla';
      }
    } finally {
      gonderiyor = false;
    }
  }

  async function takipEt() {
    const kod = ($('#trackCode')?.value || '').trim().toUpperCase();
    const out = $('#trackOut');

    if (!kod) {
      out.textContent = 'Takip kodu gir.';
      return;
    }

    if (!durum.user) {
      out.textContent = 'Takip için giriş yap.';
      return;
    }

    out.textContent = 'Sorgulanıyor…';

    try {
      const db = await dbAl();

      const { data, error } = await zamanli(
        db.from('orders')
          .select('code,status,created_at')
          .eq('code', kod)
          .eq('user_id', durum.user.id)
          .maybeSingle()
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

  function bagla() {
    $('#trackBtn').onclick = takipEt;

    $('#trackCode').addEventListener('keydown', e => {
      if (e.key === 'Enter') takipEt();
    });
  }

  return { gonder, takipEt, bagla };
})();


// ---- PRODUCTS ----
App.products = (() => {
  const { $, PARA, esc, toast, agHatasi } = App.core;
  const { durum } = App.state;
  const { dbAl, zamanli } = App.supabase;

  const sepeteEkle = (...args) =>
    App.cart.sepeteEkle(...args);

  const CDN = 'https://lorienseparis.com/cdn/shop/files/';

  const YEDEK = [
    {
      id: 1, slug: 'panter', name: 'Panter',
      category: 'cüzdan', price: 669.99,
      old_price: 1339.98, badge: 'yeni',
      description: 'Kabartma amblemli, çift renk hakiki deri cüzdan.',
      image_url: CDN + 'Mermer_uzerinde_panter_amblemli_deri_cuzdan-2.png?v=1797529551&width=1200',
      colors: [
        { ad: 'Siyah/taba', kod: '#1a1512' },
        { ad: 'Kahve', kod: '#4a2f1d' }
      ],
      capacity_cards: 12, capacity_cash: '40 banknot',
      closure: 'Kapaklı'
    },
    {
      id: 2, slug: 'vento', name: 'Vento',
      category: 'cüzdan', price: 599,
      old_price: 1198, badge: '',
      description: 'Çıtçıtlı kapak, on kart gözü ve banknot bölmesi.',
      image_url: CDN + 'loriense-vento-genis.jpg?v=1797984129&width=2400',
      colors: [
        { ad: 'Taba', kod: '#b07a45' },
        { ad: 'Fildişi', kod: '#e8dcc8' },
        { ad: 'Siyah', kod: '#17130f' }
      ],
      capacity_cards: 10, capacity_cash: '50 banknot',
      closure: 'Çıtçıtlı kapak'
    },
    {
      id: 3, slug: 'nero', name: 'Nero',
      category: 'kartlık', price: 499.99,
      old_price: 999.98, badge: '',
      description: 'Yalnız kart taşıyanlar için ince, sert kartlık.',
      image_url: CDN + 'Mermer_uzerinde_acik_siyah_kartlik-1.png?v=1797540701&width=900',
      colors: [
        { ad: 'Siyah', kod: '#141110' },
        { ad: 'Kahve', kod: '#3a271a' }
      ],
      capacity_cards: 10, capacity_cash: 'Yok',
      closure: 'İkiye katlanır'
    },
    {
      id: 4, slug: 'milano', name: 'Milano',
      category: 'çanta', price: 1699,
      old_price: 3398, badge: '',
      description: 'Fermuarlı el çantası, üç renkte.',
      image_url: CDN + 'Espresso_kahverengi_LORIENSE_deri_clutch.png?v=1797844883&width=1200',
      colors: [
        { ad: 'Espresso', kod: '#3b241a' },
        { ad: 'Taba', kod: '#a06b3d' },
        { ad: 'Siyah', kod: '#131010' }
      ],
      capacity_cards: 0, capacity_cash: 'İç bölme',
      closure: 'Fermuar'
    },
    {
      id: 5, slug: 'kanguru', name: 'Kanguru',
      category: 'cüzdan', price: 579.99,
      old_price: 1159.98, badge: '',
      description: 'Klasik erkek cüzdanı, iki renk.',
      image_url: CDN + 'Krem_mermerde_acik_kestane_deri_cuzdan-3.png?v=1797530613&width=900',
      colors: [
        { ad: 'Kestane', kod: '#5a3520' },
        { ad: 'Siyah', kod: '#151110' }
      ],
      capacity_cards: 7, capacity_cash: '50 banknot',
      closure: 'İkiye katlanır'
    },
    {
      id: 6, slug: 'magno', name: 'Magno',
      category: 'cüzdan', price: 629.99,
      old_price: 1259.98, badge: '',
      description: 'Mıknatıslı kapak, az kart ve biraz nakit.',
      image_url: CDN + '64680b82-19fd-4da5-b118-b24c07037767.png?v=1797538889&width=900',
      colors: [
        { ad: 'Koyu kahve', kod: '#3b2a1e' },
        { ad: 'Taba', kod: '#a26c3e' }
      ],
      capacity_cards: 4, capacity_cash: '25 banknot',
      closure: 'Mıknatıslı'
    },
    {
      id: 7, slug: 'ravel', name: 'Ravel',
      category: 'kartlık', price: 529.99,
      old_price: 1059.98, badge: '',
      description: 'Kemerli kartlık, kimliğin için şeffaf göz.',
      image_url: CDN + 'loriense-uclu-genis-2.jpg?v=1797985835&width=2400',
      colors: [{ ad: 'Tütün', kod: '#7a4a24' }],
      capacity_cards: 7, capacity_cash: '—',
      closure: 'Kemerli'
    },
    {
      id: 8, slug: 'duo', name: 'Duo',
      category: 'kartlık', price: 549.99,
      old_price: 1099.98, badge: '',
      description: 'Çıtçıtlı kartlık, iki renk bir arada.',
      image_url: CDN + 'Siyah_ve_taba_DUO_kartlik-1.png?v=1797531444&width=1200',
      colors: [{ ad: 'Siyah/taba', kod: '#1a1512' }],
      capacity_cards: 9, capacity_cash: '2.000 TL’ye kadar',
      closure: 'Çıtçıtlı'
    }
  ];

  const duzelt = p => {
    const id = Number(p?.id);
    const fiyat = Number(p?.price);

    if (!Number.isFinite(id) || !Number.isFinite(fiyat) || !p?.name) {
      return null;
    }

    return {
      id,
      slug: String(p.slug ?? id),
      name: String(p.name),
      category: String(p.category ?? ''),
      description: String(p.description ?? ''),
      price: fiyat,
      old_price: Number.isFinite(Number(p.old_price))
        ? Number(p.old_price)
        : null,
      image_url: String(p.image_url ?? ''),
      colors: Array.isArray(p.colors)
        ? p.colors
            .filter(c => c && c.ad)
            .map(c => ({
              ad: String(c.ad),
              kod: String(c.kod || '#8a8a8a')
            }))
        : [],
      capacity_cards: Number.isFinite(Number(p.capacity_cards))
        ? Number(p.capacity_cards)
        : 0,
      capacity_cash: String(p.capacity_cash ?? ''),
      closure: String(p.closure ?? ''),
      badge: String(p.badge ?? '')
    };
  };

  async function urunleriYukle() {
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

      if (!liste.length) {
        throw new Error('Aktif ürün bulunamadı.');
      }

      durum.urunler = liste;
      durum.gercekVeri = true;

    } catch (e) {
      console.error('[ürünler]', e);

      durum.urunler = YEDEK.map(duzelt).filter(Boolean);
      durum.gercekVeri = false;

      toast(
        agHatasi(e)
          ? 'Bağlantı kurulamadı, ürünler yerel listeden gösteriliyor.'
          : 'Ürünler yüklenemedi, yerel liste gösteriliyor.'
      );
    }
  }

  const kartHTML = p => `
    <article class="card" data-id="${p.id}">
      <div class="ph">
        <img src="${esc(p.image_url)}"
          alt="${esc(p.name)} deri ${esc(p.category)}"
          loading="lazy"
          onerror="this.onerror=null;this.src='https://picsum.photos/seed/${encodeURIComponent(p.slug)}/900/1125'">
        ${p.badge ? `<span class="tag">${esc(p.badge)}</span>` : ''}
      </div>

      <h3>${esc(p.name)}</h3>
      <p class="desc">${esc(p.description)}</p>

      <div class="price">
        ${PARA(p.price)}
        ${p.old_price ? `<s>${PARA(p.old_price)}</s>` : ''}
      </div>

      <div class="row">
        <button class="btn ekle" data-id="${p.id}">Sepete ekle</button>
        <button class="fav" data-fav="${p.id}" aria-label="Favori">♡</button>
      </div>
    </article>
  `;

  function listele() {
    const grid = $('#grid');
    if (!grid) return;

    const liste = durum.aktifKategori === 'tumu'
      ? durum.urunler
      : durum.urunler.filter(
          p => p.category === durum.aktifKategori
        );

    grid.innerHTML = liste.length
      ? liste.map(kartHTML).join('')
      : '<div class="empty" style="grid-column:1/-1">Bu kategoride parça yok.</div>';

    $('#secCount').textContent =
      String(liste.length).padStart(2, '0') + ' parça';
  }

  function detay(id) {
    const p = durum.urunler.find(x => x.id === Number(id));
    if (!p) return;

    const modal = $('#modal');

    modal.innerHTML = `
      <img src="${esc(p.image_url)}" alt="${esc(p.name)}">

      <div class="info">
        <button class="x" id="mClose" aria-label="Kapat">×</button>

        <div class="eyebrow">${esc(p.category)}</div>
        <h2>${esc(p.name)}</h2>
        <p class="md">${esc(p.description)}</p>

        <div class="price" style="font-size:18px">
          ${PARA(p.price)}
          ${p.old_price ? `<s>${PARA(p.old_price)}</s>` : ''}
        </div>

        <label>Renk</label>

        <div class="swatches">
          ${p.colors.map((c, i) => `
            <button class="sw ${i === 0 ? 'on' : ''}"
              data-renk="${esc(c.ad)}">
              <i style="background:${esc(c.kod)}"></i>
            </button>
          `).join('')}
        </div>

        <ul class="specs">
          <li><span>Kart gözü</span><b>${esc(p.capacity_cards || '—')}</b></li>
          <li><span>Nakit</span><b>${esc(p.capacity_cash || '—')}</b></li>
          <li><span>Kapanış</span><b>${esc(p.closure || '—')}</b></li>
          <li><span>Malzeme</span><b>Hakiki deri</b></li>
        </ul>

        <button class="btn block" id="mEkle">Sepete ekle</button>
        <div class="mini">2 yıl atölye garantisi · 14 gün iade</div>
      </div>
    `;

    modal.classList.add('on');
    document.body.style.overflow = 'hidden';

    let secili = p.colors[0]?.ad || '';

    modal.querySelectorAll('.sw').forEach(b => {
      b.onclick = () => {
        modal.querySelectorAll('.sw').forEach(x =>
          x.classList.remove('on')
        );

        b.classList.add('on');
        secili = b.dataset.renk;
      };
    });

    $('#mEkle').onclick = () => {
      sepeteEkle(p.id, 1, secili);
      kapatModal();
    };

    $('#mClose').onclick = kapatModal;
  }

  function kapatModal() {
    const modal = $('#modal');
    modal.classList.remove('on');
    modal.innerHTML = '';
    document.body.style.overflow = '';
  }

  function bagla() {
    const grid = $('#grid');

    grid.addEventListener('click', e => {
      const ekle = e.target.closest('.ekle');

      if (ekle) {
        sepeteEkle(Number(ekle.dataset.id));
        return;
      }

      const fav = e.target.closest('[data-fav]');

      if (fav) {
        fav.classList.toggle('on');
        fav.textContent =
          fav.classList.contains('on') ? '♥' : '♡';
        return;
      }

      const kart = e.target.closest('.card');

      if (kart) detay(kart.dataset.id);
    });

    $('#tabs').addEventListener('click', e => {
      const t = e.target.closest('.tab');
      if (!t) return;

      document.querySelectorAll('.tab').forEach(x =>
        x.classList.remove('on')
      );

      t.classList.add('on');
      durum.aktifKategori = t.dataset.cat;
      listele();
    });

    document.addEventListener('keydown', e => {
      if (
        e.key === 'Escape' &&
        $('#modal').classList.contains('on')
      ) {
        kapatModal();
      }
    });
  }

  return {
    urunleriYukle, listele,
    detay, kapatModal, bagla
  };
})();


// ---- ACCOUNT ----
App.account = (() => {
  const { $, PARA, esc, hataMetni, toast } = App.core;
  const { durum } = App.state;
  const { dbAl, zamanli } = App.supabase;

  const cikisYap = (...args) =>
    App.auth.cikisYap(...args);

  function hesapKapat() {
    $('#accountSheet').classList.remove('on');
  }

  async function hesapAc() {
    if (!durum.user) return;

    $('#accMail').textContent = durum.user.email;
    $('#accBody').innerHTML =
      '<div class="empty">Yükleniyor…</div>';

    $('#accountSheet').classList.add('on');

    try {
      const db = await dbAl();

      const { data, error } = await zamanli(
        db.from('orders')
          .select('code,status,total,created_at,order_items(name,qty,color)')
          .eq('user_id', durum.user.id)
          .order('created_at', { ascending: false })
      );

      if (error) throw error;

      if (!data?.length) {
        $('#accBody').innerHTML =
          '<div class="empty">Henüz sipariş talebin yok.</div>';
        return;
      }

      $('#accBody').innerHTML = data.map(o => `
        <div class="ord">
          <div class="oh">
            <span class="oc">${esc(o.code)}</span>
            <span class="st">${esc(o.status)}</span>
          </div>

          <div style="color:var(--muted);font-size:12px">
            ${new Date(o.created_at).toLocaleDateString('tr-TR')}
            · ${PARA(o.total)}
          </div>

          <ul>
            ${(o.order_items || []).map(i => `
              <li>${i.qty} × ${esc(i.name)}
                ${i.color ? ` · ${esc(i.color)}` : ''}
              </li>
            `).join('')}
          </ul>
        </div>
      `).join('');

    } catch (e) {
      console.error('[sipariş geçmişi]', e);

      $('#accBody').innerHTML = `
        <div class="empty">
          ${esc(hataMetni(e, 'Siparişler yüklenemedi.'))}
        </div>
      `;
    }
  }

  function bagla() {
    $('#accClose').onclick = hesapKapat;

    $('#logout').onclick = async () => {
      const btn = $('#logout');

      btn.disabled = true;

      const oldu = await cikisYap();

      btn.disabled = false;

      if (oldu) {
        hesapKapat();
        toast('Çıkış yapıldı');
      }
    };
  }

  return { hesapKapat, hesapAc, bagla };
})();


// ---- UYGULAMAYI BASLAT ----
async function baslat() {
  App.cart.bagla();
  App.products.bagla();
  App.auth.authBagla();
  App.account.bagla();
  App.orders.bagla();

  App.auth.baslikGuncelle();
  App.cart.rozetGuncelle();

  let db = null;

  try {
    db = await App.supabase.dbAl();
  } catch (e) {
    console.error('[bağlantı]', e);

    App.core.toast(
      'Sunucu bağlantısı kurulamadı. Ürünler yerel listeden gösteriliyor.'
    );
  }

  if (db) {
    try {
      const { data, error } = await db.auth.getSession();

      if (error) console.error('[oturum]', error);

      App.auth.oturumKur(data?.session?.user ?? null);

    } catch (e) {
      console.error('[oturum]', e);
      App.auth.oturumKur(null);
    }

    db.auth.onAuthStateChange((olay, oturum) => {
      if (olay === 'SIGNED_OUT') {
        App.auth.oturumKur(null);
      } else if (oturum?.user) {
        App.auth.oturumKur(oturum.user);
      }
    });

  } else {
    App.auth.oturumKur(null);
  }

  await App.products.urunleriYukle();
  App.products.listele();

  App.state.sepetYukle();
  App.cart.rozetGuncelle();
  App.cart.cizSepet();
}

baslat().catch(e => console.error('[başlatma]', e));/*
 * MAHUR DERI - TEK DOSYA UYGULAMASI
 * core, state, supabase, auth, cart, orders, products ve account
 */
const App = {
  core: {}, state: {}, supabase: {}, auth: {}, cart: {},
  orders: {}, products: {}, account: {}
};

// ---- CORE ----
App.core = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const PARA = n => {
    const v = Number(n);
    return (Number.isFinite(v) ? v : 0).toLocaleString('tr-TR', {
      style: 'currency', currency: 'TRY'
    });
  };

  const kurus = n => {
    const v = Number(n);
    return Number.isFinite(v) ? Math.round(v * 100) : 0;
  };

  const KACIS = {
    '&': '&amp;', '<': '&lt;', '>': '&gt;',
    '"': '&quot;', "'": '&#39;'
  };

  const esc = v =>
    String(v ?? '').replace(/[&<>"']/g, c => KACIS[c]);

  const GECERLI_EP = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  let toastZaman;

  function toast(mesaj) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = mesaj;
    el.classList.add('on');
    clearTimeout(toastZaman);
    toastZaman = setTimeout(() => el.classList.remove('on'), 2600);
  }

  const depo = {
    al(anahtar, varsayilan = null) {
      try {
        const v = localStorage.getItem(anahtar);
        return v === null ? varsayilan : JSON.parse(v);
      } catch {
        return varsayilan;
      }
    },

    yaz(anahtar, deger) {
      try {
        localStorage.setItem(anahtar, JSON.stringify(deger));
        return true;
      } catch {
        return false;
      }
    },

    sil(anahtar) {
      try { localStorage.removeItem(anahtar); } catch {}
    },

    metinAl(anahtar, varsayilan = '') {
      try {
        return localStorage.getItem(anahtar) ?? varsayilan;
      } catch {
        return varsayilan;
      }
    },

    metinYaz(anahtar, deger) {
      try { localStorage.setItem(anahtar, deger); } catch {}
    }
  };

  const agHatasi = e =>
    e instanceof TypeError ||
    /failed to fetch|networkerror|load failed|fetch|timeout|zaman aşımı/i.test(e?.message || '');

  const AUTH_HATALARI = [
    [/invalid login credentials/i, 'E-posta veya şifre hatalı.'],
    [/email not confirmed/i, 'E-postanı doğrulaman gerekiyor. Gelen kutundaki bağlantıya tıkla.'],
    [/already registered|user already/i, 'Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene.'],
    [/rate limit|too many requests|over_email_send_rate_limit/i, 'E-posta gönderim sınırı aşıldı. Birkaç dakika sonra tekrar dene.'],
    [/password should be at least|password is too short|weak password/i, 'Şifre çok kısa. En az 6 karakter kullan.'],
    [/signups? not allowed|signup is disabled/i, 'Yeni kayıtlar şu an kapalı.'],
    [/invalid email|email address .* is invalid/i, 'E-posta adresi geçersiz görünüyor.'],
    [/jwt|token has expired/i, 'Oturum süresi doldu, tekrar giriş yap.']
  ];

  function hataMetni(e, varsayilan = 'İşlem tamamlanamadı. Tekrar dene.') {
    if (agHatasi(e)) {
      return 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.';
    }
    const m = e?.message || '';
    for (const [kalip, metin] of AUTH_HATALARI) {
      if (kalip.test(m)) return metin;
    }
    return varsayilan;
  }

  return {
    $, $$, PARA, kurus, esc, GECERLI_EP,
    toast, depo, agHatasi, hataMetni
  };
})();


// ---- STATE ----
App.state = (() => {
  const { depo } = App.core;

  const durum = {
    user: null,
    urunler: [],
    gercekVeri: false,
    sepet: [],
    aktifKategori: 'tumu',
    teslimat: 'hediye',
    not: depo.metinAl('mahur_not', '')
  };

  const sepetAnahtari = () =>
    'mahur_sepet_' + (durum.user ? durum.user.id : 'misafir');

  const duzelt = i => {
    const id = Number(i?.id);
    if (!Number.isFinite(id)) return null;

    const adet = Math.floor(Number(i?.adet));
    if (!Number.isFinite(adet) || adet < 1) return null;

    const fiyat = Number(i?.fiyat);

    return {
      id,
      ad: String(i?.ad ?? ''),
      fiyat: Number.isFinite(fiyat) && fiyat >= 0 ? fiyat : 0,
      resim: String(i?.resim ?? ''),
      renk: String(i?.renk ?? ''),
      adet: Math.min(99, adet)
    };
  };

  function sepetYukle() {
    const veri = depo.al(sepetAnahtari(), []);
    durum.sepet = Array.isArray(veri)
      ? veri.map(duzelt).filter(Boolean)
      : [];
  }

  function sepetKaydet() {
    depo.yaz(sepetAnahtari(), durum.sepet);
  }

  const sepetAdet = () =>
    durum.sepet.reduce((a, i) => a + i.adet, 0);

  const sepetToplam = () =>
    durum.sepet.reduce(
      (a, i) => a + Math.round(i.fiyat * 100) * i.adet, 0
    ) / 100;

  return {
    durum, sepetYukle, sepetKaydet,
    sepetAdet, sepetToplam
  };
})();


// ---- SUPABASE ----
App.supabase = (() => {
  const PROJE_URL =
    'https://byzcguokywrtqsmhqkwz.supabase.co';

  const YAYIN_ANAHTARI =
    'sb_publishable_lo_r2cRa8Tec7GAHRN2eKQ_MbUrZtYf';

  const ZAMAN_ASIMI = 15000;

  let istemci = null;
  let soz = null;

  const hazir = () => istemci !== null;

  function dbAl() {
    if (istemci) return Promise.resolve(istemci);
    if (soz) return soz;

    soz = (async () => {
      let modul;

      try {
        modul = await import(
          'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'
        );
      } catch (e) {
        soz = null;
        throw new Error(
          'Bağlantı kütüphanesi yüklenemedi. İnternetini kontrol et.'
        );
      }

      istemci = modul.createClient(
        PROJE_URL,
        YAYIN_ANAHTARI,
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        }
      );

      return istemci;
    })();

    return soz;
  }

  function zamanli(sozDegeri) {
    return Promise.race([
      sozDegeri,
      new Promise((_, reddet) =>
        setTimeout(
          () => reddet(new Error('Zaman aşımı')),
          ZAMAN_ASIMI
        )
      )
    ]);
  }

  return { hazir, dbAl, zamanli };
})();


// ---- AUTH ----
App.auth = (() => {
  const { $, GECERLI_EP, depo, hataMetni, toast } = App.core;
  const { durum, sepetYukle, sepetKaydet } = App.state;
  const { dbAl, zamanli } = App.supabase;

  const rozetGuncelle = (...args) =>
    App.cart.rozetGuncelle(...args);

  const cizSepet = (...args) =>
    App.cart.cizSepet(...args);

  let mod = 'giris';
  let mesgul = false;
  let sonKullaniciId = null;

  function baslikGuncelle() {
    const b = $('#authBtn');
    if (!b) return;

    if (durum.user) {
      b.textContent = 'Hesabım';
      b.onclick = () => App.account.hesapAc();
    } else {
      b.textContent = 'Giriş';
      b.onclick = () => authAc('giris');
    }
  }

  function authAc(yeniMod, mesaj) {
    mod = yeniMod === 'kayit' ? 'kayit' : 'giris';

    $('#authTitle').textContent =
      mod === 'giris' ? 'Giriş yap' : 'Kayıt ol';

    $('#authSubmit').textContent =
      mod === 'giris' ? 'Giriş yap' : 'Hesap oluştur';

    $('#authSub').textContent = mesaj || (
      mod === 'giris'
        ? 'Sepetin ve siparişlerin hesabına bağlanır.'
        : 'Sipariş verebilmek için kısa bir hesap aç.'
    );

    $('#authSwap').innerHTML = mod === 'giris'
      ? 'Hesabın yok mu? <b>Kayıt ol</b>'
      : 'Hesabın var mı? <b>Giriş yap</b>';

    $('#authErr').textContent = '';

    $('#authSwap').querySelector('b').onclick =
      () => authAc(mod === 'giris' ? 'kayit' : 'giris', mesaj);

    $('#authSheet').classList.add('on');
    $('#aMail').focus();
  }

  function authKapat() {
    $('#authSheet').classList.remove('on');
    $('#aPass').value = '';
    $('#authErr').textContent = '';
  }

  function misafirSepetiBirlestir() {
    const misafir = depo.al('mahur_sepet_misafir', []);

    if (!Array.isArray(misafir) || !misafir.length) return;

    sepetYukle();

    for (const m of misafir) {
      const id = Number(m?.id);
      const adet = Math.floor(Number(m?.adet));

      if (!Number.isFinite(id) || !Number.isFinite(adet) || adet < 1) {
        continue;
      }

      const renk = String(m?.renk ?? '');

      const v = durum.sepet.find(
        i => i.id === id && i.renk === renk
      );

      if (v) {
        v.adet = Math.min(99, v.adet + adet);
      } else {
        durum.sepet.push({
          id,
          ad: String(m?.ad ?? ''),
          fiyat: Number(m?.fiyat) || 0,
          resim: String(m?.resim ?? ''),
          renk,
          adet: Math.min(99, adet)
        });
      }
    }

    sepetKaydet();
    depo.sil('mahur_sepet_misafir');
  }

  function oturumKur(kullanici) {
    const yeni = kullanici ?? null;
    const oncekiId = sonKullaniciId;

    sonKullaniciId = yeni?.id ?? null;
    durum.user = yeni;

    sepetYukle();

    if (yeni && yeni.id !== oncekiId) {
      misafirSepetiBirlestir();
    }

    rozetGuncelle();
    cizSepet();
    baslikGuncelle();
  }

  async function girisYap(mail, pass, btn, hataKutu) {
    const db = await dbAl();

    const { data, error } = await zamanli(
      db.auth.signInWithPassword({
        email: mail,
        password: pass
      })
    );

    if (error) throw error;
    if (!data?.session) throw new Error('Oturum açılamadı.');

    return 'giris';
  }

  async function kayitOl(mail, pass, btn, hataKutu) {
    const db = await dbAl();

    const { data, error } = await zamanli(
      db.auth.signUp({
        email: mail,
        password: pass
      })
    );

    if (error) throw error;

    return data?.session ? 'giris' : 'dogrulama';
  }

  function authBagla() {
    $('#authClose').onclick = authKapat;

    $('#authSwap').querySelector('b').onclick =
      () => authAc(mod === 'giris' ? 'kayit' : 'giris');

    $('#authSubmit').onclick = async () => {
      if (mesgul) return;

      const mail = $('#aMail').value.trim();
      const pass = $('#aPass').value;
      const hataKutu = $('#authErr');
      const btn = $('#authSubmit');
      const islem = mod;

      hataKutu.textContent = '';

      if (!mail) {
        hataKutu.textContent = 'E-posta adresini gir.';
        $('#aMail').focus();
        return;
      }

      if (!GECERLI_EP.test(mail)) {
        hataKutu.textContent = 'Geçerli bir e-posta adresi gir.';
        $('#aMail').focus();
        return;
      }

      if (!pass) {
        hataKutu.textContent = 'Şifreni gir.';
        $('#aPass').focus();
        return;
      }

      if (pass.length < 6) {
        hataKutu.textContent = 'Şifre en az 6 karakter olmalı.';
        $('#aPass').focus();
        return;
      }

      mesgul = true;

      const eskiMetin = btn.textContent;
      btn.disabled = true;

      btn.textContent =
        islem === 'giris' ? 'Giriş yapılıyor…' : 'Hesap açılıyor…';

      try {
        const sonuc = islem === 'giris'
          ? await girisYap(mail, pass, btn, hataKutu)
          : await kayitOl(mail, pass, btn, hataKutu);

        if (sonuc === 'dogrulama') {
          authKapat();
          toast('Doğrulama e-postası gönderildi. Gelen kutunu kontrol et.');
          $('#authSub').textContent =
            'E-postanı doğruladıktan sonra giriş yapabilirsin.';
        } else {
          authKapat();
          toast(islem === 'kayit' ? 'Hesap açıldı' : 'Giriş yapıldı');
        }

        $('#aPass').value = '';
      } catch (e) {
        console.error('[auth]', e);
        hataKutu.textContent = hataMetni(
          e,
          'Giriş yapılamadı. Bilgilerini kontrol et.'
        );
      } finally {
        mesgul = false;
        btn.disabled = false;
        btn.textContent = eskiMetin;
      }
    };

    $('#aPass').addEventListener('keydown', e => {
      if (e.key === 'Enter') $('#authSubmit').click();
    });
  }

  async function cikisYap() {
    try {
      const db = await dbAl();
      await db.auth.signOut();
    } catch (e) {
      console.error('[çıkış]', e);
      toast(hataMetni(e, 'Çıkış yapılamadı.'));
      return false;
    }

    return true;
  }

  return {
    baslikGuncelle,
    authAc,
    authKapat,
    oturumKur,
    authBagla,
    cikisYap
  };
})();


// ---- CART ----
App.cart = (() => {
  const { $, PARA, esc, toast, depo } = App.core;
  const { durum, sepetKaydet, sepetAdet, sepetToplam } = App.state;

  const authAc = (...args) =>
    App.auth.authAc(...args);

  const gonder = (...args) =>
    App.orders.gonder(...args);

  function rozetGuncelle() {
    const el = $('#count');
    if (el) el.textContent = String(sepetAdet());
  }

  function acSepet() {
    $('#drawer').classList.add('on');
    $('#overlay').classList.add('on');
    cizSepet();
  }

  function kapatSepet() {
    $('#drawer').classList.remove('on');
    $('#overlay').classList.remove('on');
  }

  function sepeteEkle(id, adet = 1, renk = null) {
    const p = durum.urunler.find(x => x.id === Number(id));

    if (!p) {
      toast('Ürün bulunamadı.');
      return;
    }

    const miktar = Math.max(1, Math.floor(Number(adet) || 1));
    const secilen = renk ?? p.colors?.[0]?.ad ?? '';

    const mevcut = durum.sepet.find(
      i => i.id === p.id && i.renk === secilen
    );

    if (mevcut) {
      mevcut.adet = Math.min(99, mevcut.adet + miktar);
    } else {
      durum.sepet.push({
        id: p.id,
        ad: p.name,
        fiyat: Number(p.price) || 0,
        resim: p.image_url || '',
        renk: secilen,
        adet: miktar
      });
    }

    sepetKaydet();
    rozetGuncelle();
    toast(`${p.name} sepete eklendi`);
    acSepet();
  }

  function cizSepet() {
    const dbody = $('#dbody');
    const dfoot = $('#dfoot');

    if (!dbody || !dfoot) return;

    if (!durum.sepet.length) {
      dbody.innerHTML =
        '<div class="empty">Sepet boş.<br>Koleksiyondan bir parça seç.</div>';

      dfoot.innerHTML =
        '<button class="btn block ghost" id="kapat2">Koleksiyona dön</button>';

      $('#kapat2').onclick = kapatSepet;
      return;
    }

    dbody.innerHTML = durum.sepet.map((i, ix) => `
      <div class="line">
        <img src="${esc(i.resim)}" alt="">
        <div class="li">
          <b>${esc(i.ad)}</b>
          <span>${esc(i.renk)}</span>
          <div class="qty">
            <button data-az="${ix}" aria-label="Azalt">−</button>
            <span>${i.adet}</span>
            <button data-cok="${ix}" aria-label="Artır">+</button>
            <button data-sil="${ix}" style="width:auto;border:none;margin-left:auto;color:var(--muted);font-size:11.5px">kaldır</button>
          </div>
        </div>
        <div style="font-size:13px;font-weight:500">
          ${PARA(Math.round(i.fiyat * 100) * i.adet / 100)}
        </div>
      </div>
    `).join('') + `
      <label for="not">Hediye notu (en çok 140 karakter)</label>
      <textarea id="not" maxlength="140" rows="2"
        placeholder="Her gün yanında taşıyacağın bir şey olsun istedim.">${esc(durum.not)}</textarea>

      <label for="paket">Teslimat</label>
      <select id="paket">
        <option value="hediye"${durum.teslimat === 'hediye' ? ' selected' : ''}>Hediye kutusunda gönder</option>
        <option value="standart"${durum.teslimat === 'standart' ? ' selected' : ''}>Standart paket</option>
      </select>
    `;

    dfoot.innerHTML = `
      <div class="tot">
        <span>Ara toplam</span>
        <span>${PARA(sepetToplam())}</span>
      </div>
      <button class="btn block" id="odev">Sipariş talebi gönder</button>
      <div class="mini">
        ${durum.user
          ? 'Ödeme alınmaz, talebin kaydedilir.'
          : 'Devam etmek için giriş yapman gerekir.'}
      </div>
    `;

    $('#odev').onclick = () => {
      if (!durum.user) {
        authAc('giris', 'Sipariş vermek için önce giriş yap.');
        return;
      }

      formAc();
    };

    const not = $('#not');

    not.oninput = e => {
      durum.not = e.target.value;
      depo.metinYaz('mahur_not', e.target.value);
    };

    $('#paket').onchange = e => {
      durum.teslimat =
        e.target.value === 'standart' ? 'standart' : 'hediye';
    };

    dbody.querySelectorAll('[data-az]').forEach(b => {
      b.onclick = () => {
        const i = durum.sepet[Number(b.dataset.az)];
        if (!i) return;

        if (i.adet > 1) {
          i.adet -= 1;
        } else {
          durum.sepet.splice(Number(b.dataset.az), 1);
        }

        sepetKaydet();
        rozetGuncelle();
        cizSepet();
      };
    });

    dbody.querySelectorAll('[data-cok]').forEach(b => {
      b.onclick = () => {
        const i = durum.sepet[Number(b.dataset.cok)];
        if (!i) return;

        i.adet = Math.min(99, i.adet + 1);

        sepetKaydet();
        rozetGuncelle();
        cizSepet();
      };
    });

    dbody.querySelectorAll('[data-sil]').forEach(b => {
      b.onclick = () => {
        durum.sepet.splice(Number(b.dataset.sil), 1);

        sepetKaydet();
        rozetGuncelle();
        cizSepet();
      };
    });
  }

  function formAc() {
    const dbody = $('#dbody');
    const dfoot = $('#dfoot');

    durum.not = $('#not')?.value ?? durum.not;

    durum.teslimat =
      $('#paket')?.value === 'standart'
        ? 'standart'
        : (durum.teslimat || 'hediye');

    dbody.innerHTML = `
      <div class="f2">
        <div>
          <label for="ad">Ad soyad</label>
          <input id="ad" autocomplete="name">
        </div>
        <div>
          <label for="tel">Telefon</label>
          <input id="tel" inputmode="tel"
            autocomplete="tel" placeholder="05xx xxx xx xx">
        </div>
      </div>

      <div class="f2">
        <div>
          <label for="il">İl</label>
          <input id="il" autocomplete="address-level1">
        </div>
        <div>
          <label for="ep">E-posta</label>
          <input id="ep" type="email" autocomplete="email"
            value="${esc(durum.user?.email || '')}">
        </div>
      </div>

      <label for="adres">Adres</label>
      <textarea id="adres" rows="3" autocomplete="street-address"></textarea>

      <div style="font-size:12.5px;color:var(--muted);margin-top:14px">
        ${durum.sepet.length} kalem · ${PARA(sepetToplam())}
      </div>

      <div class="err" id="hata"></div>
    `;

    dfoot.innerHTML = `
      <button class="btn block" id="gonder">Talebi tamamla</button>
      <button class="btn block ghost" id="geri" style="margin-top:8px">Sepete dön</button>
    `;

    $('#geri').onclick = cizSepet;
    $('#gonder').onclick = gonder;
    $('#ad').focus();
  }

  function bagla() {
    $('#openCart').onclick = acSepet;
    $('#closeCart').onclick = kapatSepet;
    $('#overlay').onclick = kapatSepet;

    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if ($('#modal')?.classList.contains('on')) return;
      if ($('#drawer').classList.contains('on')) kapatSepet();
    });
  }

  return {
    rozetGuncelle, acSepet, kapatSepet,
    sepeteEkle, cizSepet, formAc, bagla
  };
})();


// ---- ORDERS ----
App.orders = (() => {
  const {
    $, PARA, esc, toast, depo, hataMetni, GECERLI_EP, agHatasi
  } = App.core;

  const { durum, sepetKaydet } = App.state;
  const { dbAl, zamanli } = App.supabase;

  const kapatSepet = (...args) =>
    App.cart.kapatSepet(...args);

  const rozetGuncelle = (...args) =>
    App.cart.rozetGuncelle(...args);

  const authAc = (...args) =>
    App.auth.authAc(...args);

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

    dbody.innerHTML = `
      <div class="done">
        <div class="eyebrow">Talebin alındı</div>
        <div class="code">${esc(kod)}</div>
        <p style="font-size:13px;color:var(--muted)">
          Sipariş numaran bu. "Hesabım"dan takip edebilirsin.
        </p>
      </div>
    `;

    dfoot.innerHTML =
      '<button class="btn block" id="kapat3">Tamam</button>';

    $('#kapat3').onclick = kapatSepet;
  }

  async function gonder() {
    if (gonderiyor) return;

    const hata = $('#hata');
    const yaz = m => {
      if (hata) hata.textContent = m;
    };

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

    if (!durum.user) {
      authAc('giris', 'Sipariş vermek için önce giriş yap.');
      return;
    }

    const btn = $('#gonder');

    gonderiyor = true;

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Kaydediliyor…';
    }

    yaz('');

    try {
      const db = await dbAl();

      const { data, error } = await zamanli(
        db.rpc('create_order', {
          p_order: {
            customer_name: ad,
            phone: tel,
            email: ep || null,
            city: il,
            address: adres,
            gift_note: (durum.not || '').slice(0, 140) || null,
            delivery: durum.teslimat === 'standart'
              ? 'standart'
              : 'hediye'
          },

          p_items: durum.sepet.map(i => ({
            product_id: i.id,
            name: i.ad,
            price: i.fiyat,
            qty: i.adet,
            color: i.renk
          }))
        })
      );

      if (error) throw error;

      if (!data || typeof data !== 'string') {
        throw new Error('Sipariş kodu alınamadı.');
      }

      durum.sepet = [];
      sepetKaydet();
      rozetGuncelle();

      depo.sil('mahur_not');
      durum.not = '';

      basariPaneli(data);

    } catch (e) {
      console.error('[sipariş]', e);
      yaz(siparisHatasi(e));

      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Talebi tamamla';
      }
    } finally {
      gonderiyor = false;
    }
  }

  async function takipEt() {
    const kod = ($('#trackCode')?.value || '').trim().toUpperCase();
    const out = $('#trackOut');

    if (!kod) {
      out.textContent = 'Takip kodu gir.';
      return;
    }

    if (!durum.user) {
      out.textContent = 'Takip için giriş yap.';
      return;
    }

    out.textContent = 'Sorgulanıyor…';

    try {
      const db = await dbAl();

      const { data, error } = await zamanli(
        db.from('orders')
          .select('code,status,created_at')
          .eq('code', kod)
          .eq('user_id', durum.user.id)
          .maybeSingle()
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

  function bagla() {
    $('#trackBtn').onclick = takipEt;

    $('#trackCode').addEventListener('keydown', e => {
      if (e.key === 'Enter') takipEt();
    });
  }

  return { gonder, takipEt, bagla };
})();


// ---- PRODUCTS ----
App.products = (() => {
  const { $, PARA, esc, toast, agHatasi } = App.core;
  const { durum } = App.state;
  const { dbAl, zamanli } = App.supabase;

  const sepeteEkle = (...args) =>
    App.cart.sepeteEkle(...args);

  const CDN = 'https://lorienseparis.com/cdn/shop/files/';

  const YEDEK = [
    {
      id: 1, slug: 'panter', name: 'Panter',
      category: 'cüzdan', price: 669.99,
      old_price: 1339.98, badge: 'yeni',
      description: 'Kabartma amblemli, çift renk hakiki deri cüzdan.',
      image_url: CDN + 'Mermer_uzerinde_panter_amblemli_deri_cuzdan-2.png?v=1797529551&width=1200',
      colors: [
        { ad: 'Siyah/taba', kod: '#1a1512' },
        { ad: 'Kahve', kod: '#4a2f1d' }
      ],
      capacity_cards: 12, capacity_cash: '40 banknot',
      closure: 'Kapaklı'
    },
    {
      id: 2, slug: 'vento', name: 'Vento',
      category: 'cüzdan', price: 599,
      old_price: 1198, badge: '',
      description: 'Çıtçıtlı kapak, on kart gözü ve banknot bölmesi.',
      image_url: CDN + 'loriense-vento-genis.jpg?v=1797984129&width=2400',
      colors: [
        { ad: 'Taba', kod: '#b07a45' },
        { ad: 'Fildişi', kod: '#e8dcc8' },
        { ad: 'Siyah', kod: '#17130f' }
      ],
      capacity_cards: 10, capacity_cash: '50 banknot',
      closure: 'Çıtçıtlı kapak'
    },
    {
      id: 3, slug: 'nero', name: 'Nero',
      category: 'kartlık', price: 499.99,
      old_price: 999.98, badge: '',
      description: 'Yalnız kart taşıyanlar için ince, sert kartlık.',
      image_url: CDN + 'Mermer_uzerinde_acik_siyah_kartlik-1.png?v=1797540701&width=900',
      colors: [
        { ad: 'Siyah', kod: '#141110' },
        { ad: 'Kahve', kod: '#3a271a' }
      ],
      capacity_cards: 10, capacity_cash: 'Yok',
      closure: 'İkiye katlanır'
    },
    {
      id: 4, slug: 'milano', name: 'Milano',
      category: 'çanta', price: 1699,
      old_price: 3398, badge: '',
      description: 'Fermuarlı el çantası, üç renkte.',
      image_url: CDN + 'Espresso_kahverengi_LORIENSE_deri_clutch.png?v=1797844883&width=1200',
      colors: [
        { ad: 'Espresso', kod: '#3b241a' },
        { ad: 'Taba', kod: '#a06b3d' },
        { ad: 'Siyah', kod: '#131010' }
      ],
      capacity_cards: 0, capacity_cash: 'İç bölme',
      closure: 'Fermuar'
    },
    {
      id: 5, slug: 'kanguru', name: 'Kanguru',
      category: 'cüzdan', price: 579.99,
      old_price: 1159.98, badge: '',
      description: 'Klasik erkek cüzdanı, iki renk.',
      image_url: CDN + 'Krem_mermerde_acik_kestane_deri_cuzdan-3.png?v=1797530613&width=900',
      colors: [
        { ad: 'Kestane', kod: '#5a3520' },
        { ad: 'Siyah', kod: '#151110' }
      ],
      capacity_cards: 7, capacity_cash: '50 banknot',
      closure: 'İkiye katlanır'
    },
    {
      id: 6, slug: 'magno', name: 'Magno',
      category: 'cüzdan', price: 629.99,
      old_price: 1259.98, badge: '',
      description: 'Mıknatıslı kapak, az kart ve biraz nakit.',
      image_url: CDN + '64680b82-19fd-4da5-b118-b24c07037767.png?v=1797538889&width=900',
      colors: [
        { ad: 'Koyu kahve', kod: '#3b2a1e' },
        { ad: 'Taba', kod: '#a26c3e' }
      ],
      capacity_cards: 4, capacity_cash: '25 banknot',
      closure: 'Mıknatıslı'
    },
    {
      id: 7, slug: 'ravel', name: 'Ravel',
      category: 'kartlık', price: 529.99,
      old_price: 1059.98, badge: '',
      description: 'Kemerli kartlık, kimliğin için şeffaf göz.',
      image_url: CDN + 'loriense-uclu-genis-2.jpg?v=1797985835&width=2400',
      colors: [{ ad: 'Tütün', kod: '#7a4a24' }],
      capacity_cards: 7, capacity_cash: '—',
      closure: 'Kemerli'
    },
    {
      id: 8, slug: 'duo', name: 'Duo',
      category: 'kartlık', price: 549.99,
      old_price: 1099.98, badge: '',
      description: 'Çıtçıtlı kartlık, iki renk bir arada.',
      image_url: CDN + 'Siyah_ve_taba_DUO_kartlik-1.png?v=1797531444&width=1200',
      colors: [{ ad: 'Siyah/taba', kod: '#1a1512' }],
      capacity_cards: 9, capacity_cash: '2.000 TL’ye kadar',
      closure: 'Çıtçıtlı'
    }
  ];

  const duzelt = p => {
    const id = Number(p?.id);
    const fiyat = Number(p?.price);

    if (!Number.isFinite(id) || !Number.isFinite(fiyat) || !p?.name) {
      return null;
    }

    return {
      id,
      slug: String(p.slug ?? id),
      name: String(p.name),
      category: String(p.category ?? ''),
      description: String(p.description ?? ''),
      price: fiyat,
      old_price: Number.isFinite(Number(p.old_price))
        ? Number(p.old_price)
        : null,
      image_url: String(p.image_url ?? ''),
      colors: Array.isArray(p.colors)
        ? p.colors
            .filter(c => c && c.ad)
            .map(c => ({
              ad: String(c.ad),
              kod: String(c.kod || '#8a8a8a')
            }))
        : [],
      capacity_cards: Number.isFinite(Number(p.capacity_cards))
        ? Number(p.capacity_cards)
        : 0,
      capacity_cash: String(p.capacity_cash ?? ''),
      closure: String(p.closure ?? ''),
      badge: String(p.badge ?? '')
    };
  };

  async function urunleriYukle() {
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

      if (!liste.length) {
        throw new Error('Aktif ürün bulunamadı.');
      }

      durum.urunler = liste;
      durum.gercekVeri = true;

    } catch (e) {
      console.error('[ürünler]', e);

      durum.urunler = YEDEK.map(duzelt).filter(Boolean);
      durum.gercekVeri = false;

      toast(
        agHatasi(e)
          ? 'Bağlantı kurulamadı, ürünler yerel listeden gösteriliyor.'
          : 'Ürünler yüklenemedi, yerel liste gösteriliyor.'
      );
    }
  }

  const kartHTML = p => `
    <article class="card" data-id="${p.id}">
      <div class="ph">
        <img src="${esc(p.image_url)}"
          alt="${esc(p.name)} deri ${esc(p.category)}"
          loading="lazy"
          onerror="this.onerror=null;this.src='https://picsum.photos/seed/${encodeURIComponent(p.slug)}/900/1125'">
        ${p.badge ? `<span class="tag">${esc(p.badge)}</span>` : ''}
      </div>

      <h3>${esc(p.name)}</h3>
      <p class="desc">${esc(p.description)}</p>

      <div class="price">
        ${PARA(p.price)}
        ${p.old_price ? `<s>${PARA(p.old_price)}</s>` : ''}
      </div>

      <div class="row">
        <button class="btn ekle" data-id="${p.id}">Sepete ekle</button>
        <button class="fav" data-fav="${p.id}" aria-label="Favori">♡</button>
      </div>
    </article>
  `;

  function listele() {
    const grid = $('#grid');
    if (!grid) return;

    const liste = durum.aktifKategori === 'tumu'
      ? durum.urunler
      : durum.urunler.filter(
          p => p.category === durum.aktifKategori
        );

    grid.innerHTML = liste.length
      ? liste.map(kartHTML).join('')
      : '<div class="empty" style="grid-column:1/-1">Bu kategoride parça yok.</div>';

    $('#secCount').textContent =
      String(liste.length).padStart(2, '0') + ' parça';
  }

  function detay(id) {
    const p = durum.urunler.find(x => x.id === Number(id));
    if (!p) return;

    const modal = $('#modal');

    modal.innerHTML = `
      <img src="${esc(p.image_url)}" alt="${esc(p.name)}">

      <div class="info">
        <button class="x" id="mClose" aria-label="Kapat">×</button>

        <div class="eyebrow">${esc(p.category)}</div>
        <h2>${esc(p.name)}</h2>
        <p class="md">${esc(p.description)}</p>

        <div class="price" style="font-size:18px">
          ${PARA(p.price)}
          ${p.old_price ? `<s>${PARA(p.old_price)}</s>` : ''}
        </div>

        <label>Renk</label>

        <div class="swatches">
          ${p.colors.map((c, i) => `
            <button class="sw ${i === 0 ? 'on' : ''}"
              data-renk="${esc(c.ad)}">
              <i style="background:${esc(c.kod)}"></i>
            </button>
          `).join('')}
        </div>

        <ul class="specs">
          <li><span>Kart gözü</span><b>${esc(p.capacity_cards || '—')}</b></li>
          <li><span>Nakit</span><b>${esc(p.capacity_cash || '—')}</b></li>
          <li><span>Kapanış</span><b>${esc(p.closure || '—')}</b></li>
          <li><span>Malzeme</span><b>Hakiki deri</b></li>
        </ul>

        <button class="btn block" id="mEkle">Sepete ekle</button>
        <div class="mini">2 yıl atölye garantisi · 14 gün iade</div>
      </div>
    `;

    modal.classList.add('on');
    document.body.style.overflow = 'hidden';

    let secili = p.colors[0]?.ad || '';

    modal.querySelectorAll('.sw').forEach(b => {
      b.onclick = () => {
        modal.querySelectorAll('.sw').forEach(x =>
          x.classList.remove('on')
        );

        b.classList.add('on');
        secili = b.dataset.renk;
      };
    });

    $('#mEkle').onclick = () => {
      sepeteEkle(p.id, 1, secili);
      kapatModal();
    };

    $('#mClose').onclick = kapatModal;
  }

  function kapatModal() {
    const modal = $('#modal');
    modal.classList.remove('on');
    modal.innerHTML = '';
    document.body.style.overflow = '';
  }

  function bagla() {
    const grid = $('#grid');

    grid.addEventListener('click', e => {
      const ekle = e.target.closest('.ekle');

      if (ekle) {
        sepeteEkle(Number(ekle.dataset.id));
        return;
      }

      const fav = e.target.closest('[data-fav]');

      if (fav) {
        fav.classList.toggle('on');
        fav.textContent =
          fav.classList.contains('on') ? '♥' : '♡';
        return;
      }

      const kart = e.target.closest('.card');

      if (kart) detay(kart.dataset.id);
    });

    $('#tabs').addEventListener('click', e => {
      const t = e.target.closest('.tab');
      if (!t) return;

      document.querySelectorAll('.tab').forEach(x =>
        x.classList.remove('on')
      );

      t.classList.add('on');
      durum.aktifKategori = t.dataset.cat;
      listele();
    });

    document.addEventListener('keydown', e => {
      if (
        e.key === 'Escape' &&
        $('#modal').classList.contains('on')
      ) {
        kapatModal();
      }
    });
  }

  return {
    urunleriYukle, listele,
    detay, kapatModal, bagla
  };
})();


// ---- ACCOUNT ----
App.account = (() => {
  const { $, PARA, esc, hataMetni, toast } = App.core;
  const { durum } = App.state;
  const { dbAl, zamanli } = App.supabase;

  const cikisYap = (...args) =>
    App.auth.cikisYap(...args);

  function hesapKapat() {
    $('#accountSheet').classList.remove('on');
  }

  async function hesapAc() {
    if (!durum.user) return;

    $('#accMail').textContent = durum.user.email;
    $('#accBody').innerHTML =
      '<div class="empty">Yükleniyor…</div>';

    $('#accountSheet').classList.add('on');

    try {
      const db = await dbAl();

      const { data, error } = await zamanli(
        db.from('orders')
          .select('code,status,total,created_at,order_items(name,qty,color)')
          .eq('user_id', durum.user.id)
          .order('created_at', { ascending: false })
      );

      if (error) throw error;

      if (!data?.length) {
        $('#accBody').innerHTML =
          '<div class="empty">Henüz sipariş talebin yok.</div>';
        return;
      }

      $('#accBody').innerHTML = data.map(o => `
        <div class="ord">
          <div class="oh">
            <span class="oc">${esc(o.code)}</span>
            <span class="st">${esc(o.status)}</span>
          </div>

          <div style="color:var(--muted);font-size:12px">
            ${new Date(o.created_at).toLocaleDateString('tr-TR')}
            · ${PARA(o.total)}
          </div>

          <ul>
            ${(o.order_items || []).map(i => `
              <li>${i.qty} × ${esc(i.name)}
                ${i.color ? ` · ${esc(i.color)}` : ''}
              </li>
            `).join('')}
          </ul>
        </div>
      `).join('');

    } catch (e) {
      console.error('[sipariş geçmişi]', e);

      $('#accBody').innerHTML = `
        <div class="empty">
          ${esc(hataMetni(e, 'Siparişler yüklenemedi.'))}
        </div>
      `;
    }
  }

  function bagla() {
    $('#accClose').onclick = hesapKapat;

    $('#logout').onclick = async () => {
      const btn = $('#logout');

      btn.disabled = true;

      const oldu = await cikisYap();

      btn.disabled = false;

      if (oldu) {
        hesapKapat();
        toast('Çıkış yapıldı');
      }
    };
  }

  return { hesapKapat, hesapAc, bagla };
})();


// ---- UYGULAMAYI BASLAT ----
async function baslat() {
  App.cart.bagla();
  App.products.bagla();
  App.auth.authBagla();
  App.account.bagla();
  App.orders.bagla();

  App.auth.baslikGuncelle();
  App.cart.rozetGuncelle();

  let db = null;

  try {
    db = await App.supabase.dbAl();
  } catch (e) {
    console.error('[bağlantı]', e);

    App.core.toast(
      'Sunucu bağlantısı kurulamadı. Ürünler yerel listeden gösteriliyor.'
    );
  }

  if (db) {
    try {
      const { data, error } = await db.auth.getSession();

      if (error) console.error('[oturum]', error);

      App.auth.oturumKur(data?.session?.user ?? null);

    } catch (e) {
      console.error('[oturum]', e);
      App.auth.oturumKur(null);
    }

    db.auth.onAuthStateChange((olay, oturum) => {
      if (olay === 'SIGNED_OUT') {
        App.auth.oturumKur(null);
      } else if (oturum?.user) {
        App.auth.oturumKur(oturum.user);
      }
    });

  } else {
    App.auth.oturumKur(null);
  }

  await App.products.urunleriYukle();
  App.products.listele();

  App.state.sepetYukle();
  App.cart.rozetGuncelle();
  App.cart.cizSepet();
}

baslat().catch(e => console.error('[başlatma]', e));

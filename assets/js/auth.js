import { $, GECERLI_EP, depo, hataMetni, toast, esc } from './core.js';
import { durum, sepetYukle, sepetKaydet } from './state.js';
import { dbAl, zamanli } from './supabase.js';
import { rozetGuncelle, cizSepet } from './cart.js';

let mod = 'giris';
let mesgul = false;
let sonKullaniciId = null;

export function baslikGuncelle() {
  const b = $('#authBtn');
  if (!b) return;
  if (durum.user) {
    b.textContent = 'Hesabım';
    b.onclick = () => import('./account.js').then(m => m.hesapAc());
  } else {
    b.textContent = 'Giriş';
    b.onclick = () => authAc('giris');
  }
}

export function authAc(yeniMod, mesaj) {
  mod = yeniMod === 'kayit' ? 'kayit' : 'giris';
  $('#authTitle').textContent = mod === 'giris' ? 'Giriş yap' : 'Kayıt ol';
  $('#authSubmit').textContent = mod === 'giris' ? 'Giriş yap' : 'Hesap oluştur';
  $('#authSub').textContent = mesaj || (mod === 'giris'
    ? 'Sepetin ve siparişlerin hesabına bağlanır.'
    : 'Sipariş verebilmek için kısa bir hesap aç.');
  $('#authSwap').innerHTML = mod === 'giris'
    ? 'Hesabın yok mu? <b>Kayıt ol</b>'
    : 'Hesabın var mı? <b>Giriş yap</b>';
  $('#authErr').textContent = '';
  $('#authSwap').querySelector('b').onclick = () => authAc(mod === 'giris' ? 'kayit' : 'giris', mesaj);
  $('#authSheet').classList.add('on');
  $('#aMail').focus();
}

export function authKapat() {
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
    if (!Number.isFinite(id) || !Number.isFinite(adet) || adet < 1) continue;
    const renk = String(m?.renk ?? '');
    const v = durum.sepet.find(i => i.id === id && i.renk === renk);
    if (v) v.adet = Math.min(99, v.adet + adet);
    else durum.sepet.push({
      id,
      ad: String(m?.ad ?? ''),
      fiyat: Number(m?.fiyat) || 0,
      resim: String(m?.resim ?? ''),
      renk,
      adet: Math.min(99, adet)
    });
  }
  sepetKaydet();
  depo.sil('mahur_sepet_misafir');
}

export function oturumKur(kullanici) {
  const yeni = kullanici ?? null;
  const oncekiId = sonKullaniciId;
  sonKullaniciId = yeni?.id ?? null;
  durum.user = yeni;

  sepetYukle();
  if (yeni && yeni.id !== oncekiId) misafirSepetiBirlestir();
  rozetGuncelle();
  cizSepet();
  baslikGuncelle();
}

async function girisYap(mail, pass, btn, hataKutu) {
  const db = await dbAl();
  const { data, error } = await zamanli(db.auth.signInWithPassword({ email: mail, password: pass }));
  if (error) throw error;
  if (!data?.session) throw new Error('Oturum açılamadı.');
  return 'giris';
}

async function kayitOl(mail, pass, btn, hataKutu) {
  const db = await dbAl();
  const { data, error } = await zamanli(db.auth.signUp({ email: mail, password: pass }));
  if (error) throw error;
  return data?.session ? 'giris' : 'dogrulama';
}

export function authBagla() {
  $('#authClose').onclick = authKapat;
  $('#authSwap').querySelector('b').onclick = () => authAc(mod === 'giris' ? 'kayit' : 'giris');

  $('#authSubmit').onclick = async () => {
    if (mesgul) return;

    const mail = $('#aMail').value.trim();
    const pass = $('#aPass').value;
    const hataKutu = $('#authErr');
    const btn = $('#authSubmit');
    const islem = mod;

    hataKutu.textContent = '';
    if (!mail) { hataKutu.textContent = 'E-posta adresini gir.'; $('#aMail').focus(); return; }
    if (!GECERLI_EP.test(mail)) { hataKutu.textContent = 'Geçerli bir e-posta adresi gir.'; $('#aMail').focus(); return; }
    if (!pass) { hataKutu.textContent = 'Şifreni gir.'; $('#aPass').focus(); return; }
    if (pass.length < 6) { hataKutu.textContent = 'Şifre en az 6 karakter olmalı.'; $('#aPass').focus(); return; }

    mesgul = true;
    const eskiMetin = btn.textContent;
    btn.disabled = true;
    btn.textContent = islem === 'giris' ? 'Giriş yapılıyor…' : 'Hesap açılıyor…';

    try {
      const sonuc = islem === 'giris'
        ? await girisYap(mail, pass, btn, hataKutu)
        : await kayitOl(mail, pass, btn, hataKutu);

      if (sonuc === 'dogrulama') {
        authKapat();
        toast('Doğrulama e-postası gönderildi. Gelen kutunu kontrol et.');
        $('#authSub').textContent = 'E-postanı doğruladıktan sonra giriş yapabilirsin.';
      } else {
        authKapat();
        toast(islem === 'kayit' ? 'Hesap açıldı' : 'Giriş yapıldı');
      }
      $('#aPass').value = '';
    } catch (e) {
      console.error('[auth]', e);
      hataKutu.textContent = hataMetni(e, 'Giriş yapılamadı. Bilgilerini kontrol et.');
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

export async function cikisYap() {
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

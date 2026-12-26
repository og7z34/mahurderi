export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

export const PARA = n => {
  const v = Number(n);
  return (Number.isFinite(v) ? v : 0).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' });
};

export const kurus = n => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.round(v * 100) : 0;
};

const KACIS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => KACIS[c]);

export const GECERLI_EP = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

let toastZaman;
export function toast(mesaj) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = mesaj;
  el.classList.add('on');
  clearTimeout(toastZaman);
  toastZaman = setTimeout(() => el.classList.remove('on'), 2600);
}

export const depo = {
  al(anahtar, varsayilan = null) {
    try {
      const v = localStorage.getItem(anahtar);
      return v === null ? varsayilan : JSON.parse(v);
    } catch { return varsayilan; }
  },
  yaz(anahtar, deger) {
    try { localStorage.setItem(anahtar, JSON.stringify(deger)); return true; }
    catch { return false; }
  },
  sil(anahtar) { try { localStorage.removeItem(anahtar); } catch {} },
  metinAl(anahtar, varsayilan = '') {
    try { return localStorage.getItem(anahtar) ?? varsayilan; } catch { return varsayilan; }
  },
  metinYaz(anahtar, deger) { try { localStorage.setItem(anahtar, deger); } catch {} }
};

export const agHatasi = e =>
  e instanceof TypeError || /failed to fetch|networkerror|load failed|fetch|timeout|zaman aşımı/i.test(e?.message || '');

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

export function hataMetni(e, varsayilan = 'İşlem tamamlanamadı. Tekrar dene.') {
  if (agHatasi(e)) return 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.';
  const m = e?.message || '';
  for (const [kalip, metin] of AUTH_HATALARI) if (kalip.test(m)) return metin;
  return varsayilan;
}

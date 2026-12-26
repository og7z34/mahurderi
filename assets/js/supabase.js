const PROJE_URL = 'https://byzcguokywrtqsmhqkwz.supabase.co';
const YAYIN_ANAHTARI = 'sb_publishable_lo_r2cRa8Tec7GAHRN2eKQ_MbUrZtYf';
const ZAMAN_ASIMI = 15000;

let istemci = null;
let soz = null;

export const hazir = () => istemci !== null;

export function dbAl() {
  if (istemci) return Promise.resolve(istemci);
  if (soz) return soz;

  soz = (async () => {
    let modul;
    try {
      modul = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    } catch (e) {
      soz = null;
      throw new Error('Bağlantı kütüphanesi yüklenemedi. İnternetini kontrol et.');
    }
    istemci = modul.createClient(PROJE_URL, YAYIN_ANAHTARI, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    return istemci;
  })();

  return soz;
}

export function zamanli(sozDegeri) {
  return Promise.race([
    sozDegeri,
    new Promise((_, reddet) =>
      setTimeout(() => reddet(new Error('Zaman aşımı')), ZAMAN_ASIMI))
  ]);
}

import { toast } from './core.js';
import { dbAl } from './supabase.js';
import { durum, sepetYukle } from './state.js';
import { urunleriYukle, listele, bagla as urunBagla } from './products.js';
import { cizSepet, rozetGuncelle, bagla as sepetBagla } from './cart.js';
import { oturumKur, baslikGuncelle, bagla as authBagla } from './auth.js';
import { bagla as hesapBagla } from './account.js';
import { bagla as siparisBagla } from './orders.js';

async function baslat() {
  sepetBagla();
  urunBagla();
  authBagla();
  hesapBagla();
  siparisBagla();

  baslikGuncelle();
  rozetGuncelle();

  let db = null;
  try {
    db = await dbAl();
  } catch (e) {
    console.error('[bağlantı]', e);
    toast('Sunucu bağlantısı kurulamadı. Ürünler yerel listeden gösteriliyor.');
  }

  if (db) {
    try {
      const { data, error } = await db.auth.getSession();
      if (error) console.error('[oturum]', error);
      oturumKur(data?.session?.user ?? null);
    } catch (e) {
      console.error('[oturum]', e);
      oturumKur(null);
    }

    db.auth.onAuthStateChange((olay, oturum) => {
      if (olay === 'SIGNED_OUT') oturumKur(null);
      else if (oturum?.user) oturumKur(oturum.user);
    });
  } else {
    oturumKur(null);
  }

  await urunleriYukle();
  listele();

  sepetYukle();
  rozetGuncelle();
  cizSepet();
}

baslat().catch(e => console.error('[başlatma]', e));

import { depo } from './core.js';

export const durum = {
  user: null,
  urunler: [],
  gercekVeri: false,
  sepet: [],
  aktifKategori: 'tumu',
  teslimat: 'hediye',
  not: depo.metinAl('mahur_not', '')
};

const sepetAnahtari = () => 'mahur_sepet_' + (durum.user ? durum.user.id : 'misafir');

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

export function sepetYukle() {
  const veri = depo.al(sepetAnahtari(), []);
  durum.sepet = Array.isArray(veri) ? veri.map(duzelt).filter(Boolean) : [];
}

export function sepetKaydet() { depo.yaz(sepetAnahtari(), durum.sepet); }

export const sepetAdet = () => durum.sepet.reduce((a, i) => a + i.adet, 0);

export const sepetToplam = () =>
  durum.sepet.reduce((a, i) => a + Math.round(i.fiyat * 100) * i.adet, 0) / 100;

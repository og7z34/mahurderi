import { $, PARA, esc, hataMetni } from './core.js';
import { durum } from './state.js';
import { dbAl, zamanli } from './supabase.js';
import { cikisYap } from './auth.js';
import { toast } from './core.js';

export function hesapKapat() {
  $('#accountSheet').classList.remove('on');
}

export async function hesapAc() {
  if (!durum.user) return;

  $('#accMail').textContent = durum.user.email;
  $('#accBody').innerHTML = '<div class="empty">Yükleniyor…</div>';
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
      $('#accBody').innerHTML = '<div class="empty">Henüz sipariş talebin yok.</div>';
      return;
    }

    $('#accBody').innerHTML = data.map(o => `
      <div class="ord">
        <div class="oh"><span class="oc">${esc(o.code)}</span><span class="st">${esc(o.status)}</span></div>
        <div style="color:var(--muted);font-size:12px">${new Date(o.created_at).toLocaleDateString('tr-TR')} · ${PARA(o.total)}</div>
        <ul>${(o.order_items || []).map(i => `<li>${i.qty} × ${esc(i.name)}${i.color ? ` · ${esc(i.color)}` : ''}</li>`).join('')}</ul>
      </div>`).join('');
  } catch (e) {
    console.error('[sipariş geçmişi]', e);
    $('#accBody').innerHTML = `<div class="empty">${esc(hataMetni(e, 'Siparişler yüklenemedi.'))}</div>`;
  }
}

export function bagla() {
  $('#accClose').onclick = hesapKapat;

  $('#logout').onclick = async () => {
    const btn = $('#logout');
    btn.disabled = true;
    const oldu = await cikisYap();
    btn.disabled = false;
    if (oldu) { hesapKapat(); toast('Çıkış yapıldı'); }
  };
}

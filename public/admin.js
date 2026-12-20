'use strict';
// Michal's screen. All data written with textContent.
const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const show = (id, on) => $(id).classList.toggle('hidden', !on);
async function api(path, opts = {}) {
  const res = await fetch(path, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'שגיאה'), { status: res.status });
  return data;
}
function flash(t, ok = true) { const f = $('flash'); f.textContent = t; f.className = 'msg ' + (ok ? 'ok' : 'err'); }
function button(text, fn, secondary) { const b = el('button', text, secondary ? 'secondary' : ''); b.onclick = async () => { b.disabled = true; try { await fn(); } catch (e) { flash(e.message, false); } finally { b.disabled = false; } }; return b; }
const fmt = (iso) => new Date(iso).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const STATUS = { booked: 'רשומה', waitlist: 'בהמתנה', attended: 'הגיעה', no_show: 'לא הגיעה' };

async function load() {
  let data;
  try { data = await api('/api/admin/classes'); } catch (e) { if (e.status === 401) { show('login', true); return; } throw e; }
  show('login', false); show('logout', true); show('classes', true); show('trainees', true);
  const box = $('cList'); box.replaceChildren();
  for (const c of data.classes) {
    const s = el('div', null, 'class'); const info = el('div');
    info.appendChild(el('strong', `${fmt(c.startsAt)} · ${c.title} · ${c.instructor}${c.cancelled ? ' · בוטל' : ''}`));
    const booked = c.people.filter((p) => p.status !== 'waitlist').length;
    info.appendChild(el('div', `${booked}/12 רשומות`, 'muted'));
    for (const p of c.people) {
      const line = el('div');
      line.appendChild(el('span', `${p.name} (${p.phone}) - ${STATUS[p.status]} `));
      if (p.healthFlag) { const f = el('span', '⚑ הצהרה ', 'flag'); line.appendChild(f); line.appendChild(button('פתיחת הצהרה', async () => {
        const d = await api(`/api/admin/trainees/${p.traineeId}/declaration`);
        const yes = [['pregnant', 'הריון'], ['injury', 'פציעה'], ['surgeryLastYear', 'ניתוח בשנה האחרונה'], ['bloodPressure', 'לחץ דם']].filter(([k]) => d[k]).map(([, t]) => t);
        alert(`${p.name}: ${yes.join(', ')}`);
      }, true)); }
      if (!p.hasDeclaration) line.appendChild(el('span', 'אין הצהרה ', 'muted'));
      if (p.status !== 'waitlist') {
        for (const [m, t] of [['attended', 'הגיעה'], ['no_show', 'לא הגיעה'], ['booked', 'ביטול סימון']]) {
          if (p.status !== m) line.appendChild(button(t, async () => { await api(`/api/admin/bookings/${p.bookingId}/mark`, { method: 'POST', body: { mark: m } }); await load(); }, true));
        }
      }
      info.appendChild(line);
    }
    s.appendChild(info);
    if (!c.cancelled) s.appendChild(button('ביטול השיעור', async () => {
      if (!confirm('לבטל את השיעור? כל הנרשמות יקבלו את הכניסה בחזרה ורשימת ההמתנה תימחק.')) return;
      const r = await api(`/api/admin/classes/${c.id}/cancel`, { method: 'POST' }); flash(`השיעור בוטל. ${r.refunded} כניסות הוחזרו, ${r.cleared} יצאו מרשימת ההמתנה.`); await load();
    }, true));
    box.appendChild(s);
  }
  const { trainees } = await api('/api/admin/trainees');
  const tl = $('tList'); tl.replaceChildren();
  for (const t of trainees) {
    const row = el('div', null, 'class'); row.appendChild(el('span', `${t.first_name}${t.last_initial ? ' ' + t.last_initial + '.' : ''} · ${t.phone}`));
    row.appendChild(button('נמכרה כרטיסייה היום', async () => { if (!confirm(`לרשום כרטיסייה חדשה (10 כניסות) ל${t.first_name}?`)) return; const r = await api(`/api/admin/trainees/${t.id}/cards`, { method: 'POST', body: {} }); flash(r.message); }, true));
    tl.appendChild(row);
  }
}
$('doLogin').onclick = async () => { try { await api('/api/auth/admin-login', { method: 'POST', body: { password: $('pw').value } }); $('pw').value = ''; await load(); } catch (e) { flash(e.message, false); } };
$('logout').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); location.reload(); };
$('addTrainee').onclick = async () => { try { await api('/api/admin/trainees', { method: 'POST', body: { phone: $('tPhone').value, firstName: $('tFirst').value, lastInitial: $('tInitial').value } }); flash('נוספה.'); await load(); } catch (e) { flash(e.message, false); } };
load().catch((e) => flash(e.message, false));

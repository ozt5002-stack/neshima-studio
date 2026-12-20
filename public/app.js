'use strict';
// Trainee page. All data is written with textContent only - architecture §6.
const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const show = (id, on) => $(id).classList.toggle('hidden', !on);

async function api(path, opts = {}) {
  const res = await fetch(path, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'שגיאה'), { code: data.code, status: res.status });
  return data;
}
function flash(text, ok = true) { const f = $('flash'); f.textContent = text; f.className = 'msg ' + (ok ? 'ok' : 'err'); }

const QUESTIONS = [['pregnant', 'האם את בהריון?'], ['injury', 'האם יש לך פציעה (גב, ברכיים, כתפיים או אחר)?'], ['surgeryLastYear', 'האם עברת ניתוח בשנה האחרונה?'], ['bloodPressure', 'האם יש לך בעיית לחץ דם?']];
for (const [key, label] of QUESTIONS) {
  const wrap = el('fieldset'); wrap.appendChild(el('legend', label));
  for (const [val, txt] of [['true', 'כן'], ['false', 'לא']]) {
    const l = el('label'); const i = document.createElement('input');
    i.type = 'radio'; i.name = key; i.value = val; l.appendChild(i); l.appendChild(document.createTextNode(' ' + txt)); wrap.appendChild(l);
  }
  $('questions').appendChild(wrap);
}

const fmt = (iso) => new Date(iso).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

async function load() {
  let me;
  try { me = await api('/api/me'); } catch (e) { if (e.status === 401) { show('login', true); ['me', 'schedule', 'assistant', 'declaration', 'logout'].forEach((s) => show(s, false)); return; } throw e; }
  show('login', false); show('logout', true); show('me', true); show('assistant', true);
  $('hello').textContent = `שלום ${me.firstName}`;
  const valid = me.cards.filter((c) => c.valid);
  $('entries').textContent = valid.length
    ? `נשארו לך ${me.entriesLeft} כניסות. הכרטיסייה בתוקף עד ${new Date(valid[valid.length - 1].validUntil).toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem' })}.`
    : 'אין לך כרטיסייה בתוקף. פני למיכל.';
  $('showName').checked = me.showName;
  show('declaration', !me.declaration.valid);
  show('schedule', me.declaration.valid);
  if (me.declaration.valid) await loadSchedule();
}

async function loadSchedule() {
  const { classes } = await api('/api/classes');
  const box = $('classes'); box.replaceChildren();
  if (!classes.length) box.appendChild(el('p', 'אין שיעורים פתוחים להרשמה כרגע.'));
  for (const c of classes) {
    const row = el('div', null, 'class');
    const info = el('div');
    info.appendChild(el('strong', `${fmt(c.startsAt)} · ${c.title}`));
    info.appendChild(el('div', `${c.instructor} · ${c.durationMin} דק' · ${c.booked}/${c.capacity} רשומות${c.waitlist ? ` · ${c.waitlist} בהמתנה` : ''}`, 'muted'));
    if (c.names.length) info.appendChild(el('div', 'רשומות: ' + c.names.join(', '), 'muted'));
    row.appendChild(info);
    const act = el('div');
    if (c.cancelled && c.myStatus === 'refunded_studio') act.appendChild(el('span', 'השיעור בוטל על ידי הסטודיו. הכניסה חזרה לכרטיסייה.', 'flag'));
    else if (c.cancelled) act.appendChild(el('span', 'בוטל', 'muted'));
    else if (c.myStatus === 'booked') { act.appendChild(el('span', 'את רשומה ✓ ')); act.appendChild(button('ביטול', () => cancel(c.id), true)); }
    else if (c.myStatus === 'waitlist') { act.appendChild(el('span', 'בהמתנה ')); act.appendChild(button('יציאה מההמתנה', () => cancel(c.id), true)); }
    else if (c.booked >= c.capacity) act.appendChild(button('לרשימת ההמתנה', () => post(`/api/classes/${c.id}/waitlist`)));
    else act.appendChild(button('הרשמה', () => post(`/api/classes/${c.id}/book`)));
    row.appendChild(act);
    box.appendChild(row);
  }
}

function button(text, fn, secondary) { const b = el('button', text, secondary ? 'secondary' : ''); b.onclick = async () => { b.disabled = true; try { await fn(); } finally { b.disabled = false; } }; return b; }
async function post(path, body = {}) { try { const r = await api(path, { method: 'POST', body }); flash(r.message || 'בוצע'); } catch (e) { flash(e.message, false); } await load(); }

async function cancel(id) {
  try {
    const p = await api(`/api/classes/${id}/cancel-preview`);
    let confirmLate = false;
    if (p.kind === 'late') {
      if (!confirm('ביטול פחות מ-4 שעות לפני השיעור מוריד כניסה מהכרטיסייה. לבטל בכל זאת?')) return;
      confirmLate = true;
    }
    await post(`/api/classes/${id}/cancel`, { confirmLate });
  } catch (e) { flash(e.message, false); }
}

$('sendCode').onclick = async () => {
  try { const r = await api('/api/auth/request-code', { method: 'POST', body: { phone: $('phone').value } }); flash(r.message); show('codeBox', true); $('code').focus(); } catch (e) { flash(e.message, false); }
};
$('verify').onclick = async () => {
  try { await api('/api/auth/verify-code', { method: 'POST', body: { phone: $('phone').value, code: $('code').value } }); $('flash').className = 'msg hidden'; await load(); } catch (e) { flash(e.message, false); }
};
$('logout').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); location.reload(); };
$('showName').onchange = async () => { try { await api('/api/me', { method: 'PATCH', body: { showName: $('showName').checked } }); flash('נשמר.'); } catch (e) { flash(e.message, false); } };
$('declForm').onsubmit = async (ev) => {
  ev.preventDefault();
  const body = { consent: $('consent').checked };
  for (const [key] of QUESTIONS) { const v = document.querySelector(`input[name=${key}]:checked`); body[key] = v ? v.value === 'true' : null; }
  try { const r = await api('/api/declaration', { method: 'POST', body }); flash(r.message); await load(); } catch (e) { flash(e.message, false); }
};
$('askForm').onsubmit = async (ev) => {
  ev.preventDefault();
  const q = $('question').value.trim(); if (!q) return;
  $('chat').appendChild(el('div', q, 'me')); $('question').value = '';
  try { const r = await api('/api/assistant', { method: 'POST', body: { question: q } }); $('chat').appendChild(el('div', r.answer, 'bot')); }
  catch (e) { $('chat').appendChild(el('div', e.message, 'bot')); }
  $('chat').scrollTop = $('chat').scrollHeight;
};

load().catch((e) => flash(e.message, false));

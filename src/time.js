'use strict';
// Israel time helpers. All limits work on real instants (A-19); these only translate
// between an instant and the Israel wall clock / calendar date.
const TZ = 'Asia/Jerusalem';

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

// Wall-clock parts in Israel for an instant (ms or Date).
function israelParts(instant) {
  const p = {};
  for (const { type, value } of fmt.formatToParts(new Date(instant))) p[type] = value;
  return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour, mm: +p.minute, ss: +p.second };
}

// Offset of Israel from UTC at that instant, in ms.
function offsetMs(instant) {
  const p = israelParts(instant);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm, p.ss);
  return asUtc - Math.floor(new Date(instant).getTime() / 1000) * 1000;
}

// Israel wall time -> instant (ms). Two passes settle the offset around a clock change.
function fromIsrael(y, m, d, hh = 0, mm = 0) {
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let t = wall - offsetMs(wall);
  t = wall - offsetMs(t);
  return t;
}

// 'YYYY-MM-DD' of the Israel calendar day of an instant.
function israelDate(instant) {
  const p = israelParts(instant);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

// 0=Sun..6=Sat of the Israel calendar day of an instant.
function israelWeekday(instant) {
  const p = israelParts(instant);
  return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
}

module.exports = { TZ, israelParts, fromIsrael, israelDate, israelWeekday };

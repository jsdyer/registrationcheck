export function folded(value) {
  return String(value).normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/\s+/g,' ').trim();
}

export function hostname(value) {
  const text = String(value).trim();
  if (!text || /\s|@|\\/.test(text)) return '';
  try {
    const u = new URL(text.includes('://') ? text : 'https://' + text);
    if (!['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.') || u.username || u.password) return '';
    return u.hostname.toLowerCase().replace(/^www\./,'').replace(/\.$/,'');
  } catch { return ''; }
}

export function indexRows(data) {
  return data.rows.map(values => {
    const r = Object.fromEntries(data.fields.map((key, n) => [key, values[n]]));
    r.names = [folded(r.legal), folded(r.operating)];
    r.hosts = [...new Set(r.website.split(/[\s,;|]+/).map(hostname).filter(Boolean))];
    return r;
  });
}

export function search(rows, query, mode = 'auto', status = '') {
  const q = folded(query);
  const number = q.toUpperCase();
  const domain = hostname(q);
  let field = mode;
  if (mode === 'auto') {
    field = /^[a-z]\d{8,10}$/.test(q) ? 'number' : domain ? 'website' : 'name';
  }
  const scored = [];
  for (const r of rows) {
    if (status && r.status !== status) continue;
    let score = 0;
    if (q) {
      if (field === 'number') {
        if (r.number !== number) continue;
      } else if (field === 'website') {
        if (!domain || !r.hosts.includes(domain)) continue;
      } else if (r.names.includes(q)) {
        score = 0;
      } else if (r.names.some(n => n.startsWith(q))) {
        score = 1;
      } else if (r.names.some(n => n.includes(q))) {
        score = 2;
      } else continue;
    }
    scored.push({r,score});
  }
  return scored.sort((a,b)=> a.score-b.score || a.r.legal.localeCompare(b.r.legal,'en') || Number(b.r.status==='Registered')-Number(a.r.status==='Registered') || (b.r.initial || '').localeCompare(a.r.initial || '') || a.r.number.localeCompare(b.r.number)).map(x=>x.r);
}

export function linkedNumber(hash) {
  const n = new URLSearchParams(hash.replace(/^#/, '')).get('msb') || '';
  return /^[A-Z]\d{8,10}$/.test(n.toUpperCase()) ? n.toUpperCase() : '';
}

export function isCalendarDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const value = new Date(text + 'T00:00:00Z');
  return !Number.isNaN(+value) && value.toISOString().slice(0,10) === text;
}

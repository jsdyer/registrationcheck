import {indexRows, isCalendarDate, linkedNumber, search} from './model.mjs';

const $ = id => document.getElementById(id);
let all = [], hits = [], page = 0, settings, snapshot, current = '';
let summary = '';
const num = n => n.toLocaleString('en-CA');

function el(tag, text = '', cls = '') {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (cls) item.className = cls;
  return item;
}
function link(text, href) {
  const a = el('a', text);
  a.href = href;
  return a;
}
const meaning = {
  Registered: 'FINTRAC lists this registration as active in the saved file. Check the official register for changes.',
  Ceased: 'The business reported that it stopped offering the covered services. Check for other numbers under the same legal name.',
  Expired: 'This registration expired. Check for a separate registration under the same name.',
  Revoked: 'FINTRAC revoked this registration. See the official register for the published status.'
};
function context(card, row) {
  const name = row.legal.trim().toUpperCase();
  const related = name ? all.filter(r => r.number !== row.number && r.legal.trim().toUpperCase() === name) : [];
  const paypal = name === 'PAYPAL CANADA CO.';
  card.append(el('p', meaning[row.status] || 'Read the status in the official register.'));
  if (paypal) {
    card.append(el('p','PayPal Canada Co. is the company named in the Canadian account agreement. This number identifies a registration. It cannot tell you which bank or processor delivered a particular withdrawal.'));
  }
  if (related.length) {
    const box = el('div','','related');
    box.append(el('strong','Other records with this legal name'));
    const list = el('ul');
    for (const r of related.sort((a,b)=>b.initial.localeCompare(a.initial))) {
      const li = el('li');
      li.append(link(r.number + ' · ' + r.status, '#msb=' + encodeURIComponent(r.number)));
      if (r.initial) li.append(' · registered ' + r.initial);
      list.append(li);
    }
    box.append(list, el('small','These are name matches across all statuses. The register does not explain why a number changed or confirm a corporate link.'));
    card.append(box);
  }
  const help = el('p');
  help.append(link(paypal ? 'How to trace a PayPal withdrawal' : 'What does registration tell me about a transfer?', './guide/#withdrawal'));
  card.append(help);
}
function detail(rows) {
  $('details').replaceChildren();
  $('record-hint').hidden = !!rows.length;
  $('report-title').textContent = rows.length ? rows[0].number : 'Record details';
  if (!rows.length) return;
  if (rows.length > 1) {
    $('details').append(el('p', `FINTRAC lists ${rows.length} separate rows under this number. All are shown below, including rows outside your status filter.`, 'note'));
  }
  for (const r of rows) {
    const card = el('article'), dl = el('dl');
    card.append(el('span', r.status, 'badge ' + r.status.toLowerCase()), el('h3', r.legal));
    context(card, r);
    for (const [label,val] of [['Legal name',r.legal],['Operating name',r.operating],['Submitted website',r.website],
      ['Services offered',r.services],['Initial registration',r.initial],['Printed expiry',r.expiry],['Cessation date',r.cessation],
      ['Revocation date',r.revocation],['Foreign MSB indicator',r.foreign]]) {
      const line = el('div'); line.append(el('dt',label),el('dd',val && /^\d{4}-\d{2}-\d{2}$/.test(val) && !isCalendarDate(val) ? val + ' (invalid calendar date in source)' : val || 'Not supplied')); dl.append(line);
    }
    card.append(dl);
    if (r.status === 'Registered' && isCalendarDate(r.expiry) && snapshot.file_modified_at && r.expiry < snapshot.file_modified_at.slice(0,10)) {
      card.append(el('p','This row is marked Registered even though the printed expiry precedes the source file date. FINTRAC says registration can continue while a renewal is processed. The register supplies no individual renewal history.', 'note'));
    }
    $('details').append(card);
  }
  const share = el('a','Link to this registration number');
  share.href = '#msb=' + encodeURIComponent(rows[0].number);
  const verify = el('p');
  verify.append(link('Verify in the official FINTRAC registry', 'https://fintrac-canafe.canada.ca/msb-esm/reg-eng'));
  $('details').append(share, verify);
}
function select(n, move = false) {
  current = n;
  detail(all.filter(r=>r.number===n));
  for (const b of $('rows').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.number===n));
  if (move) {
    history.replaceState(null,'','#msb='+encodeURIComponent(n));
    if (matchMedia('(max-width:720px)').matches) $('report').focus();
  }
}
function render() {
  const start = page * settings.pageSize, shown = hits.slice(start, start + settings.pageSize);
  $('summary').textContent = summary || (hits.length ? `${num(hits.length)} matching ${hits.length===1?'row':'rows'}. Showing ${num(start+1)}–${num(start+shown.length)}.` : 'No matching row. Check the full registration number, try the legal or operating name, or remove the status filter.');
  $('rows').replaceChildren();
  for (const r of shown) {
    const b = el('button','','result'); b.type='button'; b.dataset.number=r.number;
    b.setAttribute('aria-pressed',String(r.number===current));
    b.append(el('strong',r.legal),el('span',r.number+' · '+r.status));
    b.addEventListener('click',()=>select(r.number,true)); $('rows').append(b);
  }
  $('pages').hidden=hits.length<=settings.pageSize;
  $('prev').disabled=page===0; $('next').disabled=start+shown.length>=hits.length;
  $('page-label').textContent=`Page ${page+1} of ${Math.max(1,Math.ceil(hits.length/settings.pageSize))}`;
}
function results(examples = false) {
  page=0; summary='';
  if (examples) {
    hits=settings.exampleNumbers.flatMap(n=>all.filter(r=>r.number===n));
    summary=`${hits.length} example rows. Browse the full registry or enter your own search.`;
  } else hits=search(all,$('query').value,$('mode').value,$('status').value);
  select(hits[0]?.number || ''); render();
}
function lookup(q) {
  $('query').value=q; $('mode').value='auto'; $('status').value=''; results();
}
function followHash() {
  const n=linkedNumber(location.hash);
  if (n && all.length) {
    lookup(n);
    const target = hits.length ? $('report') : $('matches');
    if (hits.length) target.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  }
}
function clearLink() {
  if (location.hash.startsWith('#msb=')) history.replaceState(null,'', location.pathname+location.search);
}
async function boot() {
  const load = async p => {const r=await fetch(p);if(!r.ok)throw Error('Registry download failed');return r.json();};
  const [data,stat,cfg] = await Promise.all(['./data/registry.json','./data/status.json','./settings.json'].map(load));
  all=indexRows(data);snapshot=stat;settings=cfg;
  for (const key of Object.keys(stat.status_counts)) {
    const o=el('option',key);o.value=key;$('status').append(o);
  }
  $('form').addEventListener('submit',e=>{e.preventDefault();clearLink();results();});
  $('status').addEventListener('change',()=>{clearLink();results();});
  $('mode').addEventListener('change',()=>{clearLink();if ($('query').value.trim()) results();});
  for (const b of document.querySelectorAll('[data-q]')) b.addEventListener('click',()=>{clearLink();lookup(b.dataset.q);});
  $('browse').addEventListener('click',()=>{clearLink();lookup('');});
  $('prev').onclick=()=>{if(page>0){page--;render();}};
  $('next').onclick=()=>{if((page+1)*settings.pageSize<hits.length){page++;render();}};
  window.addEventListener('hashchange',followHash);
  if (linkedNumber(location.hash)) followHash(); else results(true);
}
boot().catch(()=>{$('summary').textContent='The saved records could not be loaded. Reload the page or open the official FINTRAC registry below.';});

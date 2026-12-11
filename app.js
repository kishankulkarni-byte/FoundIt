// FoundIt — campus lost & found. Data lives in Firebase Firestore (shared across devices).
import { watchItems, addItem, markRecovered, addClaim } from './firebase.js';
const CATS = ['Electronics', 'ID / Cards', 'Keys', 'Bags', 'Books & Notes', 'Clothing', 'Bottles', 'Other'];
const $ = (s, el = document) => el.querySelector(s);
// Local (IST) dates. toISOString() uses UTC, which blocked 'today' before 5:30 AM IST.
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => ymd(new Date());
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };

const SEED = [
  { type: 'found', title: 'Blue Milton water bottle', category: 'Bottles', location: 'Main auditorium, row F', date: daysAgo(1), desc: 'Steel bottle with a NASA sticker and a dent near the cap.', name: 'Security desk', contact: 'security@college.edu' },
  { type: 'lost', title: 'College ID card', category: 'ID / Cards', location: 'Canteen / Block 2', date: daysAgo(2), desc: 'ID card in a red lanyard, name starts with A. 2nd year BCA.', name: 'Ananya', contact: '9876543210' },
  { type: 'found', title: 'Set of 3 keys', category: 'Keys', location: 'Library ground floor', date: daysAgo(3), desc: 'Two silver keys and one small locker key on a Spider-Man keychain.', name: 'Library staff', contact: 'library@college.edu' },
  { type: 'lost', title: 'Boat earbuds case', category: 'Electronics', location: 'Basketball court', date: daysAgo(4), desc: 'Black Boat Airdopes case, scratch on the lid, no earbuds inside.', name: 'Rahul', contact: 'rahul@college.edu' }
];

let items = [];   // filled live from Firestore by watchItems() at the bottom
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- VALIDATION CHALLENGE: prevent invalid or empty input ---------- */
const clean = v => (v ?? '').replace(/\s+/g, ' ').trim();        // whitespace-only counts as empty
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[6-9]\d{9}$/;                                     // 10-digit mobile
const LETTERS = /[a-z]/i;

const rules = {
  type: v => !v && 'Choose whether you lost or found the item.',
  title: v => !v ? 'Item name is required.' : v.length < 3 ? 'Item name must be at least 3 characters.'
    : !LETTERS.test(v) ? 'Item name must contain letters, not just numbers or symbols.' : '',
  category: v => !CATS.includes(v) && 'Pick a category.',
  location: v => !v ? 'Tell us where.' : v.length < 3 ? 'Location must be at least 3 characters.'
    : !LETTERS.test(v) ? 'Location must contain letters.' : '',
  date: v => !v ? 'Date is required.' : v > today() ? 'Date cannot be in the future.'
    : v < daysAgo(365) ? 'Date must be within the last year.' : '',
  desc: v => !v ? 'Description is required.' : v.length < 15 ? `Add a bit more detail (${15 - v.length} more characters).` : '',
  name: v => !v ? 'Your name is required.' : !/^[a-z][a-z .'-]{1,39}$/i.test(v) ? 'Use letters only (2–40 characters).' : '',
  contact: v => !v ? 'Contact is required.' : !(EMAIL.test(v) || PHONE.test(v.replace(/[\s-]/g, '')))
    ? 'Enter a valid email or a 10-digit phone number.' : '',
  proof: v => !v ? 'Describe a detail to prove ownership.' : v.length < 10 ? 'Proof must be at least 10 characters.' : '',
  cContact: v => rules.contact(v)
};

function readValue(form, name) {
  const el = form.elements[name];
  return clean(el instanceof RadioNodeList ? el.value : el.value);
}

function checkField(form, name) {
  const msg = rules[name](readValue(form, name)) || '';
  const el = form.elements[name];
  const inputs = el instanceof RadioNodeList ? [...el] : [el];
  inputs.forEach(i => { i.setAttribute('aria-invalid', !!msg); i.classList.toggle('ok', !msg); });
  $(`.err[data-for="${name}"]`, form).textContent = msg;
  return msg;
}

function validate(form) {
  const errs = Object.keys(rules).filter(n => form.elements[n]).map(n => [n, checkField(form, n)]).filter(([, m]) => m);
  if (errs.length) {
    const f = form.elements[errs[0][0]];
    (f instanceof RadioNodeList ? f[0] : f).focus();
  }
  return errs;
}

// live feedback: validate on blur, re-validate on input once a field has been flagged
function wireLive(form) {
  form.addEventListener('focusout', e => e.target.name in rules && checkField(form, e.target.name));
  form.addEventListener('input', e => { const n = e.target.name; if (n in rules && e.target.getAttribute('aria-invalid')) checkField(form, n); });
  form.addEventListener('change', e => e.target.type === 'radio' && checkField(form, e.target.name));
}

/* ---------- REPORT ---------- */
const form = $('#reportForm');
CATS.forEach(c => { form.category.add(new Option(c, c)); $('#fCat').add(new Option(c, c)); });
form.date.max = today(); form.date.min = daysAgo(365);
wireLive(form);
form.desc.addEventListener('input', () => $('#descCount').textContent = `${form.desc.value.length}/300`);

form.addEventListener('submit', async e => {
  e.preventDefault();
  const errs = validate(form), sum = $('#summary');
  if (errs.length) {
    sum.hidden = false;
    sum.textContent = `Please fix ${errs.length} field${errs.length > 1 ? 's' : ''} before submitting.`;
    return;
  }
  sum.hidden = true;
  const data = Object.fromEntries(Object.keys(rules).filter(n => form.elements[n]).map(n => [n, readValue(form, n)]));
  const dup = items.find(i => i.status === 'open' && i.type === data.type && i.title.toLowerCase() === data.title.toLowerCase() && i.location.toLowerCase() === data.location.toLowerCase());
  if (dup) { sum.hidden = false; sum.textContent = 'This item is already on the board — check it before reporting again.'; return; }
  try { await addItem(data); } catch (err) { sum.hidden = false; sum.textContent = 'Could not save — check your internet and try again.'; return; }
  form.reset(); $('#descCount').textContent = '0/300';
  form.querySelectorAll('.ok').forEach(el => el.classList.remove('ok'));
  toast('Pinned! Your report is on the board.'); show('browse');
});

/* ---------- BROWSE ---------- */
function render() {
  const q = clean($('#q').value).toLowerCase(), t = $('#fType').value, c = $('#fCat').value, open = $('#fOpen').checked;
  const list = items.filter(i => (!t || i.type === t) && (!c || i.category === c) && (!open || i.status === 'open') &&
    (!q || [i.title, i.location, i.desc, i.category].join(' ').toLowerCase().includes(q)));
  $('#board').innerHTML = list.length ? list.map(i => `
    <article class="note ${i.type} ${i.status === 'recovered' ? 'done' : ''}" style="--rot:${(i.id.charCodeAt(0) % 5) - 2}deg">
      <span class="badge">${i.status === 'recovered' ? 'Recovered' : i.type}</span>
      <h3>${esc(i.title)}</h3>
      <p>${esc(i.desc)}</p>
      <p class="meta">${esc(i.category)} · ${esc(i.location)} · ${new Date(i.date).toLocaleDateString()}</p>
      <p class="meta">Reported by ${esc(i.name)}${i.claims ? ` · ${i.claims} claim${i.claims > 1 ? 's' : ''}` : ''}</p>
      ${(i.claimList || []).length ? `<details class="meta"><summary>View claims</summary>${i.claimList.map(c => `<p>“${esc(c.proof)}” · ${esc(c.contact)}</p>`).join('')}</details>` : ''}
      ${i.status === 'open' ? `<div class="row">
        <button class="btn ghost sm" data-act="done" data-id="${i.id}">Mark recovered</button>
        <button class="btn sm" data-act="claim" data-id="${i.id}">${i.type === 'found' ? "It's mine" : 'I found it'}</button></div>` : ''}
    </article>`).join('') : `<p class="empty">${q ? `No items match “${esc(q)}”.` : 'Nothing here yet.'}</p>`;
  const o = items.filter(i => i.status === 'open'), r = items.length - o.length;
  $('#stats').textContent = `${o.filter(i => i.type === 'lost').length} lost · ${o.filter(i => i.type === 'found').length} found · ${r} reunited with owners`;
}
['q', 'fType', 'fCat', 'fOpen'].forEach(id => $('#' + id).addEventListener('input', render));

/* ---------- CLAIM ---------- */
const dlg = $('#claimDlg'), cForm = $('#claimForm');
let claimId = null;
wireLive(cForm);
$('#board').addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const it = items.find(i => i.id === b.dataset.id);
  if (b.dataset.act === 'done') {
    if (confirm(`Mark “${it.title}” as recovered?`)) { markRecovered(it.id).then(() => toast('Great — marked as recovered.')); }
  } else {
    claimId = it.id; cForm.reset(); cForm.querySelectorAll('.err').forEach(s => s.textContent = '');
    cForm.querySelectorAll('[aria-invalid]').forEach(s => { s.removeAttribute('aria-invalid'); s.classList.remove('ok'); });
    $('#claimTitle').textContent = `${it.type === 'found' ? 'Claim' : 'Report finding'}: ${it.title}`;
    dlg.showModal();
  }
});
$('#claimCancel').onclick = () => dlg.close();
cForm.addEventListener('submit', e => {
  e.preventDefault();
  if (validate(cForm).length) return;
  const it = items.find(i => i.id === claimId); addClaim(claimId, { proof: readValue(cForm, 'proof'), contact: readValue(cForm, 'cContact') }); dlg.close();
  toast(`Sent to ${it.name}. They'll contact you to verify.`);
});

/* ---------- NAV ---------- */
function show(v) {
  document.querySelectorAll('.tab').forEach(t => { const a = t.dataset.view === v; t.classList.toggle('active', a); t.setAttribute('aria-selected', a); });
  document.querySelectorAll('.view').forEach(s => s.hidden = s.id !== 'view-' + v);
  if (v === 'browse') render();
}
document.querySelectorAll('.tab').forEach(t => t.onclick = () => show(t.dataset.view));
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600); }
show('browse');

/* ---------- LIVE DATA ---------- */
let seeded = false;
watchItems(list => {
  if (!list.length && !seeded) { seeded = true; SEED.forEach(addItem); return; }  // first run: add sample items
  items = list;
  if (!$('#view-browse').hidden) render();
}, err => toast('Database error: ' + err.code));

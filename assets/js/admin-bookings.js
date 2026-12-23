/* S.E.R.J admin — bookings, transactions & installation schedule */
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const peso = n => n == null || n === '' ? '—' : '₱' + Number(n).toLocaleString('en-PH', { maximumFractionDigits: 0 });
  const isoDay = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const nice = s => s ? new Date(s + 'T00:00').toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' }) : '';
  const STATUS = { new: 'New', confirmed: 'Confirmed', scheduled: 'Scheduled', installed: 'Installed', cancelled: 'Cancelled' };
  let A, db, toast, list = [], editing = null, status = 'new', filter = '', month = new Date(); month.setDate(1);

  window.addEventListener('serj:admin', () => { A = window.SERJ_ADMIN; db = A.db; toast = A.toast; load(); loadQr(); });

  async function load() {
    const { data, error } = await db.from('bookings').select('*').order('created_at', { ascending: false });
    if (error) { $('#bk-list').innerHTML = `<div class="empty">Bookings aren't set up in the database yet.</div>`; return; }
    list = data || []; render();
  }
  function payState(b) {
    const amt = Number(b.amount) || 0, paid = Number(b.amount_paid) || 0;
    if (paid <= 0) return ['unpaid', 'Unpaid'];
    if (amt && paid < amt) return ['partial', 'Partial · ' + peso(paid)];
    return ['paid', 'Paid'];
  }
  function render() { renderStats(); renderList(); renderCal(); renderSchedule(); renderTechs(); }

  function renderStats() {
    const now = new Date(), m0 = isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), today = isoDay(now);
    const nNew = list.filter(b => b.status === 'new').length;
    const up = list.filter(b => b.install_date && b.install_date >= today && !['cancelled', 'installed'].includes(b.status)).length;
    const due = list.filter(b => b.status !== 'cancelled' && payState(b)[0] !== 'paid' && Number(b.amount) > 0)
      .reduce((s, b) => s + (Number(b.amount) - (Number(b.amount_paid) || 0)), 0);
    const sales = list.filter(b => b.status !== 'cancelled' && b.created_at.slice(0, 10) >= m0).reduce((s, b) => s + (Number(b.amount_paid) || 0), 0);
    $('#bk-stats').innerHTML = [[nNew, 'New bookings'], [up, 'Upcoming installations'], [peso(sales), 'Collected this month'], [peso(due), 'Still to collect']]
      .map(([b, s]) => `<div class="o-stat"><span>${s}</span><b>${b}</b></div>`).join('');
    const badge = $('#bk-badge'); badge.hidden = !nNew; badge.textContent = nNew;
  }
  function row(b) {
    const [pk, pl] = payState(b);
    return `<button class="o-row" data-id="${b.id}">
      <div><b>${esc(b.ref)}</b><small>${new Date(b.created_at).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}${b.source === 'website' ? ' · Online' : ' · Added by you'}</small></div>
      <div><b>${esc(b.customer_name)}</b><small>${esc(b.phone)}</small></div>
      <div class="o-items">${esc(b.unit_name || b.service)}${b.qty > 1 ? ' × ' + b.qty : ''}<small>${b.install_date ? 'Install: ' + nice(b.install_date) + (b.install_time ? ' · ' + esc(b.install_time) : '') : b.preferred_date ? 'Wants: ' + nice(b.preferred_date) : ''}</small></div>
      <div class="o-pay">${esc(b.payment_method || '—')}<em class="pay-${pk}">${pl}${b.proof_path ? ' · 📎' : ''}</em></div>
      <span class="st st-${b.status}">${STATUS[b.status] || b.status}</span>
      <b class="o-total">${peso(b.amount)}</b>
    </button>`;
  }
  function renderList() {
    const q = ($('#bk-q').value || '').toLowerCase();
    const l = list.filter(b => (!filter || (filter === 'unpaid' ? b.status !== 'cancelled' && payState(b)[0] !== 'paid' : b.status === filter)) &&
      (!q || `${b.ref} ${b.customer_name} ${b.phone} ${b.unit_name || ''} ${b.service} ${b.address || ''}`.toLowerCase().includes(q)));
    $('#bk-list').innerHTML = l.length ? l.map(row).join('') : `<div class="empty">${list.length ? 'No bookings match.' : 'No bookings yet. Online bookings will show up here — or click “+ New transaction” to add one.'}</div>`;
  }
  $('#bk-filters').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $('#bk-filters').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); filter = b.dataset.f; renderList(); });
  $('#bk-q').addEventListener('input', renderList);
  document.addEventListener('click', e => { const r = e.target.closest('[data-id].o-row, .sc-job, .cal-job'); if (r && r.dataset.id) open(list.find(b => b.id === r.dataset.id)); });

  /* ---------- schedule ---------- */
  function renderCal() {
    const y = month.getFullYear(), m = month.getMonth(), first = new Date(y, m, 1), start = new Date(y, m, 1 - first.getDay());
    $('#cal-title').textContent = first.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
    const today = isoDay(new Date()), jobs = {};
    list.filter(b => b.install_date && b.status !== 'cancelled').forEach(b => (jobs[b.install_date] = jobs[b.install_date] || []).push(b));
    let h = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="cal-dow">${d}</div>`).join('');
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i); const k = isoDay(d), js = jobs[k] || [];
      h += `<div class="cal-day ${d.getMonth() !== m ? 'out' : ''} ${k === today ? 'today' : ''}" data-day="${k}"><span class="n">${d.getDate()}</span>
        ${js.slice(0, 3).map(b => `<div class="cal-job st-${b.status}" data-id="${b.id}" title="${esc(b.customer_name)}">${esc(b.install_time ? b.install_time + ' ' : '')}${esc(b.customer_name.split(' ')[0])}</div>`).join('')}
        ${js.length > 3 ? `<div class="cal-more">+${js.length - 3} more</div>` : ''}</div>`;
    }
    $('#cal-grid').innerHTML = h;
  }
  $('#cal-prev').addEventListener('click', () => { month.setMonth(month.getMonth() - 1); renderCal(); });
  $('#cal-next').addEventListener('click', () => { month.setMonth(month.getMonth() + 1); renderCal(); });
  $('#cal-today').addEventListener('click', () => { month = new Date(); month.setDate(1); renderCal(); });
  $('#cal-grid').addEventListener('click', e => {
    if (e.target.closest('.cal-job')) return; const d = e.target.closest('.cal-day'); if (!d) return;
    open(null, { install_date: d.dataset.day, status: 'scheduled' });
  });
  function job(b) {
    const [pk, pl] = payState(b);
    return `<button class="sc-job" data-id="${b.id}"><div class="sc-date"><b>${b.install_date ? new Date(b.install_date + 'T00:00').getDate() : '—'}</b><span>${b.install_date ? new Date(b.install_date + 'T00:00').toLocaleDateString('en-PH', { month: 'short' }) : ''}</span></div>
      <div class="sc-info"><b>${esc(b.customer_name)} <span class="st st-${b.status}">${STATUS[b.status]}</span></b>
      <small>${b.install_date ? nice(b.install_date) + (b.install_time ? ' · ' + esc(b.install_time) : '') : 'Prefers ' + (nice(b.preferred_date) || 'any day') + (b.preferred_time ? ' · ' + esc(b.preferred_time) : '')}${b.technician ? ' · ' + esc(b.technician) : ''}</small>
      <small>${esc(b.unit_name || b.service)}${b.qty > 1 ? ' × ' + b.qty : ''} · ${esc(b.address || 'No address')}</small></div>
      <div class="sc-pay"><em class="pay-${pk}">${pl}</em><a href="tel:${esc(b.phone)}" onclick="event.stopPropagation()">${esc(b.phone)}</a></div></button>`;
  }
  function renderSchedule() {
    const today = isoDay(new Date());
    const up = list.filter(b => b.install_date && b.install_date >= today && !['cancelled', 'installed'].includes(b.status))
      .sort((a, b) => (a.install_date + (a.install_time || '')).localeCompare(b.install_date + (b.install_time || '')));
    const wait = list.filter(b => !b.install_date && ['new', 'confirmed'].includes(b.status) && b.service !== '')
      .sort((a, b) => String(a.preferred_date || '9').localeCompare(String(b.preferred_date || '9')));
    $('#sc-list').innerHTML = up.length ? up.map(job).join('') : `<div class="empty">No upcoming installations.</div>`;
    $('#sc-wait').innerHTML = wait.length ? wait.map(job).join('') : `<div class="empty">All bookings have a schedule. 👍</div>`;
  }
  function renderTechs() {
    $('#tech-list').innerHTML = [...new Set(list.map(b => b.technician).filter(Boolean))].map(t => `<option>${esc(t)}</option>`).join('');
  }

  /* ---------- modal ---------- */
  const f = $('#bk-form'), E = n => f.elements[n];
  function fillUnits(sel) {
    const ps = A.products().filter(p => p.active || p.id === sel), by = {};
    ps.forEach(p => (by[p.brand] = by[p.brand] || []).push(p));
    E('product_id').innerHTML = '<option value="">— None / not decided —</option>' + Object.keys(by).sort().map(b =>
      `<optgroup label="${esc(b)}">${by[b].map(p => `<option value="${p.id}">${esc(p.name)}${p.price != null ? ' — ' + peso(p.price) : ''}</option>`).join('')}</optgroup>`).join('');
    E('product_id').value = sel || '';
  }
  function setStatus(s) { status = s; $('#bk-status').querySelectorAll('.st').forEach(b => b.classList.toggle('on', b.dataset.s === s)); }
  $('#bk-status').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) setStatus(b.dataset.s); });
  function paybar() {
    const amt = Number(E('amount').value) || 0, paid = Number(E('amount_paid').value) || 0;
    $('#bk-paybar').innerHTML = amt ? `<div class="pbar"><i style="width:${Math.min(100, paid / amt * 100)}%"></i></div>
      <div class="pbar-t"><span>${paid >= amt ? 'Fully paid' : 'Balance: <b>' + peso(amt - paid) + '</b>'}</span>${paid < amt ? `<button type="button" class="link-btn" id="bk-full">Mark fully paid</button>` : ''}</div>` : '';
  }
  f.addEventListener('input', e => { if (['amount', 'amount_paid'].includes(e.target.name)) paybar(); });
  $('#bk-paybar').addEventListener('click', e => { if (e.target.id === 'bk-full') { E('amount_paid').value = E('amount').value; paybar(); } });
  function autoAmount() {
    const p = A.products().find(x => x.id === E('product_id').value);
    if (p && p.price != null) E('amount').value = Number(p.price) * Math.max(1, Number(E('qty').value) || 1);
    paybar();
  }
  E('product_id').addEventListener('change', autoAmount); E('qty').addEventListener('input', autoAmount);
  E('install_date').addEventListener('change', () => { if (E('install_date').value && ['new', 'confirmed'].includes(status)) setStatus('scheduled'); });

  async function open(b, preset) {
    editing = b || null; f.reset();
    const v = { ...(preset || {}), ...(b || {}) };
    ['customer_name', 'phone', 'email', 'address', 'service', 'qty', 'amount', 'amount_paid', 'notes', 'install_date', 'install_time', 'technician', 'payment_method', 'admin_notes']
      .forEach(k => { if (v[k] != null) E(k).value = v[k]; });
    if (v.amount_paid == null) E('amount_paid').value = 0;
    fillUnits(v.product_id); setStatus(v.status || 'confirmed');
    $('#bk-title').textContent = b ? `Booking ${b.ref}` : 'New transaction';
    $('#bk-sub').textContent = b ? `${b.source === 'website' ? 'Booked online' : 'Added by you'} · ${new Date(b.created_at).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}` : 'For walk-in, phone or Messenger sales';
    $('#bk-pref').innerHTML = b && b.preferred_date ? `Customer prefers <b>${nice(b.preferred_date)}</b>${b.preferred_time ? ' · ' + esc(b.preferred_time) : ''}` : '';
    $('#bk-contact').innerHTML = b ? `<a class="pill pill-edit" href="tel:${esc(b.phone)}">Call</a><a class="pill pill-edit" href="sms:${esc(b.phone)}">Text</a>${b.address ? `<a class="pill pill-edit" target="_blank" rel="noopener" href="https://www.google.com/maps/search/${encodeURIComponent(b.address)}">Map</a>` : ''}` : '';
    $('#bk-delete').hidden = !b;
    const pr = $('#bk-proof'); pr.hidden = true; pr.innerHTML = '';
    if (b && b.proof_path) {
      pr.hidden = false; pr.textContent = 'Loading payment screenshot…';
      const { data } = await db.storage.from('payment-proofs').createSignedUrl(b.proof_path, 3600);
      pr.innerHTML = data ? `<a href="${data.signedUrl}" target="_blank" rel="noopener"><img src="${data.signedUrl}" alt="Payment screenshot"></a>Customer's payment screenshot — tap to open full size` : 'Could not load the screenshot.';
    }
    paybar(); $('#bk-modal').hidden = false;
  }
  const close = () => { $('#bk-modal').hidden = true; editing = null; };
  document.querySelectorAll('[data-bkclose]').forEach(b => b.addEventListener('click', close));
  $('#bk-modal').addEventListener('click', e => { if (e.target.id === 'bk-modal') close(); });
  $('#bk-add').addEventListener('click', () => open(null));
  $('#sc-add').addEventListener('click', () => open(null, { status: 'scheduled', install_date: isoDay(new Date()) }));

  function newRef() {
    const t = new Date(), p = n => String(n).padStart(2, '0');
    const r = Array.from(crypto.getRandomValues(new Uint8Array(4)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
    return `SERJ-${String(t.getFullYear()).slice(2)}${p(t.getMonth() + 1)}${p(t.getDate())}-${r}`;
  }
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const v = n => E(n).value.trim(), num = n => v(n) === '' ? null : Number(v(n));
    if (!v('customer_name') || !v('phone')) { toast('Name and mobile number are required'); return; }
    const p = A.products().find(x => x.id === E('product_id').value);
    const row = {
      customer_name: v('customer_name'), phone: v('phone'), email: v('email') || null, address: v('address') || null,
      service: v('service'), product_id: p ? p.id : null, unit_name: p ? p.name : (editing ? editing.unit_name : null),
      qty: Math.max(1, num('qty') || 1), amount: num('amount'), amount_paid: num('amount_paid') || 0,
      payment_method: v('payment_method'), status, install_date: v('install_date') || null, install_time: v('install_time') || null,
      technician: v('technician') || null, notes: v('notes') || null, admin_notes: v('admin_notes') || null, updated_at: new Date().toISOString()
    };
    if (!p && editing && editing.product_id === null && editing.unit_name) row.unit_name = editing.unit_name;
    row.payment_status = row.amount_paid <= 0 ? 'unpaid' : (row.amount && row.amount_paid < row.amount ? 'partial' : 'paid');
    const btn = $('#bk-save'); btn.disabled = true;
    const res = editing ? await db.from('bookings').update(row).eq('id', editing.id) : await db.from('bookings').insert({ ...row, ref: newRef(), source: 'admin' });
    btn.disabled = false;
    if (res.error) { toast('Save failed — try again'); return; }
    const wasNew = !editing; close(); await load(); toast(wasNew ? 'Transaction added' : 'Booking saved');
  });
  $('#bk-delete').addEventListener('click', async () => {
    if (!editing || !confirm(`Delete booking ${editing.ref} of ${editing.customer_name}? This can't be undone. Tip: set it to “Cancelled” to keep a record.`)) return;
    if (editing.proof_path) await db.storage.from('payment-proofs').remove([editing.proof_path]);
    const { error } = await db.from('bookings').delete().eq('id', editing.id);
    if (error) { toast('Delete failed'); return; }
    close(); await load(); toast('Booking deleted');
  });

  /* ---------- payment QR (settings tab) ---------- */
  async function loadQr() {
    const { data } = await db.from('settings').select('key,value').in('key', ['qr_gcash', 'qr_bdo']);
    const s = Object.fromEntries((data || []).map(r => [r.key, r.value]));
    $('#qr-gcash-prev').innerHTML = `<img src="${esc(s.qr_gcash || 'assets/img/qr-gcash.jpg')}" alt="">`;
    $('#qr-bdo-prev').innerHTML = `<img src="${esc(s.qr_bdo || 'assets/img/qr-bdo.jpg')}" alt="">`;
  }
  document.querySelectorAll('[data-qr]').forEach(btn => btn.addEventListener('click', () => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/png,image/jpeg,image/webp';
    i.onchange = async () => {
      const file = i.files[0]; if (!file) return; toast('Uploading…');
      const path = `qr/${btn.dataset.qr}-${Date.now()}.${(file.name.split('.').pop() || 'png').toLowerCase()}`;
      const { error } = await db.storage.from('product-images').upload(path, file, { contentType: file.type });
      if (error) { toast('Upload failed — try again'); return; }
      const url = db.storage.from('product-images').getPublicUrl(path).data.publicUrl;
      const r = await db.from('settings').upsert({ key: btn.dataset.qr, value: url, updated_at: new Date().toISOString() });
      toast(r.error ? 'Save failed' : 'QR code replaced'); loadQr();
    };
    i.click();
  }));
})();

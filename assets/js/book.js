/* S.E.R.J — online booking: unit + installation schedule + payment */
(function () {
  const $ = s => document.querySelector(s);
  const form = $('#book-form'); if (!form) return;
  const C = window.SERJ_CONFIG || {};
  const MSG_DEFAULT = 'https://m.me/61565358394144';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const peso = n => '₱' + Number(n).toLocaleString('en-PH', { maximumFractionDigits: 0 });
  const hpTxt = h => h ? Number(h).toFixed(1) + ' HP' : '';
  if (!C.url || !C.key || !window.supabase) { $('#book-off').hidden = false; form.hidden = true; return; }
  const db = window.supabase.createClient(C.url, C.key);

  let products = [], S = {}, proofFile = null;
  const el = n => form.elements[n];

  // dates: earliest tomorrow
  const d = new Date(); d.setDate(d.getDate() + 1);
  const iso = x => new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  el('preferred_date').min = iso(d);

  async function init() {
    const [{ data: p }, { data: s }] = await Promise.all([
      db.from('products').select('id,name,brand,hp,price,type').eq('active', true).order('brand').order('sort'),
      db.from('settings').select('key,value')
    ]);
    products = p || []; S = Object.fromEntries((s || []).map(r => [r.key, (r.value || '').trim()]));
    const byBrand = {};
    products.forEach(x => (byBrand[x.brand] = byBrand[x.brand] || []).push(x));
    el('product_id').innerHTML = '<option value="">Not sure yet — help me choose</option>' +
      Object.keys(byBrand).sort().map(b => `<optgroup label="${esc(b)}">${byBrand[b].map(x =>
        `<option value="${x.id}">${esc(x.name)}${x.price != null ? ' — ' + peso(x.price) : ''}</option>`).join('')}</optgroup>`).join('');
    const q = new URLSearchParams(location.search);
    if (q.get('unit') && products.some(x => x.id === q.get('unit'))) el('product_id').value = q.get('unit');
    if (q.get('service')) [...el('service').options].forEach(o => { if (o.value.toLowerCase().startsWith(q.get('service').toLowerCase())) el('service').value = o.value; });
    update();
  }

  function unit() { return products.find(x => x.id === el('product_id').value) || null; }
  function needsUnit() { return el('service').value === 'Brand-new unit + installation'; }
  function total() {
    const u = unit(), qty = Math.max(1, Number(el('qty').value) || 1);
    return needsUnit() && u && u.price != null ? Number(u.price) * qty : null;
  }
  function pay() { return (form.querySelector('[name="payment_method"]:checked') || {}).value || 'Cash'; }

  function update() {
    $('#unit-row').hidden = !needsUnit();
    form.querySelectorAll('.pay-opt').forEach(o => o.classList.toggle('on', o.querySelector('input').checked));
    const u = unit(), t = total(), qty = Math.max(1, Number(el('qty').value) || 1);
    $('#sum-lines').innerHTML =
      `<div class="sum-line"><span>Service</span><b>${esc(el('service').value)}</b></div>` +
      (needsUnit() ? `<div class="sum-line"><span>Unit</span><b>${u ? esc(u.name) : 'To be confirmed'}</b></div>` +
        `<div class="sum-line"><span>Quantity</span><b>${qty}</b></div>` : '') +
      `<div class="sum-line"><span>Installation</span><b>${needsUnit() ? 'Free 10 ft copper tube' : 'Quoted after check'}</b></div>`;
    $('#sum-total').innerHTML = `<span>Total</span><b>${t != null ? peso(t) : 'To be confirmed'}</b>`;
    const m = pay(), box = $('#pay-box');
    if (m === 'Cash') { box.innerHTML = `<p class="pb-note" style="margin:0">Pay in cash when our team arrives for the installation. We'll confirm the final amount with you before the schedule.</p>`; $('#proof-wrap').hidden = true; return; }
    const qr = m === 'GCash' ? (S.qr_gcash || 'assets/img/qr-gcash.jpg') : (S.qr_bdo || 'assets/img/qr-bdo.jpg');
    const name = m === 'GCash' ? (S.gcash_name || '') : (S.bdo_name || '');
    box.innerHTML = `<div class="pb-head"><span>Pay via <b style="color:var(--navy)">${m}</b></span><strong>${t != null ? peso(t) : 'Amount to be confirmed'}</strong></div>
      ${name ? `<div class="pb-row"><span>Account</span><b>${esc(name)}</b></div>` : ''}
      <img class="pb-qr" src="${esc(qr)}" alt="${m} QR code">
      <p class="pb-note">Scan the QR with your ${m === 'GCash' ? 'GCash' : 'BDO or any banking'} app${t != null ? ', send the exact amount' : ''}, then upload your screenshot below.${t == null ? ' Not sure of the amount yet? You can skip payment for now — we\'ll confirm the price first.' : ''}</p>`;
    $('#proof-wrap').hidden = false;
  }
  form.addEventListener('input', update); form.addEventListener('change', update);

  el('proof').addEventListener('change', e => {
    proofFile = e.target.files[0] || null;
    const lab = $('#proof-lab');
    lab.classList.toggle('has', !!proofFile);
    lab.querySelector('b').textContent = proofFile ? proofFile.name : 'Upload payment screenshot';
    lab.querySelector('small').textContent = proofFile ? 'Tap to change' : 'JPG or PNG · optional, you can also send it on Messenger';
  });

  async function shrink(file) {
    try {
      const img = await createImageBitmap(file); const s = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    } catch (e) { return file; }
  }
  function makeRef() {
    const t = new Date(), p = n => String(n).padStart(2, '0');
    const r = Array.from(crypto.getRandomValues(new Uint8Array(4)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
    return `SERJ-${String(t.getFullYear()).slice(2)}${p(t.getMonth() + 1)}${p(t.getDate())}-${r}`;
  }
  const msg = (t, ok) => { const m = $('#book-msg'); m.className = 'form-msg ' + (ok ? 'ok' : 'err'); m.textContent = t; };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (el('website').value) return; // bot trap
    const v = n => el(n).value.trim();
    if (v('customer_name').length < 2) return msg('Please enter your full name.'), el('customer_name').focus();
    if (v('phone').replace(/\D/g, '').length < 10) return msg('Please enter a valid mobile number, e.g. 0917 123 4567.'), el('phone').focus();
    if (v('address').length < 8) return msg('Please enter your complete address (house no., street, barangay, town).'), el('address').focus();
    if (!v('preferred_date')) return msg('Please pick your preferred installation date.'), el('preferred_date').focus();
    const btn = $('#book-btn'); btn.disabled = true; btn.textContent = 'Sending…'; $('#book-msg').className = 'form-msg';
    const ref = makeRef(), u = unit(), m = pay();
    try {
      let proof_path = null;
      if (proofFile && m !== 'Cash') {
        const blob = await shrink(proofFile); proof_path = `${ref}.jpg`;
        const { error } = await db.storage.from('payment-proofs').upload(proof_path, blob, { contentType: 'image/jpeg' });
        if (error) proof_path = null;
      }
      const row = {
        ref, source: 'website', customer_name: v('customer_name'), phone: v('phone'), email: v('email') || null, address: v('address'),
        service: v('service'), product_id: needsUnit() && u ? u.id : null, unit_name: needsUnit() ? (u ? u.name : 'Help me choose') : null,
        qty: needsUnit() ? Math.max(1, Number(el('qty').value) || 1) : 1, amount: total(), payment_method: m, proof_path,
        preferred_date: v('preferred_date'), preferred_time: v('preferred_time'), notes: v('notes') || null
      };
      const { error } = await db.from('bookings').insert(row);
      if (error) throw error;
      done(row);
    } catch (err) {
      msg('Sorry, your booking could not be sent. Please try again or message us on Messenger.');
      btn.disabled = false; btn.textContent = 'Confirm booking';
    }
  });

  function done(r) {
    const MSG = S.messenger || MSG_DEFAULT;
    const text = `Hi S.E.R.J! I just booked online. Reference: ${r.ref}` + (r.proof_path ? ' (payment screenshot uploaded)' : '');
    const when = new Date(r.preferred_date + 'T00:00').toLocaleDateString('en-PH', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' });
    $('#book-wrap').innerHTML = `<div class="ty"><div class="ty-card">
      <div class="ty-check">✓</div>
      <h1>Booking <strong>received.</strong></h1>
      <p class="lead">Salamat, ${esc(r.customer_name.split(' ')[0])}! We'll call or message you to confirm your installation schedule.</p>
      <div class="ty-no">${r.ref}</div>
      <div class="ty-lines" style="margin-top:18px">
        <div class="sum-line"><span>Service</span><b>${esc(r.service)}</b></div>
        ${r.unit_name ? `<div class="sum-line"><span>Unit</span><b>${esc(r.unit_name)}${r.qty > 1 ? ' × ' + r.qty : ''}</b></div>` : ''}
        <div class="sum-line"><span>Preferred date</span><b>${when} · ${esc(r.preferred_time)}</b></div>
        <div class="sum-line"><span>Payment</span><b>${r.payment_method === 'Cash' ? 'Cash on installation' : esc(r.payment_method) + (r.proof_path ? ' · screenshot received' : ' · send screenshot on Messenger')}</b></div>
        <div class="sum-line"><span>Total</span><b>${r.amount != null ? peso(r.amount) : 'To be confirmed'}</b></div>
      </div>
      <div class="ty-next"><a class="btn btn-primary" href="${MSG + (MSG.includes('?') ? '&' : '?') + 'text=' + encodeURIComponent(text)}" target="_blank" rel="noopener">Send reference on Messenger</a><a class="btn btn-ghost" href="catalog.html">Back to catalog</a></div>
    </div></div>`;
    scrollTo({ top: 0, behavior: 'smooth' });
  }

  init().catch(() => { $('#book-off').hidden = false; form.hidden = true; });
})();

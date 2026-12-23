/* S.E.R.J admin panel */
(function () {
  const $ = s => document.querySelector(s);
  const C = window.SERJ_CONFIG || {};
  if (!C.url || !C.key || !window.supabase) { $('#setup').hidden = false; return; }
  const db = window.supabase.createClient(C.url, C.key);
  const BUCKET = 'product-images';
  const LOGO = { midea:'midea', tcl:'tcl', koppel:'koppel', kolin:'kolin', daikin:'daikin', carrier:'carrier', lg:'lg', samsung:'samsung', aux:'aux-brand', mitsubishi:'mitsubishi', 'mitsubishi heavy industries':'mitsubishi' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const peso = n => '₱' + Number(n).toLocaleString('en-PH');
  let products = [], editing = null, newImage = undefined;

  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.style.opacity = 1; t.style.transform = 'translate(-50%,0)'; clearTimeout(t._h); t._h = setTimeout(() => { t.style.opacity = 0; t.style.transform = 'translate(-50%,20px)'; }, 2200); }

  /* ---------- auth ---------- */
  async function boot() {
    const { data: { session } } = await db.auth.getSession();
    if (!session) { $('#login').hidden = false; $('#app').hidden = true; return; }
    const { data: ok } = await db.rpc('is_admin');
    if (!ok) { await db.auth.signOut(); $('#login').hidden = false; $('#login-msg').textContent = 'This account is not allowed to edit the website.'; return; }
    $('#login').hidden = true; $('#app').hidden = false; $('#who').textContent = session.user.email;
    window.SERJ_ADMIN = { db, toast, showTab, products: () => products };
    await Promise.all([loadProducts(), loadSettings(), loadBrands(), loadGallery()]);
    window.dispatchEvent(new Event('serj:admin'));
  }
  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault(); const btn = $('#login-btn'); btn.disabled = true; $('#login-msg').textContent = '';
    const { error } = await db.auth.signInWithPassword({ email: $('#login-email').value.trim(), password: $('#login-pass').value });
    btn.disabled = false;
    if (error) { $('#login-msg').textContent = 'Wrong email or password.'; return; }
    boot();
  });
  $('#logout').addEventListener('click', async () => { await db.auth.signOut(); location.reload(); });

  /* ---------- tabs ---------- */
  function showTab(name) {
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('.panel').forEach(p => p.hidden = p.id !== 'tab-' + name);
  }
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  document.querySelector('[data-go="products-add"]').addEventListener('click', () => { showTab('products'); openModal(null); });

  /* ---------- products ---------- */
  async function loadProducts() {
    const { data, error } = await db.from('products').select('*').order('sort').order('name');
    if (error) { toast('Could not load units'); return; }
    products = data || []; renderProducts(); renderDash();
  }
  function thumb(p) {
    if (p.image_url) return `<img class="p-thumb" src="${esc(p.image_url)}" alt="" style="width:56px;height:44px;object-fit:cover;border-radius:8px">`;
    const k = LOGO[String(p.brand || '').toLowerCase()];
    return k ? `<img class="p-thumb logo" src="assets/brands/${k}.png" alt="" style="width:56px;height:44px;border-radius:8px;border:1px solid var(--line)">` : `<div class="glyph" style="background:var(--blue)">${esc((p.brand || '?')[0])}</div>`;
  }
  function renderProducts() {
    const q = ($('#p-q').value || '').toLowerCase(), f = $('#p-filter').value;
    const list = products.filter(p => (!q || `${p.name} ${p.brand} ${p.type}`.toLowerCase().includes(q)) &&
      (!f || (f === 'on' && p.active) || (f === 'off' && !p.active) || (f === 'star' && p.featured)));
    $('#p-list').innerHTML = list.length ? list.map(p => `
      <div class="p-row ${p.active ? '' : 'off'}" data-id="${p.id}">
        <div class="order"><button class="mini" data-move="-1" title="Move up">▲</button><button class="mini" data-move="1" title="Move down">▼</button></div>
        ${thumb(p)}
        <div class="info"><h4>${esc(p.name)}</h4><div class="meta">${esc(p.brand)} · ${esc(p.type)}${p.hp ? ' · ' + p.hp + ' HP' : ''}</div></div>
        <label class="price">Price (₱)<input type="number" min="0" step="1" value="${p.price ?? ''}" placeholder="Message for price" data-price></label>
        <div class="acts">
          <button class="pill ${p.featured ? 'pill-star' : 'pill-off'}" data-act="star">★ ${p.featured ? 'On homepage' : 'Add to homepage'}</button>
          <button class="pill ${p.active ? 'pill-on' : 'pill-hidden'}" data-act="vis">${p.active ? 'Visible' : 'Hidden'}</button>
          <button class="pill pill-edit" data-act="photo">${p.image_url ? 'Replace photo' : 'Add photo'}</button>
          <button class="pill pill-edit" data-act="edit">Edit</button>
          <button class="pill pill-del" data-act="del">Delete</button>
        </div>
      </div>`).join('') : `<div class="card muted" style="text-align:center">No units yet. Click “+ Add unit” to add your first aircon.</div>`;
  }
  $('#p-q').addEventListener('input', renderProducts); $('#p-filter').addEventListener('change', renderProducts);

  async function update(id, patch, msg) {
    const { error } = await db.from('products').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) { toast('Save failed — try again'); return false; }
    Object.assign(products.find(p => p.id === id), patch); renderProducts(); renderDash(); if (msg) toast(msg); return true;
  }
  $('#p-list').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-price]')) { e.preventDefault(); e.target.blur(); } });
  $('#p-list').addEventListener('change', e => {
    if (!e.target.matches('[data-price]')) return;
    const id = e.target.closest('.p-row').dataset.id, v = e.target.value.trim();
    update(id, { price: v === '' ? null : Number(v) }, v === '' ? 'Now shows “Message for price”' : 'Price saved');
  });
  $('#p-list').addEventListener('click', async e => {
    const row = e.target.closest('.p-row'); if (!row) return;
    const p = products.find(x => x.id === row.dataset.id);
    const act = e.target.closest('[data-act]')?.dataset.act, mv = e.target.closest('[data-move]')?.dataset.move;
    if (mv) {
      const i = products.indexOf(p), j = i + Number(mv); if (j < 0 || j >= products.length) return;
      [products[i], products[j]] = [products[j], products[i]];
      await Promise.all(products.map((x, k) => x.sort !== k ? db.from('products').update({ sort: k }).eq('id', x.id).then(() => x.sort = k) : null));
      renderProducts(); return;
    }
    if (act === 'star') {
      if (!p.featured && products.filter(x => x.featured).length >= 6) { toast('Max 6 units on the homepage'); return; }
      update(p.id, { featured: !p.featured }, p.featured ? 'Removed from homepage' : 'Added to homepage');
    }
    if (act === 'vis') update(p.id, { active: !p.active }, p.active ? 'Hidden from website' : 'Visible on website');
    if (act === 'edit') openModal(p);
    if (act === 'photo') { const f = await pickFile('image/jpeg,image/png,image/webp'); if (!f) return;
      try { toast('Uploading…'); const url = await uploadImage(f, 'products'); await update(p.id, { image_url: url }, 'Photo updated'); } catch (err) { toast(err.message); } }
    if (act === 'del') delProduct(p);
  });
  async function delProduct(p) {
    if (!confirm(`Delete “${p.name}”? This can't be undone. Tip: use “Hidden” if it's just out of stock.`)) return;
    const { error } = await db.from('products').delete().eq('id', p.id);
    if (error) { toast('Delete failed'); return; }
    products = products.filter(x => x.id !== p.id); renderProducts(); renderDash(); closeModal(); toast('Unit deleted');
  }

  /* ---------- modal ---------- */
  const form = $('#p-form');
  function openModal(p) {
    editing = p; newImage = undefined; form.reset();
    $('#p-title').textContent = p ? 'Edit unit' : 'Add unit'; $('#p-delete').hidden = !p;
    if (p) ['name','brand','type','hp','price','old_price','sort','description','features'].forEach(k => { if (form.elements[k]) form.elements[k].value = p[k] ?? ''; });
    form.elements.active.checked = p ? p.active : true; form.elements.featured.checked = p ? p.featured : false;
    if (!p) form.elements.sort.value = products.length;
    setPrev(p?.image_url); $('#p-modal').hidden = false; form.elements.name.focus();
  }
  function closeModal() { $('#p-modal').hidden = true; editing = null; }
  function setPrev(url) { $('#img-prev').innerHTML = url ? `<img src="${esc(url)}" alt="">` : 'No photo'; }
  $('#add-product').addEventListener('click', () => openModal(null));
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
  $('#p-modal').addEventListener('click', e => { if (e.target.id === 'p-modal') closeModal(); });
  $('#p-delete').addEventListener('click', () => editing && delProduct(editing));
  $('#img-clear').addEventListener('click', () => { newImage = null; setPrev(null); });
  $('#img-file').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; newImage = f; setPrev(URL.createObjectURL(f)); });

  async function shrink(file) {
    const img = await createImageBitmap(file); const max = 1400, s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  }
  form.addEventListener('submit', async e => {
    e.preventDefault(); const btn = $('#p-save'); btn.disabled = true;
    const v = k => form.elements[k].value.trim(), num = k => v(k) === '' ? null : Number(v(k));
    const row = { name: v('name'), brand: v('brand'), type: v('type'), hp: num('hp'), price: num('price'), old_price: num('old_price'),
      sort: num('sort') ?? 0, description: v('description') || null, features: v('features') || null,
      active: form.elements.active.checked, featured: form.elements.featured.checked, updated_at: new Date().toISOString() };
    try {
      if (row.featured && !(editing && editing.featured) && products.filter(x => x.featured).length >= 6) throw new Error('Max 6 units on the homepage');
      if (newImage) {
        const blob = await shrink(newImage), path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error } = await db.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
        if (error) throw new Error('Photo upload failed');
        row.image_url = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      } else if (newImage === null) row.image_url = null;
      const res = editing ? await db.from('products').update(row).eq('id', editing.id) : await db.from('products').insert(row);
      if (res.error) throw new Error('Save failed — check the fields');
      closeModal(); await loadProducts(); toast(editing ? 'Unit updated' : 'Unit added');
    } catch (err) { toast(err.message); }
    btn.disabled = false;
  });

  /* ---------- dashboard ---------- */
  function renderDash() {
    const n = products.length, vis = products.filter(p => p.active).length, star = products.filter(p => p.featured).length, priced = products.filter(p => p.price != null).length;
    $('#dash-stats').innerHTML = [[n, 'Total units'], [vis, 'Visible on website'], [star + ' / 6', 'Units on homepage'], [priced, 'Units with prices'], [(typeof brands !== 'undefined' ? brands.length : 0), 'Brands'], [(typeof gallery !== 'undefined' ? gallery.length : 0), 'Gallery photos']]
      .map(([b, s]) => `<div class="card"><b>${b}</b><span>${s}</span></div>`).join('');
  }

  /* ---------- settings ---------- */
  async function loadSettings() {
    const { data } = await db.from('settings').select('key,value');
    (data || []).forEach(r => { if ($('#settings-form').elements[r.key]) $('#settings-form').elements[r.key].value = r.value || ''; });
  }
  $('#settings-form').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target;
    const rows = ['phone','whatsapp','messenger','promo','gcash_name','bdo_name'].map(k => ({ key: k, value: f.elements[k].value.trim(), updated_at: new Date().toISOString() }));
    const { error } = await db.from('settings').upsert(rows);
    toast(error ? 'Save failed — try again' : 'Settings saved');
  });

  /* ---------- shared upload ---------- */
  async function uploadImage(file, prefix, keepPng) {
    let blob = file, ext = (file.name.split('.').pop() || 'jpg').toLowerCase(), type = file.type;
    if (!keepPng || !/png|svg|webp/.test(type)) { blob = await shrink(file); ext = 'jpg'; type = 'image/jpeg'; }
    const path = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await db.storage.from(BUCKET).upload(path, blob, { contentType: type });
    if (error) throw new Error('Upload failed — try again');
    return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }
  function pickFile(accept) {
    return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => res(i.files[0]); i.click(); });
  }

  /* ---------- brands ---------- */
  let brands = [], bEditing = null, bFile = null;
  async function loadBrands() {
    const { data } = await db.from('brands').select('*').order('sort').order('name');
    brands = data || []; renderBrands(); renderDash();
  }
  function renderBrands() {
    $('#b-list').innerHTML = brands.length ? brands.map((b, i) => `
      <div class="b-card" data-id="${b.id}">
        <div class="logo">${b.logo_url ? `<img src="${esc(b.logo_url)}" alt="">` : `<b>${esc(b.name)}</b>`}</div>
        <b>${esc(b.name)}</b>
        <div class="acts">
          <button class="mini" data-bmove="-1" ${i ? '' : 'disabled'} title="Move left">◀</button><button class="mini" data-bmove="1" ${i < brands.length - 1 ? '' : 'disabled'} title="Move right">▶</button>
          <button class="pill pill-edit" data-bact="logo">Replace logo</button>
          <button class="pill pill-edit" data-bact="edit">Edit</button>
          <button class="pill pill-del" data-bact="del">Delete</button>
        </div>
      </div>`).join('') : `<div class="card muted">No brands yet. Click “+ Add brand”.</div>`;
  }
  async function swapSort(list, table, i, j) {
    [list[i], list[j]] = [list[j], list[i]];
    await Promise.all(list.map((x, k) => x.sort !== k ? db.from(table).update({ sort: k }).eq('id', x.id).then(() => x.sort = k) : null));
  }
  $('#b-list').addEventListener('click', async e => {
    const card = e.target.closest('.b-card'); if (!card) return;
    const b = brands.find(x => x.id === card.dataset.id), i = brands.indexOf(b);
    const mv = e.target.closest('[data-bmove]')?.dataset.bmove, act = e.target.closest('[data-bact]')?.dataset.bact;
    if (mv) { const j = i + Number(mv); if (j < 0 || j >= brands.length) return; await swapSort(brands, 'brands', i, j); renderBrands(); toast('Order saved'); }
    if (act === 'edit') openBrand(b);
    if (act === 'logo') { const f = await pickFile('image/png,image/jpeg,image/webp,image/svg+xml'); if (!f) return;
      try { toast('Uploading…'); const url = await uploadImage(f, 'brands', true); await db.from('brands').update({ logo_url: url }).eq('id', b.id); b.logo_url = url; renderBrands(); toast('Logo replaced'); } catch (err) { toast(err.message); } }
    if (act === 'del') delBrand(b);
  });
  async function delBrand(b) {
    if (!confirm(`Remove “${b.name}” from your brands?`)) return;
    const { error } = await db.from('brands').delete().eq('id', b.id);
    if (error) { toast('Delete failed'); return; }
    brands = brands.filter(x => x.id !== b.id); renderBrands(); renderDash(); $('#b-modal').hidden = true; toast('Brand removed');
  }
  function openBrand(b) {
    bEditing = b; bFile = null; $('#b-form').reset(); $('#b-title').textContent = b ? 'Edit brand' : 'Add brand'; $('#b-delete').hidden = !b;
    $('#b-form').elements.name.value = b?.name || '';
    $('#b-prev').innerHTML = b?.logo_url ? `<img src="${esc(b.logo_url)}" alt="">` : 'No logo';
    $('#b-modal').hidden = false; $('#b-form').elements.name.focus();
  }
  $('#add-brand').addEventListener('click', () => openBrand(null));
  document.querySelectorAll('[data-bclose]').forEach(x => x.addEventListener('click', () => $('#b-modal').hidden = true));
  $('#b-modal').addEventListener('click', e => { if (e.target.id === 'b-modal') $('#b-modal').hidden = true; });
  $('#b-delete').addEventListener('click', () => bEditing && delBrand(bEditing));
  $('#b-file').addEventListener('change', e => { bFile = e.target.files[0] || null; if (bFile) $('#b-prev').innerHTML = `<img src="${URL.createObjectURL(bFile)}" alt="">`; });
  $('#b-form').addEventListener('submit', async e => {
    e.preventDefault(); const btn = $('#b-save'); btn.disabled = true;
    try {
      const row = { name: e.target.elements.name.value.trim() };
      if (bFile) row.logo_url = await uploadImage(bFile, 'brands', true);
      const res = bEditing ? await db.from('brands').update(row).eq('id', bEditing.id) : await db.from('brands').insert({ ...row, sort: brands.length });
      if (res.error) throw new Error('Save failed');
      $('#b-modal').hidden = true; await loadBrands(); toast(bEditing ? 'Brand updated' : 'Brand added');
    } catch (err) { toast(err.message); }
    btn.disabled = false;
  });

  /* ---------- gallery ---------- */
  let gallery = [];
  async function loadGallery() {
    const { data } = await db.from('gallery').select('*').order('sort').order('created_at');
    gallery = data || []; renderGallery(); renderDash();
  }
  function renderGallery() {
    $('#g-list').innerHTML = gallery.length ? gallery.map((g, i) => `
      <div class="g-card" data-id="${g.id}">
        <div class="img"><img src="${esc(g.image_url)}" alt=""><span class="num">${i < 2 ? 'Homepage · ' : ''}#${i + 1}</span></div>
        <div class="body">
          <input value="${esc(g.caption || '')}" placeholder="Caption, e.g. Carrier install — Rosario" data-cap>
          <div class="acts">
            <button class="mini" data-gmove="-1" ${i ? '' : 'disabled'} title="Move up">◀</button><button class="mini" data-gmove="1" ${i < gallery.length - 1 ? '' : 'disabled'} title="Move down">▶</button>
            <span class="sp"></span>
            <button class="pill pill-edit" data-gact="replace">Replace</button>
            <button class="pill pill-del" data-gact="del">Delete</button>
          </div>
        </div>
      </div>`).join('') : `<div class="card muted" style="grid-column:1/-1;text-align:center">No photos yet. Upload photos of your real installations above.</div>`;
  }
  async function addPhotos(files) {
    const list = [...files].filter(f => /image\//.test(f.type)); if (!list.length) return;
    let n = 0;
    for (const f of list) {
      $('#g-status').textContent = `Uploading ${++n} of ${list.length}…`;
      try { const url = await uploadImage(f, 'gallery'); await db.from('gallery').insert({ image_url: url, sort: gallery.length + n }); }
      catch (err) { toast(err.message); }
    }
    $('#g-status').textContent = ''; await loadGallery(); toast(`${list.length} photo${list.length > 1 ? 's' : ''} added`);
  }
  $('#g-file').addEventListener('change', e => { addPhotos(e.target.files); e.target.value = ''; });
  const drop = $('#g-drop');
  ['dragover', 'dragenter'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => addPhotos(e.dataTransfer.files));
  $('#g-list').addEventListener('change', async e => {
    if (!e.target.matches('[data-cap]')) return;
    const id = e.target.closest('.g-card').dataset.id;
    const { error } = await db.from('gallery').update({ caption: e.target.value.trim() || null }).eq('id', id);
    toast(error ? 'Save failed' : 'Caption saved');
  });
  $('#g-list').addEventListener('click', async e => {
    const card = e.target.closest('.g-card'); if (!card) return;
    const g = gallery.find(x => x.id === card.dataset.id), i = gallery.indexOf(g);
    const mv = e.target.closest('[data-gmove]')?.dataset.gmove, act = e.target.closest('[data-gact]')?.dataset.gact;
    if (mv) { const j = i + Number(mv); if (j < 0 || j >= gallery.length) return; await swapSort(gallery, 'gallery', i, j); renderGallery(); toast('Order saved'); }
    if (act === 'replace') { const f = await pickFile('image/jpeg,image/png,image/webp'); if (!f) return;
      try { toast('Uploading…'); const url = await uploadImage(f, 'gallery'); await db.from('gallery').update({ image_url: url }).eq('id', g.id); g.image_url = url; renderGallery(); toast('Photo replaced'); } catch (err) { toast(err.message); } }
    if (act === 'del') {
      if (!confirm('Delete this photo from your website?')) return;
      const { error } = await db.from('gallery').delete().eq('id', g.id);
      if (error) { toast('Delete failed'); return; }
      gallery = gallery.filter(x => x.id !== g.id); renderGallery(); renderDash(); toast('Photo deleted');
    }
  });

  db.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') { $('#app').hidden = true; $('#login').hidden = false; } });
  boot();
})();

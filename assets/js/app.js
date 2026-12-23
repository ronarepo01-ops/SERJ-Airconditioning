/* S.E.R.J website — loads catalog, featured units and contact settings from Supabase.
   If the database isn't connected, the site keeps its built-in content. */
(function () {
  const C = window.SERJ_CONFIG || {};
  if (!C.url || !C.key || !window.supabase) { document.documentElement.classList.add('no-db'); markCatalogOffline(); return; }
  const db = window.supabase.createClient(C.url, C.key);
  const DEFAULT_MSG = 'https://m.me/61565358394144';
  const BRAND_LOGO = { 'midea':'midea','tcl':'tcl','koppel':'koppel','kolin':'kolin','daikin':'daikin','carrier':'carrier','lg':'lg','samsung':'samsung','aux':'aux-brand','mitsubishi':'mitsubishi','mitsubishi heavy industries':'mitsubishi' };
  let MSG = DEFAULT_MSG;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const peso = n => '₱' + Number(n).toLocaleString('en-PH', { maximumFractionDigits: 0 });
  const hpTxt = h => h ? (Number(h) % 1 ? Number(h).toFixed(1) : Number(h).toFixed(1)) + ' HP' : '';
  const logoFor = b => { const k = BRAND_LOGO[String(b || '').toLowerCase()]; return k ? `assets/brands/${k}.png` : null; };
  const msgLink = p => MSG + (MSG.includes('?') ? '&' : '?') + 'text=' + encodeURIComponent(`Hi S.E.R.J! I'm interested in the ${p.name}. Is it available?`);

  function photo(p) {
    if (p.image_url) return `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy">`;
    const l = logoFor(p.brand);
    return `<div class="ph-logo">${l ? `<img src="${l}" alt="${esc(p.brand)}">` : `<b>${esc(p.brand)}</b>`}</div>`;
  }
  function priceHtml(p) {
    if (p.price == null || p.price === '') return '<div class="price-row ask">Message for price</div>';
    return `<div class="price-row">${p.old_price ? `<s>${peso(p.old_price)}</s> ` : ''}<b>${peso(p.price)}</b></div>`;
  }
  function card(p) {
    const feats = String(p.features || '').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 3);
    return `<article class="prod p-card" data-id="${p.id}">
      <div class="pphoto">${photo(p)}${p.old_price && p.price ? '<span class="sale">Sale</span>' : ''}</div>
      <div class="top"><span class="cat">${esc(p.type)}${p.hp ? ' · ' + hpTxt(p.hp) : ''}</span></div>
      <h3>${esc(p.name)}</h3>
      <p class="brand-line">${esc(p.brand)}</p>
      ${feats.length ? `<ul>${feats.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
      ${priceHtml(p)}
      <div class="prod-btns"><a href="book.html?unit=${p.id}" class="btn btn-primary">Book</a><a href="${msgLink(p)}" target="_blank" rel="noopener" class="btn btn-ghost">Ask</a></div>
    </article>`;
  }

  /* ---------- settings: phone, WhatsApp, Messenger, promo ---------- */
  async function applySettings() {
    const { data } = await db.from('settings').select('key,value');
    if (!data) return;
    const s = Object.fromEntries(data.map(r => [r.key, (r.value || '').trim()]));
    const digits = v => v.replace(/\D/g, '').replace(/^0/, '63');
    if (s.messenger) { MSG = s.messenger; document.querySelectorAll('a[href*="m.me/"]').forEach(a => a.href = s.messenger); }
    if (s.whatsapp) document.querySelectorAll('a[href*="wa.me/"]').forEach(a => a.href = 'https://wa.me/' + digits(s.whatsapp));
    if (s.phone) {
      document.querySelectorAll('a[href^="tel:+639555200094"]').forEach(a => {
        a.href = 'tel:+' + digits(s.phone);
        a.childNodes.forEach(n => { if (n.nodeType === 3 && n.textContent.includes('0955 520 0094')) n.textContent = n.textContent.replace('0955 520 0094', s.phone); });
        if (a.textContent.trim() === '0955 520 0094') a.textContent = s.phone;
      });
    }
    if (s.promo) document.querySelectorAll('[data-s="promo"]').forEach(el => el.textContent = s.promo);
  }

  /* ---------- homepage: featured products ---------- */
  async function featured() {
    const grid = document.getElementById('home-products'); if (!grid) return;
    const { data } = await db.from('products').select('*').eq('active', true).eq('featured', true).order('sort').limit(6);
    if (data && data.length) grid.innerHTML = data.map(card).join('');
  }

  /* ---------- catalog page ---------- */
  async function catalog() {
    const grid = document.getElementById('cat-grid'); if (!grid) return;
    const { data, error } = await db.from('products').select('*').eq('active', true).order('sort').order('name');
    if (error) { markCatalogOffline(); return; }
    const all = data || [];
    const q = document.getElementById('f-q'), brand = document.getElementById('f-brand'), hp = document.getElementById('f-hp'), sort = document.getElementById('f-sort');
    const types = document.getElementById('f-types'), count = document.getElementById('f-count');
    const uniq = a => [...new Set(a.filter(v => v !== null && v !== ''))];
    uniq(all.map(p => p.brand)).sort().forEach(b => brand.insertAdjacentHTML('beforeend', `<option>${esc(b)}</option>`));
    uniq(all.map(p => p.hp)).map(Number).sort((a, b) => a - b).forEach(h => hp.insertAdjacentHTML('beforeend', `<option value="${h}">${hpTxt(h)}</option>`));
    types.innerHTML = ['All', ...uniq(all.map(p => p.type))].map((t, i) => `<button type="button" class="${i ? '' : 'on'}" data-t="${esc(t)}">${esc(t)}</button>`).join('');
    const qp = new URLSearchParams(location.search);
    if (qp.get('brand')) brand.value = qp.get('brand');
    if (qp.get('type')) types.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === qp.get('type')));
    let type = (types.querySelector('.on') || {}).dataset?.t || 'All';
    types.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; types.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); type = b.dataset.t; render(); });
    [q, brand, hp, sort].forEach(el => el.addEventListener('input', render));
    function render() {
      const term = q.value.trim().toLowerCase();
      let list = all.filter(p =>
        (!term || `${p.name} ${p.brand} ${p.type} ${p.description || ''}`.toLowerCase().includes(term)) &&
        (!brand.value || p.brand === brand.value) &&
        (!hp.value || Number(p.hp) === Number(hp.value)) &&
        (type === 'All' || p.type === type));
      const pv = p => (p.price == null || p.price === '') ? Infinity : Number(p.price);
      if (sort.value === 'low') list.sort((a, b) => pv(a) - pv(b));
      if (sort.value === 'high') list.sort((a, b) => (pv(b) === Infinity ? -1 : pv(b)) - (pv(a) === Infinity ? -1 : pv(a)));
      if (sort.value === 'hp') list.sort((a, b) => (a.hp || 0) - (b.hp || 0));
      count.textContent = `${list.length} unit${list.length === 1 ? '' : 's'}`;
      grid.innerHTML = list.length ? list.map(card).join('') : `<div class="cat-empty"><b>No units match your search.</b><span>Try another brand or HP — or message us, we may have it in stock.</span><a href="${MSG}" target="_blank" rel="noopener" class="btn btn-primary">Ask on Messenger</a></div>`;
    }
    render();
  }

  /* ---------- brands grid ---------- */
  async function brandsGrid() {
    const grids = document.querySelectorAll('#brand-grid'); if (!grids.length) return;
    const { data } = await db.from('brands').select('*').order('sort').order('name');
    if (!data || !data.length) return;
    const arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    const html = data.map(b => `<a href="catalog.html?brand=${encodeURIComponent(b.name)}" class="brand-tile"><div class="bl">${b.logo_url ? `<img src="${esc(b.logo_url)}" alt="${esc(b.name)}">` : ''}</div><b>${esc(b.name)}</b><span class="go">View units ${arrow}</span></a>`).join('');
    grids.forEach(g => g.innerHTML = html);
  }

  /* ---------- gallery ---------- */
  async function galleryPhotos() {
    const home = document.getElementById('home-gallery'), page = document.getElementById('gal-grid');
    if (!home && !page) return;
    const { data } = await db.from('gallery').select('*').order('sort').order('created_at');
    if (!data || !data.length) return;
    if (home) home.innerHTML = data.slice(0, 2).map(g => `<a class="g-item" href="gallery.html"><img src="${esc(g.image_url)}" alt="${esc(g.caption || 'S.E.R.J installation')}" loading="lazy"><span class="cap">${esc(g.caption || 'S.E.R.J installation')}</span></a>`).join('');
    if (page) page.innerHTML = data.map(g => `<figure class="gal-item"><img src="${esc(g.image_url)}" alt="${esc(g.caption || 'S.E.R.J installation')}" loading="lazy">${g.caption ? `<figcaption>${esc(g.caption)}</figcaption>` : ''}</figure>`).join('');
  }

  function markCatalogOffline() {
    const g = document.getElementById('cat-grid');
    if (g) g.innerHTML = `<div class="cat-empty"><b>Our full catalog is being updated.</b><span>Message us for available units and the latest prices.</span><a href="${(window.SERJ_CONFIG||{}).messenger || 'https://m.me/61565358394144'}" target="_blank" rel="noopener" class="btn btn-primary">Ask on Messenger</a></div>`;
  }

  (async () => { try { await applySettings(); } catch (e) {} featured().catch(() => {}); brandsGrid().catch(() => {}); galleryPhotos().catch(() => {}); catalog().catch(markCatalogOffline); })();
})();

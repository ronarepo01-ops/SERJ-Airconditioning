# S.E.R.J Airconditioning Trading — Website

Static multi-page website (HTML/CSS/JS) with a Supabase-powered catalog and admin panel.

- `index.html` … `contact.html` — public pages
- `catalog.html` — aircon catalog with search & filters (reads from Supabase)
- `admin.html` — admin panel (login required)
- `assets/js/config.js` — Supabase URL + publishable key
- `supabase-setup.sql` — database setup (already applied)

Deploy: import this repo in Vercel or Netlify — no build step, output directory is the repo root.

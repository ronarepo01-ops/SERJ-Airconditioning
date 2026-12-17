-- S.E.R.J Airconditioning Trading — database setup
-- Run once in a fresh Supabase project (SQL Editor → paste → Run).

-- 1) Admins allowed to edit the website (add the client's login email here)
create table if not exists public.admins (
  email text primary key,
  created_at timestamptz default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where lower(a.email) = lower(coalesce(auth.jwt()->>'email','')));
$$;

-- 2) Products (aircon catalog)
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  brand text not null,
  type text not null default 'Split Type Inverter',
  hp numeric,
  price numeric,            -- empty = "Ask for price"
  old_price numeric,        -- optional: shows as crossed-out sale price
  description text,
  features text,            -- one feature per line
  image_url text,
  featured boolean not null default false,  -- show on homepage
  active boolean not null default true,     -- visible on website
  sort int not null default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 3) Site settings (contact info, promo line)
create table if not exists public.settings (
  key text primary key,
  value text,
  updated_at timestamptz default now()
);

-- Row-level security
alter table public.admins   enable row level security;
alter table public.products enable row level security;
alter table public.settings enable row level security;

drop policy if exists "public read active products" on public.products;
create policy "public read active products" on public.products for select using (active or public.is_admin());
drop policy if exists "admins manage products" on public.products;
create policy "admins manage products" on public.products for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public read settings" on public.settings;
create policy "public read settings" on public.settings for select using (true);
drop policy if exists "admins manage settings" on public.settings;
create policy "admins manage settings" on public.settings for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins read admins" on public.admins;
create policy "admins read admins" on public.admins for select using (public.is_admin());

-- 4) Photo storage (public read, admins upload)
insert into storage.buckets (id, name, public) values ('product-images','product-images', true)
on conflict (id) do nothing;

drop policy if exists "public read product images" on storage.objects;
create policy "public read product images" on storage.objects for select using (bucket_id = 'product-images');
drop policy if exists "admins upload product images" on storage.objects;
create policy "admins upload product images" on storage.objects for insert with check (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "admins update product images" on storage.objects;
create policy "admins update product images" on storage.objects for update using (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "admins delete product images" on storage.objects;
create policy "admins delete product images" on storage.objects for delete using (bucket_id = 'product-images' and public.is_admin());

-- 5) Starting content (client edits these in the admin panel)
insert into public.settings (key, value) values
  ('phone', '0955 520 0094'),
  ('whatsapp', '0955 597 4096'),
  ('messenger', 'https://m.me/61565358394144'),
  ('promo', 'Free 1st 10 ft installation on every brand-new unit.')
on conflict (key) do nothing;

insert into public.products (name, brand, type, hp, description, features, featured, sort)
select * from (values
  ('Midea 1.0 HP Window Type', 'Midea', 'Window Type', 1.0, 'Affordable window-type unit for small bedrooms.', E'Good for up to 12 sqm\nEasy installation\nFree 1st 10 ft installation', true, 1),
  ('Carrier 1.5 HP Split Type Inverter', 'Carrier', 'Split Type Inverter', 1.5, 'Quiet, energy-saving inverter for master bedrooms.', E'Good for 12–18 sqm\nInverter — lower electric bill\nFree 1st 10 ft installation', true, 2),
  ('Daikin 2.0 HP Split Type Inverter', 'Daikin', 'Split Type Inverter', 2.0, 'Strong, efficient cooling for living rooms.', E'Good for 18–27 sqm\nInverter — lower electric bill\nFree 1st 10 ft installation', true, 3)
) v(name, brand, type, hp, description, features, featured, sort)
where not exists (select 1 from public.products);

-- 6) Brands (logo grid) and Gallery (real job photos)
create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  logo_url text,
  sort int not null default 0,
  created_at timestamptz default now()
);
create table if not exists public.gallery (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  caption text,
  sort int not null default 0,
  created_at timestamptz default now()
);
alter table public.brands  enable row level security;
alter table public.gallery enable row level security;
drop policy if exists "public read brands" on public.brands;
create policy "public read brands" on public.brands for select using (true);
drop policy if exists "admins manage brands" on public.brands;
create policy "admins manage brands" on public.brands for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "public read gallery" on public.gallery;
create policy "public read gallery" on public.gallery for select using (true);
drop policy if exists "admins manage gallery" on public.gallery;
create policy "admins manage gallery" on public.gallery for all using (public.is_admin()) with check (public.is_admin());

insert into public.brands (name, logo_url, sort)
select * from (values
  ('Midea','assets/brands/midea.png',1),('TCL','assets/brands/tcl.png',2),('Koppel','assets/brands/koppel.png',3),
  ('Kolin','assets/brands/kolin.png',4),('Daikin','assets/brands/daikin.png',5),('Carrier','assets/brands/carrier.png',6),
  ('LG','assets/brands/lg.png',7),('Samsung','assets/brands/samsung.png',8),('AUX','assets/brands/aux-brand.png',9),
  ('Mitsubishi Heavy Industries','assets/brands/mitsubishi.png',10)
) v(name, logo_url, sort)
where not exists (select 1 from public.brands);

-- 7) Make the existing admin login(s) website admins
insert into public.admins (email) select lower(email) from auth.users where email is not null on conflict (email) do nothing;
select email as admin_email from public.admins;

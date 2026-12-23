-- S.E.R.J: bookings, transactions & installation schedule
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  ref text unique not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  source text not null default 'website',          -- website | admin
  customer_name text not null,
  phone text not null,
  email text,
  address text,
  service text not null default 'Brand-new unit + installation',
  product_id uuid references public.products(id) on delete set null,
  unit_name text,
  qty int not null default 1,
  amount numeric,                                   -- total price
  amount_paid numeric not null default 0,
  payment_method text,                              -- GCash | BDO | Cash | Other
  payment_status text not null default 'unpaid',    -- unpaid | partial | paid
  proof_path text,
  status text not null default 'new',               -- new | confirmed | scheduled | installed | cancelled
  preferred_date date,
  preferred_time text,
  install_date date,
  install_time text,
  technician text,
  notes text,                                       -- from customer
  admin_notes text
);
create index if not exists bookings_created_idx on public.bookings (created_at desc);
create index if not exists bookings_install_idx on public.bookings (install_date);
alter table public.bookings enable row level security;
drop policy if exists "public can book" on public.bookings;
create policy "public can book" on public.bookings for insert to anon, authenticated
  with check (source = 'website' and status = 'new' and payment_status = 'unpaid' and amount_paid = 0
              and install_date is null and technician is null and admin_notes is null
              and length(customer_name) between 2 and 120 and length(phone) between 7 and 30);
drop policy if exists "admins manage bookings" on public.bookings;
create policy "admins manage bookings" on public.bookings for all using (public.is_admin()) with check (public.is_admin());

-- private bucket for payment screenshots (customers upload, only admins can view)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs','payment-proofs', false, 6291456, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists "anyone uploads proof" on storage.objects;
create policy "anyone uploads proof" on storage.objects for insert to anon, authenticated with check (bucket_id = 'payment-proofs');
drop policy if exists "admins read proof" on storage.objects;
create policy "admins read proof" on storage.objects for select using (bucket_id = 'payment-proofs' and public.is_admin());
drop policy if exists "admins delete proof" on storage.objects;
create policy "admins delete proof" on storage.objects for delete using (bucket_id = 'payment-proofs' and public.is_admin());

-- payment QR settings (admin can replace these)
insert into public.settings (key, value) values
 ('qr_gcash','assets/img/qr-gcash.jpg'), ('qr_bdo','assets/img/qr-bdo.jpg'),
 ('gcash_name','EL***O M. · 0955 520 ••••'), ('bdo_name','Serj · account ending 0029')
on conflict (key) do nothing;

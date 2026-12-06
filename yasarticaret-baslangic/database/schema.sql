-- YaşarTicaret PostgreSQL / Supabase şeması
create extension if not exists pgcrypto;

do $$ begin
  create type public.user_role as enum ('customer','seller','admin');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.application_status as enum ('pending','approved','rejected');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.order_status as enum ('pending','confirmed','preparing','shipped','delivered','cancelled','returned');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  role public.user_role not null default 'customer',
  created_at timestamptz not null default now()
);
create table if not exists public.seller_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  legal_name text not null,
  store_name text not null,
  tax_number text,
  phone text not null,
  description text,
  status public.application_status not null default 'pending',
  admin_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id),
  name text not null,
  slug text not null unique,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  category_id uuid references public.categories(id),
  name text not null,
  slug text not null,
  description text,
  price numeric(12,2) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  image_url text,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  unique(store_id, slug)
);
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id),
  status public.order_status not null default 'pending',
  total numeric(12,2) not null default 0 check (total >= 0),
  shipping_mode text not null default 'seller' check (shipping_mode in ('seller','platform')),
  shipping_address jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  store_id uuid not null references public.stores(id),
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  commission_percent numeric(5,2) not null default 10,
  seller_amount numeric(12,2) not null default 0
);
create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.platform_settings(key,value)
values ('default_commission_percent','10'::jsonb)
on conflict (key) do nothing;
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  provider text,
  provider_reference text,
  status text not null default 'pending',
  amount numeric(12,2) not null,
  created_at timestamptz not null default now()
);
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  customer_id uuid not null references public.profiles(id),
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique(product_id, customer_id)
);
create table if not exists public.favorites (
  customer_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(customer_id, product_id)
);

-- Auth hesabı açılınca profil otomatik oluşur.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''));
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- RLS: kullanıcı kendi profilini; satıcı kendi mağaza/ürünlerini; müşteri kendi siparişlerini görür.
alter table public.profiles enable row level security;
alter table public.seller_applications enable row level security;
alter table public.stores enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.favorites enable row level security;
alter table public.reviews enable row level security;
alter table public.categories enable row level security;
alter table public.platform_settings enable row level security;
alter table public.payments enable row level security;

drop policy if exists "profile read self" on public.profiles;
create policy "profile read self" on public.profiles for select using (auth.uid() = id);
drop policy if exists "profile update self" on public.profiles;
create policy "profile update self" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists "application own read" on public.seller_applications;
create policy "application own read" on public.seller_applications for select using (auth.uid() = user_id);
drop policy if exists "application own insert" on public.seller_applications;
create policy "application own insert" on public.seller_applications for insert with check (auth.uid() = user_id);
drop policy if exists "stores public read" on public.stores;
create policy "stores public read" on public.stores for select using (is_active = true);
drop policy if exists "products public read" on public.products;
create policy "products public read" on public.products for select using (is_active = true);
drop policy if exists "categories public read" on public.categories;
create policy "categories public read" on public.categories for select using (true);
drop policy if exists "seller own products" on public.products;
create policy "seller own products" on public.products for all using (
  exists(select 1 from public.stores s where s.id = store_id and s.owner_id = auth.uid())
) with check (
  exists(select 1 from public.stores s where s.id = store_id and s.owner_id = auth.uid())
);
drop policy if exists "customer own orders" on public.orders;
create policy "customer own orders" on public.orders for select using (customer_id = auth.uid());
drop policy if exists "customer own order items" on public.order_items;
create policy "customer own order items" on public.order_items for select using (
  exists(select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid())
);
drop policy if exists "seller own order items" on public.order_items;
create policy "seller own order items" on public.order_items for select using (
  exists(select 1 from public.stores s where s.id = store_id and s.owner_id = auth.uid())
);
drop policy if exists "favorite own" on public.favorites;
create policy "favorite own" on public.favorites for all using (customer_id = auth.uid()) with check (customer_id = auth.uid());
drop policy if exists "reviews public read" on public.reviews;
create policy "reviews public read" on public.reviews for select using (true);
drop policy if exists "reviews own write" on public.reviews;
create policy "reviews own write" on public.reviews for insert with check (customer_id = auth.uid());

-- Yönetici işlemleri service-role kullanan backend üzerinden yapılır.

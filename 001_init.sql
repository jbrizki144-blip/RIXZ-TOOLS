-- ============== RIXZ SHOP DATABASE ==============
create extension if not exists pgcrypto;

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  username text unique,
  saldo numeric(14,2) default 0,
  banned boolean default false,
  created_at timestamptz default now()
);

create table if not exists admin_roles (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete cascade,
  role text check (role in ('owner','admin','moderator','reseller')) not null,
  created_at timestamptz default now(),
  unique(profile_id, role)
);

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null
);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  price numeric(14,2) not null,
  stock int default 0,
  status text default 'active' check (status in ('active','inactive')),
  description text,
  image_url text,
  zip_url text,
  auto_delivery boolean default true,
  manual_delivery boolean default false,
  created_at timestamptz default now()
);

create table if not exists product_files (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references products(id) on delete cascade,
  file_url text not null,
  created_at timestamptz default now()
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete set null,
  product_id uuid references products(id) on delete set null,
  qty int default 1,
  total numeric(14,2) not null,
  status text default 'pending' check (status in ('pending','paid','failed','expired','delivered')),
  meta jsonb default '{}',
  created_at timestamptz default now()
);
create table if not exists order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  product_id uuid references products(id),
  qty int, price numeric(14,2)
);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete set null,
  order_id uuid references orders(id) on delete set null,
  invoice_id text unique,
  amount numeric(14,2) not null,
  status text default 'pending' check (status in ('pending','paid','expired','failed')),
  raw jsonb default '{}',
  created_at timestamptz default now(),
  paid_at timestamptz
);

create table if not exists deposits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade,
  amount numeric(14,2) not null,
  status text default 'pending',
  invoice_id text,
  created_at timestamptz default now()
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade,
  type text check (type in ('deposit','purchase','refund','topup','withdraw')),
  amount numeric(14,2),
  ref text,
  note text,
  created_at timestamptz default now()
);

create table if not exists payment_settings (
  id uuid primary key default gen_random_uuid(),
  dipay_api_key text,
  dipay_callback_url text,
  dipay_sandbox boolean default false,
  updated_at timestamptz default now()
);

create table if not exists webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_id text unique not null,
  provider text default 'dipay',
  raw jsonb,
  processed boolean default false,
  created_at timestamptz default now()
);

create table if not exists pterodactyl_panels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  panel_url text not null,
  ptla_key_enc text,
  ptlc_key_enc text,
  location_id int, nest_id int, egg_id int, node_id int, allocation_id int,
  default_ram int, default_cpu int, default_disk int,
  status text default 'active',
  created_at timestamptz default now()
);
create table if not exists pterodactyl_nodes (
  id uuid primary key default gen_random_uuid(),
  panel_id uuid references pterodactyl_panels(id) on delete cascade,
  node_id int, name text, fqdn text
);
create table if not exists pterodactyl_servers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  panel_id uuid references pterodactyl_panels(id),
  server_id int, identifier text,
  username text, password_enc text,
  status text default 'active',
  meta jsonb default '{}',
  created_at timestamptz default now()
);

create table if not exists vps_providers (
  id uuid primary key default gen_random_uuid(),
  provider text unique,
  api_token_enc text,
  region text, image text, size text,
  price numeric(14,2) default 0,
  status text default 'active',
  updated_at timestamptz default now()
);
create table if not exists vps_plans (
  id uuid primary key default gen_random_uuid(),
  name text, provider text, ram int, cpu int, storage int, bandwidth int,
  region text, os text, modal numeric(14,2), price numeric(14,2),
  duration_days int, stock int default 0, status text default 'active',
  created_at timestamptz default now()
);
create table if not exists vps_instances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  plan_id uuid references vps_plans(id),
  provider text, droplet_id text, ip_address text,
  region text, os text, ram int, cpu int, disk int,
  status text default 'active' check (status in ('active','off','suspended','deleted')),
  username text, password_enc text,
  expired_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  title text, message text, read boolean default false,
  created_at timestamptz default now()
);

create table if not exists site_settings (
  id uuid primary key default gen_random_uuid(),
  site_name text default 'Rixz Shop',
  logo_url text, favicon_url text, banner_url text,
  theme_color text default '#00d4ff',
  whatsapp text, telegram text, social text, support_contact text,
  maintenance boolean default false,
  store_info text, announcement text, seo text,
  updated_at timestamptz default now()
);

create table if not exists activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete set null,
  action text, detail jsonb default '{}',
  created_at timestamptz default now()
);

-- RLS
alter table profiles enable row level security;
alter table admin_roles enable row level security;
alter table products enable row level security;
alter table categories enable row level security;
alter table product_files enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table payments enable row level security;
alter table deposits enable row level security;
alter table transactions enable row level security;
alter table pterodactyl_panels enable row level security;
alter table pterodactyl_nodes enable row level security;
alter table pterodactyl_servers enable row level security;
alter table vps_providers enable row level security;
alter table vps_plans enable row level security;
alter table vps_instances enable row level security;
alter table notifications enable row level security;
alter table site_settings enable row level security;
alter table activity_logs enable row level security;

create or replace function has_role(r text[])
returns boolean language sql stable as $$
  select exists (
    select 1 from admin_roles ar
    where ar.profile_id = auth.uid() and ar.role = any(r)
  );
$$;

create policy "profiles_self_read" on profiles for select using (id = auth.uid() or has_role(array['owner','admin']));
create policy "profiles_self_update" on profiles for update using (id = auth.uid());
create policy "profiles_self_insert" on profiles for insert with check (id = auth.uid());
create policy "profiles_admin_all" on profiles for all using (has_role(array['owner','admin']));

create policy "roles_owner_read" on admin_roles for select using (has_role(array['owner']) or profile_id = auth.uid());
create policy "roles_owner_all" on admin_roles for all using (has_role(array['owner']));

create policy "products_public_read" on products for select using (status='active' or has_role(array['owner','admin']));
create policy "products_admin_all" on products for all using (has_role(array['owner','admin']));

create policy "orders_user_read" on orders for select using (user_id = auth.uid() or has_role(array['owner','admin']));
create policy "orders_user_insert" on orders for insert with check (user_id = auth.uid() or has_role(array['owner','admin']));
create policy "orders_admin_all" on orders for all using (has_role(array['owner','admin']));

create policy "pay_user_read" on payments for select using (user_id=auth.uid() or has_role(array['owner','admin']));
create policy "pay_admin_all" on payments for all using (has_role(array['owner','admin']));

create policy "tx_user_read" on transactions for select using (user_id=auth.uid() or has_role(array['owner','admin']));
create policy "tx_admin_all" on transactions for all using (has_role(array['owner','admin']));
create policy "dep_user_read" on deposits for select using (user_id=auth.uid() or has_role(array['owner','admin']));
create policy "dep_admin_all" on deposits for all using (has_role(array['owner','admin']));
create policy "notif_user_read" on notifications for select using (user_id=auth.uid() or has_role(array['owner','admin']));
create policy "notif_admin_all" on notifications for all using (has_role(array['owner','admin']));

create policy "ptero_panels_admin_read" on pterodactyl_panels for select using (has_role(array['owner','admin']));
create policy "ptero_servers_user_read" on pterodactyl_servers for select using (user_id=auth.uid() or has_role(array['owner','admin']));
create policy "ptero_servers_admin_all" on pterodactyl_servers for all using (has_role(array['owner','admin']));

create policy "vps_providers_admin" on vps_providers for all using (has_role(array['owner','admin']));
create policy "vps_plans_public_read" on vps_plans for select using (status='active' or has_role(array['owner','admin']));
create policy "vps_plans_admin" on vps_plans for all using (has_role(array['owner','admin']));
create policy "vps_inst_user_read" on vps_instances for select using (user_id=auth.uid() or has_role(array['owner','admin']));
create policy "vps_inst_admin_all" on vps_instances for all using (has_role(array['owner','admin']));

create policy "settings_public_read" on site_settings for select using (true);
create policy "settings_admin_write" on site_settings for all using (has_role(array['owner','admin']));

create policy "logs_admin_read" on activity_logs for select using (has_role(array['owner','admin']));
create policy "logs_insert_any" on activity_logs for insert with check (auth.uid() is not null);

create policy "payset_admin" on payment_settings for all using (has_role(array['owner','admin']));

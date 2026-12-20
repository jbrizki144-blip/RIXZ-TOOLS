-- Jalankan seluruh SQL ini di Supabase Dashboard > SQL Editor.
-- RLS aktif: user hanya melihat data miliknya. Saldo hanya berubah melalui RPC.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);
create table if not exists public.wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.deposit_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  amount bigint not null check (amount >= 2000),
  note text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create table if not exists public.hosting_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  customer_name text not null,
  whatsapp text not null,
  panel_name text not null check (char_length(panel_name) >= 5),
  plan text not null check (plan in ('weekly','monthly')),
  price bigint not null,
  duration_days int not null,
  status text not null default 'pending' check (status in ('pending','processing','active','rejected','expired')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  insert into public.profiles(id,email) values(new.id,new.email)
  on conflict (id) do update set email=excluded.email;
  insert into public.wallets(user_id,balance) values(new.id,0)
  on conflict (user_id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.deposit_requests enable row level security;
alter table public.hosting_orders enable row level security;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated using (id=auth.uid());
drop policy if exists "read own wallet" on public.wallets;
create policy "read own wallet" on public.wallets for select to authenticated using (user_id=auth.uid());
drop policy if exists "read own deposit requests" on public.deposit_requests;
create policy "read own deposit requests" on public.deposit_requests for select to authenticated using (user_id=auth.uid());
drop policy if exists "create own deposit requests" on public.deposit_requests;
create policy "create own deposit requests" on public.deposit_requests for insert to authenticated with check (user_id=auth.uid());
drop policy if exists "read own hosting orders" on public.hosting_orders;
create policy "read own hosting orders" on public.hosting_orders for select to authenticated using (user_id=auth.uid());

-- Tidak ada policy UPDATE/DELETE/INSERT langsung untuk wallet dan hosting_orders.
-- RPC ini mengecek saldo dan memotong saldo secara atomik.
create or replace function public.place_hosting_order(
  p_customer_name text,
  p_whatsapp text,
  p_panel_name text,
  p_plan text
) returns uuid
language plpgsql
security definer
set search_path=public
as $$
declare
  v_user uuid := auth.uid();
  v_price bigint;
  v_days int;
  v_balance bigint;
  v_order_id uuid;
begin
  if v_user is null then raise exception 'Silakan masuk terlebih dahulu.'; end if;
  if length(trim(coalesce(p_customer_name,''))) < 2 then raise exception 'Nama wajib diisi.'; end if;
  if length(trim(coalesce(p_whatsapp,''))) < 8 then raise exception 'Nomor WhatsApp tidak valid.'; end if;
  if length(trim(coalesce(p_panel_name,''))) < 5 then raise exception 'Nama panel minimal 5 karakter.'; end if;
  if p_plan='weekly' then v_price:=2000; v_days:=7;
  elsif p_plan='monthly' then v_price:=5000; v_days:=30;
  else raise exception 'Paket tidak valid.'; end if;

  select balance into v_balance from public.wallets where user_id=v_user for update;
  if v_balance is null then raise exception 'Wallet belum tersedia. Hubungi admin.'; end if;
  if v_balance < v_price then raise exception 'Saldo tidak cukup. Silakan isi saldo terlebih dahulu.'; end if;

  update public.wallets set balance=balance-v_price,updated_at=now() where user_id=v_user;
  insert into public.hosting_orders(user_id,customer_name,whatsapp,panel_name,plan,price,duration_days)
  values(v_user,trim(p_customer_name),trim(p_whatsapp),trim(p_panel_name),p_plan,v_price,v_days)
  returning id into v_order_id;
  return v_order_id;
end;
$$;
revoke all on function public.place_hosting_order(text,text,text,text) from public;
grant execute on function public.place_hosting_order(text,text,text,text) to authenticated;

grant select on public.profiles,public.wallets,public.deposit_requests,public.hosting_orders to authenticated;
grant insert on public.deposit_requests to authenticated;

-- ADMIN:
-- Verifikasi deposit dan tambah saldo hanya dari Dashboard/SQL Editor tepercaya.
-- Contoh setelah memeriksa pembayaran:
-- update public.wallets w set balance=w.balance+d.amount, updated_at=now()
-- from public.deposit_requests d
-- where d.id='ID_DEPOSIT' and d.status='pending' and w.user_id=d.user_id;
-- update public.deposit_requests set status='approved' where id='ID_DEPOSIT';
-- Jangan pernah membuka akses UPDATE wallet ke semua user.
-- Untuk provisioning server Pterodactyl otomatis, buat Edge Function/backend terpisah
-- dan simpan Application API Key panel di server secret, bukan di GitHub Pages.

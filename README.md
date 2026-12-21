# RIXZ SHOP — Digital Product Marketplace

Premium 3D Glassmorphism Admin Dashboard.

## Instalasi

### 1. Supabase
1. Buat project di https://supabase.com
2. Copy URL & ANON_KEY → `supabase-client.js`
3. Run SQL: `001_init.sql`
4. Set Edge Function Secrets:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `CRYPTO_KEY` (32-byte base64: `openssl rand -base64 32`)
5. Deploy:

```bash
supabase login
supabase link --project-ref <ref>
for fn in admin-manager product-manager pterodactyl-manager vps-manager dipay-create dipay-status dipay-webhook order-manager download-manager; do
  supabase functions deploy $fn --no-verify-jwt
done
```

### 2. GitHub Pages

Upload ke repo → Settings → Pages → Branch main / root.

### 3. Default Owner

Register dulu, lalu di SQL Editor:

```sql
insert into admin_roles (profile_id, role)
select id, 'owner' from profiles where email = 'owner@email.com';
```

### 4. Dipay Webhook

URL: https://<project>.supabase.co/functions/v1/dipay-webhook

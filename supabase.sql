-- Jalankan sekali di Supabase > SQL Editor SEBELUM memasang halaman Pengaturan.
alter table public.profiles
  add column if not exists nickname text,
  add column if not exists bank_name text,
  add column if not exists account_name text,
  add column if not exists account_number text,
  add column if not exists updated_at timestamptz;

-- Cek keamanan: rowsecurity harus true untuk kedua tabel,
-- dan policy hanya boleh mengizinkan pengguna membaca datanya sendiri.
select tablename, rowsecurity from pg_tables
  where schemaname = 'public' and tablename in ('profiles', 'donations');
select tablename, policyname, cmd, qual from pg_policies
  where schemaname = 'public' and tablename in ('profiles', 'donations');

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

-- Audit read-only tambahan: periksa semua role, USING dan WITH CHECK.
-- Jangan menjalankan perubahan policy sebelum hasil audit diperiksa.
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies where schemaname = 'public' and tablename in ('profiles','donations')
order by tablename, policyname;
select table_name, grantee, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and table_name in ('profiles','donations')
and grantee in ('anon','authenticated','PUBLIC') order by table_name, grantee, privilege_type;

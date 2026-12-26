import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = file => readFileSync(new URL('../'+file, import.meta.url), 'utf8');
const page = read('app/hapus-akun/page.tsx');

test('public deletion page names the app and provides the approved request contact', () => {
  assert.match(page, /Hapus akun BMA Mobile/);
  assert.match(page, /arissuharyanto0@gmail\.com/);
  assert.match(page, /mailto:/);
  assert.match(page, /tanpa harus masuk ke aplikasi/);
  assert.match(page, /30 hari kalender setelah verifikasi/);
  assert.match(page, /kode OTP/);
  assert.match(page, /Catatan transaksi yang wajib disimpan berdasarkan hukum dipertahankan hanya selama diwajibkan oleh hukum/);
  assert.doesNotMatch(page, /fetch\s*\(|supabase|use server|createClient|deleteUser/);
});

test('account, privacy, help, footer and sitemap link to deletion information', () => {
  for (const file of ['app/pengaturan/page.tsx','app/kebijakan-privasi/page.tsx',
    'app/bantuan/page.tsx','components/MemberWelcome.tsx','components/Footer.tsx','app/sitemap.ts']) {
    assert.match(read(file), /\/hapus-akun/, file);
  }
  for (const file of ['app/kebijakan-privasi/page.tsx','app/bantuan/page.tsx']) {
    const source = read(file);
    assert.match(source, /arissuharyanto0@gmail\.com/, file);
    assert.doesNotMatch(source, /support@bma\.or\.id/, file);
  }
  const privacy = read('app/kebijakan-privasi/page.tsx');
  assert.match(privacy, /BMA Mobile/);
  assert.match(privacy, /Firebase Cloud Messaging/);
  assert.match(privacy, /30 hari kalender setelah verifikasi/);
});

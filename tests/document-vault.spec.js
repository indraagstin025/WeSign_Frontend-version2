import { test, expect } from '@playwright/test';
import path from 'path';
import { execSync } from 'child_process';

test.describe('CRUD Dashboard Brankas Dokumen', () => {
  
  test('Alur Lengkap: Upload, Read, Update Judul, dan Delete', async ({ page }) => {
    // Set timeout lebih lama karena alur CRUD lengkap memakan waktu
    test.setTimeout(60000);

    // 0. GENERATE UNIQUE FILE (Pass Integrity Check)
    execSync('node tests/assets/generate-pdf.js');

    const e2eEmail = process.env.E2E_USER_EMAIL;
    const e2ePassword = process.env.E2E_USER_PASSWORD;
    test.skip(!e2eEmail || !e2ePassword, 'Set E2E_USER_EMAIL dan E2E_USER_PASSWORD untuk menjalankan test ini.');

    // 1. LOGIN
    await page.goto('/login');
    await page.fill('input[type="email"]', e2eEmail);
    await page.fill('input[type="password"]', e2ePassword);
    await page.click('button[type="submit"]');

    // Pastikan berhasil masuk ke Dashboard
    await expect(page).toHaveURL(/.*dashboard/);
    
    // 2. NAVIGASI KE BRANKAS DOKUMEN
    await page.click('nav >> text=Documents');
    await expect(page).toHaveURL(/.*documents/);

    // 3. CREATE (Upload Dokumen)
    const testTitle = `Dokumen Uji ${Date.now()}`;
    await page.click('button:has-text("Unggah Baru")');
    
    // Upload File secara langsung ke input tersembunyi (lebih stabil)
    await page.setInputFiles('input[type="file"]', path.resolve('tests/assets/test-sample.pdf'));

    // Isi Judul & Submit
    await page.fill('input[placeholder="Contoh: Surat Perjanjian Kerjasama"]', testTitle);
    await page.click('button:has-text("Mulai Unggah")');

    // Verifikasi Berhasil (Tunggu Row muncul — DocumentTable memakai CSS Grid div)
    const successRow = page.locator('[data-document-menu]').locator('xpath=ancestor::div[contains(@class,"grid")][1]').filter({ hasText: testTitle });
    await expect(successRow.first()).toBeVisible({ timeout: 25000 });

    // 4. UPDATE (Ubah Judul)
    const updatedTitle = `${testTitle} - UPDATE`;
    
    // Klik Menu Dropdown (Tiga Titik) pada row dokumen tersebut
    await successRow.first().locator('[data-document-menu]').click();
    await page.waitForTimeout(500);
    
    // Klik "Ubah Judul" menggunakan Role (lebih stabil)
    await page.getByRole('button', { name: /ubah judul/i }).click();
    
    // Masukkan judul baru
    await page.fill('input[placeholder="Masukkan judul baru..."]', updatedTitle);
    await page.click('button:has-text("Simpan Perubahan")');

    // Verifikasi Berhasil terupdate
    const updatedRow = page.locator('[data-document-menu]').locator('xpath=ancestor::div[contains(@class,"grid")][1]').filter({ hasText: updatedTitle });
    await expect(updatedRow.first()).toBeVisible({ timeout: 15000 });

    // 5. DELETE (Hapus Dokumen)
    await updatedRow.first().locator('[data-document-menu]').click();
    await page.waitForTimeout(500);
    
    // Klik "Hapus" menggunakan Role
    await page.getByRole('button', { name: /hapus/i }).click();

    // Konfirmasi di Modal
    const confirmButton = page.locator('button:has-text("Ya, Hapus")');
    await expect(confirmButton).toBeVisible();
    await confirmButton.click();

    // Verifikasi Dokumen Hilang dari Tabel
    await expect(page.getByText(updatedTitle)).not.toBeVisible({ timeout: 15000 });
  });

});

# Peta Testing

Peta Testing membantu QA memetakan fitur per halaman, mencatat hasil pengujian, dan melihat fitur mana yang perlu diuji ulang saat sesuatu gagal. Setiap proyek memiliki peta, run, dan riwayatnya sendiri. Beberapa tab yang memakai login pemilik dapat bekerja pada proyek yang sama; lihat [Kolaborasi](docs/KOLABORASI.md).

[Buka Peta Testing](https://feature.ahmadzaenimubarok.my.id/) · Akses aplikasi memerlukan login pemilik.

## Cara pakai

- **Feature map:** buat halaman dan kartu fitur. Klik kartu untuk melihat detail, dependency masuk/keluar, dan riwayat hasil tes.
- **Cari fitur:** klik kolom di tengah toolbar, lalu ketik nama atau ID seperti `F-024`. Saran menampilkan nama, ID, dan halaman. Memilih saran memusatkan kartu di desktop atau langsung membuka detail di HP.
- **Cari fitur dengan AI:** setelah mengatur dan mengetes provider, aktifkan **AI** di samping kolom pencarian untuk menanyakan peta. Inspector menunjukkan hasil dan catatan relasi yang menjadi bukti. Lihat [panduan AI dan rilis](docs/CARI-FITUR-AI.md).
- **Cari Jalur:** pilih titik awal dan titik akhir dari proyek aktif. Peta menampilkan semua sambungan searah yang menghubungkan keduanya, termasuk cabang dan fitur perantara, tanpa membuat data flow baru. Lihat [Cara baca jalur](docs/CARI-JALUR.md).
- **Hubungkan fitur:** pilih kartu sumber, tekan **+**, lalu pilih kartu target. Isi detail dependency dan simpan. Arah panah adalah **sumber perubahan → fitur yang dipengaruhi**.
- **Hapus fitur:** buka detail, tekan ikon tempat sampah, lalu konfirmasi. Kartu hilang dari peta aktif dan relasinya dinonaktifkan; riwayat tes tetap tersimpan.
- **Impact dan Regression:** catat hasil pada run aktif. Status **Gagal** membantu menemukan kandidat yang terdampak dan mengisi antrean uji ulang; bukan bukti bahwa fitur lain otomatis gagal.
- **Usulan agent:** agent dapat membaca peta dan mengajukan penambahan lewat MCP. Perubahan baru masuk setelah pemilik menyetujui draft.

## Pengembangan

Branch `main` adalah sumber utama pengembangan Peta Testing. Proyek ini berawal dari Lovable, tetapi pengembangan dan deployment saat ini tidak memerlukan editor Lovable. Frontend memakai React, Vite, dan Tailwind. Backend memakai PHP-FPM dan MariaDB, dengan Nginx untuk melayani aset dan merutekan request. Node dipakai untuk build dan test, bukan sebagai server produksi.

Prasyarat: Node.js 22.12+, Bun, PHP dengan `pdo_mysql` dan `mbstring`, serta MariaDB.

```sh
bun install --frozen-lockfile
npm exec -- tsc --noEmit
npm test
php scripts/mcp-core.test.php
php scripts/owner-session.test.php
php scripts/password-store.test.php
npm run build
```

`npm run dev` dan `npm run preview` hanya menjalankan frontend; workspace yang lengkap perlu endpoint PHP **same-origin** dan sesi login. Untuk menguji aplikasi dari browser tanpa memakai data produksi, gunakan runner di bawah.

## Penyimpanan, deploy, dan MCP

- `server/projects.sql` dan `server/mcp.sql` menyiapkan katalog proyek dan antrean draft. PHP-FPM berjalan dengan akun layanan khusus; MariaDB memakai autentikasi Unix socket. Untuk data contoh, `bun scripts/export-demo.ts | sudo mariadb` menyisipkan **Dummy · Skor Turnamen** tanpa menimpa data yang sudah ada.
- Nginx hanya menyajikan `dist/` sebagai web root. Endpoint PHP yang diperlukan dirutekan secara eksplisit; jangan memublikasikan `server/` atau `docs/`. Lihat contoh [konfigurasi Nginx](server/feature.nginx.conf) dan [pool PHP-FPM](server/peta-testing.fpm.conf).
- Setiap proyek menyimpan snapshot JSON berversi. Simpan data memakai pemeriksaan versi dan menolak penulisan usang (`409`). Jika struktur peta berubah sejak draft dibuat, agent harus membaca versi terbaru dan mengirim draft baru. Perubahan hasil uji dan run saja tidak membatalkan draft. Membuka pencarian, memilih kartu, atau membatalkan aksi tidak menaikkan versi.
- Sesi pemilik berlaku untuk website, API proyek, dan review draft. **Ganti password** tidak merotasi token MCP. Kredensial dan sesi disimpan di luar web root; jangan masukkan token atau password ke repo.
- MCP hanya mengekspos daftar proyek, baca peta beserta status dan catatan hasil uji putaran aktif, serta kirim draft. Simak [panduan MCP](server/MCP.md) untuk autentikasi, alur review, serta prosedur deploy dan verifikasi.

### Uji browser terisolasi

Runner ini memerlukan Chromium, Python dengan `websockets`, serta akses MariaDB lokal melalui `sudo -n mariadb`. Runner membuat dan membersihkan schema/akun fixture sementara, tanpa memakai kredensial atau data proyek produksi.

```sh
TEST_DIST="${TMPDIR:-$HOME/.hermes/cache/scratch}/peta-test-dist"
npm run build -- --outDir "$TEST_DIST"
python3 scripts/connect-flow-integration.py "$PWD" "$TEST_DIST"
```

Dokumentasi detail: [Cari fitur](docs/CARI-FITUR.md) · [Hubungkan fitur](docs/HUBUNGKAN-FITUR.md) · [Hapus fitur](docs/HAPUS-FITUR.md).

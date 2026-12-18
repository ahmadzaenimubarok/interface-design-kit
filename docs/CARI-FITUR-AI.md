# Cari fitur dengan AI

Di **Pengaturan AI**, simpan provider, model, tujuan, dan API key, lalu pilih **Tes koneksi**. Buka **Feature map**, tekan **AI** di samping **Cari fitur**, lalu ketik pertanyaan dan tekan Enter. Tanpa konfigurasi, pencarian lokal dan **Cari Jalur** tetap tersedia. Untuk uji pertama, gunakan proyek dummy dan pertanyaan yang jawabannya tertulis di catatan dependency. Pertanyaan dan konteks peta dikirim ke provider; jangan memasukkan rahasia dalam pertanyaan, nama fitur, atau catatan relasi.

Inspector membedakan jawaban yang dilengkapi catatan relasi asli, kecocokan sebagian, dan tidak ditemukan. Adanya catatan bukan jaminan bahwa kesimpulan AI benar. Teks **Dibuat AI** bukan sumber status tes; gunakan label status resmi dari run aktif. **Masuk** bukan langkah dari titik awal; **Terkait** bukan bagian dari flow. Panah putus-putus adalah saran. **Buka relasi** hanya mengisi sumber dan target pada editor yang sudah ada; perubahan baru terjadi jika pemilik menyimpan relasi. **Abaikan** berlaku pada tab dan revisi peta ini. **Hapus hasil** memulihkan viewport; berganti mode menutup hasil. **Jalankan ulang** melewati cache dan memakai kuota.

## Cara kerja dan batas v1

- API pemilik: `GET/PUT /api/ai/settings`, `POST /api/ai/test`, `POST /api/ai/search`. Semua memerlukan sesi pemilik, `X-Peta-Request: 1`, dan `Content-Type: application/json`. Pencarian menerima `projectId`, `query`, dan opsional `bypassCache`. Tidak ada jalur AI ke penulisan proyek, versi, draft, atau penyimpanan relasi. Cache ditulis pada tabel terpisah.
- Tahap pemilihan membaca maksimum 800 fitur aktif (ID, nama, halaman); pertanyaan paling panjang 500 karakter. Server memperluas maksimal 8 seed dua tingkat maju/mundur, hingga 48 node dan 100 dependency di input komposisi. Tahap komposisi membawa rincian fitur dan catatan relasi terpilih, tidak membawa status tes, run, ataupun impact. Server membangun langkah dari dependency aktif searah, memeriksa ID dan catatan bukti, dan membatasi hasil hingga 3 kandidat dan 6 saran. Tidak ada percobaan ulang otomatis.
- Cache berlaku 24 jam dengan kunci proyek, revisi graf, hash pertanyaan yang dinormalisasi, dan hash setting efektif termasuk versi prompt. Rotasi key tidak membatalkan hasil. Status, gap, bukti asli, dan regresi dilengkapi kembali setelah membaca snapshot terbaru. Jika graf berubah selama panggilan, pengguna diminta mencari lagi. Saat penulisan baru, cache lama atau kedaluwarsa proyek itu dibersihkan.
- Batas biaya: rate limit Nginx, satu pencarian/tes koneksi berjalan per sesi, dan kuota global harian (WIB, 1–200, default 20). Satu pencarian yang mencapai provider memakai satu jatah (hingga dua panggilan); setiap tes koneksi yang mencapai provider memakai satu jatah. Cache hit tidak memakai jatah; usaha provider yang gagal tetap dihitung. Setiap panggilan punya batas koneksi 4 detik, total cURL 20 detik, dan respons 128 KiB; Nginx 55 detik dan pool FPM 60 detik.

## Kandidat dan uji terisolasi

Butuh Node sesuai README, PHP dengan `curl`, `mbstring`, `pdo_mysql` dan sesi; Python dengan `websockets`, Chromium, serta MariaDB lokal dengan `sudo -n mariadb`. Python runner menggunakan schema/akun sementara, sesi pemilik fixture, dan provider palsu. Ia tidak membaca data proyek atau kredensial produksi. Jangan menyalin file provider palsu atau salinan server fixture ke live.

```sh
TEST_DIST="$PWD/dist"
AI_UNIT_DIR=$(mktemp -d "${TMPDIR:-$PWD}/peta-ai-unit.XXXXXX")
php scripts/ai-search.test.php
php scripts/ai-provider.test.php "$AI_UNIT_DIR"
rm -r -- "$AI_UNIT_DIR"
npm test
npm exec -- tsc --noEmit
npm run build -- --outDir "$TEST_DIST"
python3 scripts/ai-integration.py "$PWD" "$TEST_DIST" --browser
```

Gunakan `--serve` sebagai pengganti `--browser` untuk membuka fixture manual. Runner menampilkan URL loopback dan berjalan sampai Enter; kredensial login khusus fixture didokumentasikan pada setup runner, bukan kredensial situs. Untuk bukti foto, set `PETA_QA_SCREENSHOTS` ke direktori output lokal. Uji browser mencakup viewport 1440 dan 390 px, tidak ada PUT proyek, dan perbandingan isi tabel proyek/draft sebelum dan sesudah. Uji dengan provider palsu tidak membuktikan kompatibilitas suatu model nyata.

## Rilis (operator)

1. Bandingkan konfigurasi vhost/pool aktif dengan repo agar perubahan lokal tidak tertimpa. Cadangkan vhost, pool, dan index/asset aktif **di luar** web root. Jangan mengubah token MCP, password, data proyek, atau setting provider yang sudah ada.
2. Verifikasi `projects.graph_version` dan akun MariaDB `peta_testing_app@localhost`. Terapkan migrasi aditif `server/ai.sql` sebagai admin; periksa tabel `ai_search_cache` dan grant-nya. Tabel mengacu ke `projects` dengan penghapusan cascade, tanpa perubahan pada snapshot. Jangan jatuhkan tabel saat rollback aplikasi.
3. Buat `/var/lib/peta-testing-ai` dengan pemilik/grup layanan `peta_testing_app`, mode `2750`. PHP menulis `config.json` atomik (0640) setelah pemilik menyimpan setting, serta file kuota dan lock. Letakkan allowlist di `/etc/peta-testing-ai/allowed-hosts` (direktori `0755`, file `0644`, keduanya `root:root`; bukan symlink dan tidak writable oleh PHP). Isi awal untuk pemasangan baru `api.cloudflare.com`; jangan menimpa allowlist yang sudah ada. Pastikan PHP dapat membaca allowlist dan menulis hanya pada direktori konfigurasi serta lokasi layanan yang telah disetujui.
4. Provider Cloudflare memakai `api.cloudflare.com` dan Account ID tervalidasi; model berformat `@cf/organisasi/model`. Provider OpenAI-compatible butuh URL dasar HTTPS port 443 (misalnya `https://host-yang-disetujui/v1`), dengan host ditambahkan admin ke allowlist. Server menambahkan `/chat/completions`, memvalidasi IP publik lalu memaku jawaban DNS; proxy dan redirect dimatikan. Pilih model chat yang menghasilkan objek JSON tanpa Markdown. Jangan memasukkan key di URL, model, repo, atau command line.
5. Pasang `ai.php`, `ai-search.php`, dan `ai-provider.php` di direktori privat `server/`, rute dan zona limit dari `server/feature.nginx.conf`, serta timeout pool dari `server/peta-testing.fpm.conf`. Uji `nginx -t` dan `php-fpm8.5 -t` (sesuaikan versi lokal) sebelum reload. Terbitkan aset ber-hash dahulu, index terakhir secara atomik. Simpan index/asset dan konfigurasi sebelumnya untuk rollback.
6. Cek artefak tepat, redirect pada halaman, respons 401 JSON pada tiga endpoint tanpa sesi, dan proyek/fitur lama tanpa mengubahnya. Untuk instalasi baru AI belum jalan sampai pemilik menyimpan provider dan key. Hanya pemilik menguji **Tes koneksi** dengan model asli lalu menguji pencarian pada proyek dummy. Jika smoke gagal, pulihkan index dan konfigurasi executable sebelumnya, validasi dan reload; biarkan cache/migrasi aditif dan kredensial tetap utuh.

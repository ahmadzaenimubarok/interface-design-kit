# Hubungkan fitur langsung dari kartu

Pilih fitur sumber di peta (desktop) atau di tampilan fokus (ponsel), tekan **+**, lalu pilih kartu target. Popup hanya muncul setelah target valid. **Ganti target** mempertahankan detail relasi, dan **Batal** tidak mengirim perubahan. Form menampilkan arah **sumber perubahan → fitur yang dipengaruhi**.

## Penyimpanan dan draft MCP

Pemilihan kartu, membuka popup, mengganti target dan membatalkan hanya memakai state tampilan. Hanya **Simpan relasi** mengirim aksi `addDep` melalui reducer dan `PUT /api/projects/:id` yang sudah ada. Simpan yang berhasil menaikkan versi proyek satu kali; deployment aset frontend sendiri tidak menyentuh versi, data proyek, antrean, kredensial, atau server MCP.

Review MCP tetap memakai versi draft (`base_version`) dan versi peta saat ini. Jika struktur peta berubah setelah draft dibuat, approval ditolak, bukan digabung atau ditimpa otomatis. Simpan hasil uji saja tidak membatalkan draft. Minta agent membaca versi terbaru lewat `get_project_map` dan mengirim draft baru, lalu tinjau ulang. Jika tidak ada simpan, draft yang valid sebelumnya tetap bisa disetujui.

## Regresi

- `npm test` menguji pilihan, draft form, pembatalan tanpa request, dan satu PUT dengan payload relasi kompatibel.
- `php scripts/mcp-core.test.php` menguji materialisasi usulan dan validasi data.
- Uji end-to-end memakai Chromium, PHP, dan schema MariaDB terisolasi. Tidak memakai token atau sesi produksi. Dengan Python yang sudah memiliki `websockets`, MariaDB lokal, PHP, dan browser Chromium yang sudah terpasang:

  ```sh
  npm run build -- --outDir "$TMPDIR/peta-connect-dist"
  python3 scripts/connect-flow-integration.py "$PWD" "$TMPDIR/peta-connect-dist"
  ```

  Runner membuat schema/user sementara khusus fixture dengan `sudo -n mariadb`, lalu menghapusnya saat selesai. Tes pada lebar 1440 dan 390 membuktikan: draft tetap bisa disetujui sesudah memilih dan membatalkan, simpan relasi menghasilkan satu PUT, draft yang benar-benar stale ditolak tanpa mengubah snapshot, dan draft versi baru menambahkan fitur tanpa menghapus relasi.

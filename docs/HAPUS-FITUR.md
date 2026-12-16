# Hapus fitur dari drawer

Aksi **Hapus fitur** hanya ada di header detail fitur, di desktop dan ponsel. Alert dialog fokus awal **Batal**, menampilkan ID/nama dan jumlah dependency aktif yang akan dinonaktifkan. Membuka, membatalkan, dan Escape tidak menulis snapshot.

Konfirmasi memakai satu PUT versi yang sama dengan edit lain. Snapshot menandai fitur dengan `archived: true` dan menonaktifkan dependency masuk/keluar di revisi yang sama. Baris fitur, relasi, hasil tes dan catatan dampak tetap disimpan agar referensi sejarah dan nomor ID tidak rusak. Peta, Impact, Regression dan pemilih target memakai proyeksi aktif; dampak yang jalurnya melewati fitur arsip tidak tampil di layar aktif. Belum ada UI pemulihan arsip.

MCP `get_project_map` tidak mengembalikan fitur arsip atau relasinya. Draft hanya dapat merujuk fitur aktif; judul lama dapat ditambahkan sebagai fitur baru dengan ID baru. Pemeriksaan `base_version` dan approval oleh pemilik tidak berubah: draft yang berlaku sebelum perubahan data harus dibuat ulang bila simpan penghapusan sudah menaikkan versi. Deploy tidak menjalankan migrasi atau mengubah data proyek.

Verifikasi: `npm test`, `php scripts/mcp-core.test.php`, dan `scripts/connect-flow-integration.py` (perintah lihat HUBUNGKAN-FITUR.md). Fixture Chromium 1440/390 menggunakan PHP dan schema MariaDB sementara, memastikan Batal tidak mengubah versi, konfirmasi menulis tepat satu kali, hasil tes bertahan setelah reload dan MCP dapat menambah ulang nama yang sama tanpa memakai ID lama.

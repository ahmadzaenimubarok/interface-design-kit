# Cari Jalur

Buka **Cari Jalur** di sebelah **Cari fitur**, lalu cari nama atau ID fitur untuk **Titik awal** dan **Titik akhir**. Pilihan akhir hanya memuat fitur yang bisa dicapai searah panah dari titik awal. Mengganti titik awal mengosongkan tujuan yang tidak lagi terjangkau.

Pencarian terbuka sebagai bilah di atas **Feature map**, bukan sebagai popup. Kanvas yang sama menyorot kartu yang terlibat, meredupkan kartu lain, dan hanya menggambar panah yang menyambungkan kedua titik. Cabang langsung dan cabang yang melalui fitur perantara ditampilkan bersamaan; tidak ada jalur yang diberi prioritas. Halaman yang diperlukan dibuka selama sorotan, dan tombol **Paskan ke layar** memusatkan jalur. Menutup pencarian mengembalikan tampilan peta biasa. Di HP, kanvas yang bisa digeser dan dizoom tampil selama Cari Jalur terbuka.

**Sertakan dependensi** aktif secara bawaan agar pilihan tujuan mencakup fitur yang hanya dapat dicapai melalui sambungan non-`WORKFLOW`, termasuk beberapa tingkat ke hilir. Sambungan tersebut ditampilkan sebagai garis putus-putus. Matikan opsi untuk membatasi pencarian ke `WORKFLOW`. Pencarian tidak membuat sambungan yang belum tercatat. Pada desktop, klik panah untuk melihat detail relasi di Inspector. Pencarian tidak mengevaluasi kondisi sebagai benar atau salah dan tidak menyimpulkan bahwa suatu fitur boleh dilewati.

Fitur ini adalah tampilan baca atas proyek aktif. Tidak ada entitas flow, perubahan snapshot, migrasi, atau penyimpanan waktu memilih titik.

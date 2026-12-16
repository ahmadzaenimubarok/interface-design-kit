# Cari fitur di Peta Testing

Kolom **Cari fitur…** berada di tengah toolbar. Fokus pada kolom membuka dialog native dengan overlay dan meneruskan fokus ke input yang dapat diketik. Animasi masuk bergerak dari posisi kolom asli; `prefers-reduced-motion` meniadakannya. Esc atau Tutup mengembalikan fokus ke kolom tanpa membuka ulang dialog. Panah atas/bawah memilih saran dan Enter membuka fitur.

Pencarian memakai snapshot aktif yang sudah dimuat pada proyek terpilih: nama fitur, ID (misalnya `F-024` / `F024`), nama atau rute halaman. Fitur arsip dikecualikan. Maksimal 30 saran dirender; query dapat dipersempit. Hasil menampilkan nama, ID, dan halaman agar nama yang sama mudah dibedakan. Memilih hasil membuka Feature map, membuka grup yang dilipat bila perlu, memusatkan kartu pada kanvas dan menampilkan detail. Tampilan ponsel membuka detail langsung. Sesi pencarian tidak memanggil API, tidak mengubah snapshot, dan tidak membuat draft atau revisi.

Regresi: `npm exec -- tsc --noEmit`, `npm test`, dan runner `scripts/connect-flow-integration.py` dengan hasil build scratch (lihat HUBUNGKAN-FITUR.md). Fixture pada 1440/390 mengukur posisi tengah kolom/modal, perpindahan input ke atas, penyaringan arsip, Escape, fokus peta/grup lipat dan detail mobile, serta tidak adanya PUT dan perbedaan versi.

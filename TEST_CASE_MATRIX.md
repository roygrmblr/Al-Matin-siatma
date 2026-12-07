# SIATMA — Test Case Matrix

Kolom **Actual Result** sengaja dikosongkan untuk diisi saat pengujian.

| ID Test | Fitur | Skenario (Langkah) | Input | Expected Result | Actual Result |
|---|---|---|---|---|---|
| AUTH-01 | Auth — semua role | Buka halaman login, masukkan akun valid tetapi password salah, lalu klik **Login**. | Email terdaftar; password salah | Login ditolak, pesan kesalahan tampil, dan token tidak tersimpan. | |
| AUTH-02 | Auth — Admin, Guru, Orang Tua | Login dengan kredensial valid untuk masing-masing role. | Akun valid tiap role | Login berhasil; token dan role sesuai; pengguna diarahkan ke dashboard role-nya. | |
| AUTH-03 | Auth — akses lintas role | Login sebagai Admin, lalu buka URL Guru; ulangi untuk Guru/Orang Tua yang membuka URL Admin. | Token role berbeda dari halaman | Akses ditolak atau diarahkan ke halaman sesuai role; data terproteksi tidak tampil. | |
| AUTH-04 | Auth — URL langsung | Hapus token, lalu buka URL dashboard Admin, Guru, dan Orang Tua secara langsung. | Tanpa token | Pengguna diarahkan ke login; halaman terproteksi tidak menampilkan data. | |
| AUTH-05 | Auth — API langsung | Panggil endpoint terproteksi dari Postman tanpa header Authorization. | `GET /api/dashboard/stats`, `GET /api/reports` tanpa token | API menolak request dengan status 401/403; tidak mengirim data. | |
| AUTH-06 | Auth — API token invalid | Panggil endpoint terproteksi dengan token invalid/kedaluwarsa. | Bearer token tidak valid | API menolak request; tidak ada data yang bocor. | |
| SIS-01 | CRUD Siswa — Admin | Tambahkan siswa melalui UI, lalu periksa tabel dan database. | NIS unik; nama; kelas; orang tua valid | Siswa tersimpan; muncul di UI setelah simpan/muat ulang; nilai database sesuai input. | |
| SIS-02 | CRUD Siswa — Admin | Edit nama, kelas, atau data profil siswa yang ada. | Perubahan nama/kelas | UI dan database menampilkan perubahan terbaru; relasi kelas/orang tua tetap valid. | |
| SIS-03 | CRUD Siswa — Admin | Hapus siswa yang tidak memiliki relasi yang menghalangi penghapusan. | Siswa yang dipilih | Konfirmasi penghapusan tampil; siswa hilang dari UI dan database. | |
| SIS-04 | CRUD Siswa — Admin | Tambahkan siswa menggunakan NIS yang sudah terdaftar. | NIS duplikat | Sistem menolak penyimpanan dan menampilkan pesan bahwa NIS sudah digunakan; data lama tidak berubah. | |
| SIS-05 | Validasi Siswa — Admin | Simpan form dengan NIS kosong. | NIS kosong | Validasi menolak data; tidak ada record baru di UI maupun database. | |
| SIS-06 | Validasi Siswa — Admin | Simpan siswa dengan NIK kosong; lalu ulangi dengan NIK bukan 16 digit. | NIK kosong; NIK `12345` | NIK kosong mengikuti aturan form (saat ini opsional); NIK dengan format tidak valid ditolak. | |
| SIS-07 | Hak Akses Siswa — Guru/Orang Tua | Coba tambah, edit, dan hapus siswa melalui UI/API. | Token Guru atau Orang Tua | Operasi ditolak; data siswa tidak berubah. | |
| KLS-01 | CRUD Kelas — Admin | Tambahkan kelas baru dan periksa daftar kelas serta database. | Nama kelas dan level valid | Kelas tersimpan dan langsung tampil di daftar. | |
| KLS-02 | CRUD Kelas — Admin | Edit nama, level, atau guru pengampu kelas. | Data kelas baru; guru valid | UI dan database menunjukkan perubahan; relasi guru sesuai. | |
| KLS-03 | CRUD Kelas — Admin | Hapus kelas yang tidak memiliki siswa/relasi aktif. | Kelas kosong | Kelas terhapus dari UI dan database setelah konfirmasi. | |
| KLS-04 | Relasi Kelas — Admin | Coba hapus kelas yang masih memiliki siswa. | Kelas dengan siswa terdaftar | Sistem mencegah penghapusan atau meminta penanganan relasi secara eksplisit; tidak ada siswa yatim/orphan. | |
| GURU-01 | CRUD Guru — Admin | Tambahkan akun/profil guru melalui UI. | Nama dan email valid; role Guru | Akun/profil tersimpan; guru tampil di daftar dan database. | |
| GURU-02 | CRUD Guru — Admin | Edit nama, email, atau data profil guru. | Perubahan data guru | Perubahan tampil di UI dan tersimpan di database. | |
| GURU-03 | CRUD Guru — Admin | Hapus guru yang tidak memiliki relasi aktif. | Guru tanpa kelas yang diampu | Guru terhapus sesuai konfirmasi; tidak ada data akun/profil tertinggal. | |
| GURU-04 | Relasi Guru — Admin | Coba hapus guru yang masih mengampu kelas. | Guru dengan kelas terhubung | Penghapusan ditolak atau relasi ditangani sesuai aturan; kelas tidak kehilangan guru tanpa pemberitahuan. | |
| ABS-01 | Absensi — Guru | Login sebagai Guru dan pilih kelas yang diampu serta tanggal absensi. | Kelas milik Guru; tanggal valid | Daftar siswa kelas tersebut tampil; kelas lain tidak dapat dipilih/diakses. | |
| ABS-02 | Absensi — Guru | Isi status hadir, sakit, izin, dan alpa; klik **Simpan Absensi**. | Status untuk setiap siswa | Pesan berhasil tampil; data pada tabel `attendance` sesuai siswa, tanggal, dan status. | |
| ABS-03 | Absensi — Guru | Simpan absensi untuk kelas/tanggal yang sama, ubah status, lalu simpan ulang. | Tanggal dan siswa sama; status diubah | Record diperbarui (upsert), bukan diduplikasi; hanya satu record per siswa per tanggal. | |
| ABS-04 | Hak Akses Absensi — Guru/Orang Tua | Guru mencoba menyimpan absensi kelas yang bukan tanggung jawabnya; Orang Tua mencoba POST. | Token Guru/Orang Tua; kelas tidak berhak | Akses ditolak; tidak ada data absensi yang berubah. | |
| ANN-01 | Pengumuman — Admin | Buat pengumuman dengan target umum dan status aktif. | Judul, isi, target `semua` | Pengumuman tersimpan di database dan tampil pada daftar pengumuman. | |
| ANN-02 | Pengumuman — Guru | Buat pengumuman sebagai Guru. | Judul, isi, target yang diizinkan | Pengumuman tersimpan jika role/target diizinkan; selain itu API menolak dengan pesan jelas. | |
| ANN-03 | Pengumuman — Admin/Guru | Muat dashboard setelah pengumuman aktif dibuat. | Pengumuman terbaru aktif | Pengumuman terbaru tampil pada dashboard sesuai tanggal publikasi. | |
| ANN-04 | Pengumuman — Orang Tua | Buka dashboard sebagai Orang Tua dan periksa target pengumuman. | Token Orang Tua; pengumuman umum/kelas anak/kelas lain | Hanya pengumuman yang relevan untuk orang tua atau kelas anak yang tampil; pengumuman kelas lain tidak tampil. | |
| APR-01 | Apresiasi — Admin/Guru | Buka ranking untuk kategori, kelas, dan periode tertentu; bandingkan dengan nilai di database. | Kategori dan kelas yang dipilih; periode valid | Ranking dan urutan nilai sesuai agregasi data database. | |
| APR-02 | Apresiasi — Orang Tua | Buka Apresiasi dari akun Orang Tua yang memiliki anak terhubung. | Token Orang Tua dan kelas anak dari API | Hanya data anak yang terhubung ke akun tersebut yang terlihat. | |
| APR-03 | Apresiasi — Orang Tua | Ubah parameter/API agar meminta kelas yang tidak memiliki anak dari akun tersebut. | `class_id` kelas lain | Akses ditolak atau hasil kosong; nama/nilai siswa kelas lain tidak terkirim. | |
| LAP-01 | Laporan Absensi — Admin/Guru | Pilih kelas dan periode, lalu tampilkan laporan absensi. | Kelas berhak; periode valid | Jumlah hadir/sakit/izin/alpa dan persentase cocok dengan query data absensi di database. | |
| LAP-02 | Laporan Penilaian — Admin/Guru | Pilih kelas dan periode penilaian, lalu tampilkan laporan. | Kelas berhak; periode ganjil/genap/tahunan | Rata-rata dan jumlah penilaian per siswa cocok dengan data database. | |
| LAP-03 | Laporan — Guru | Minta laporan untuk kelas yang bukan kelas ampu, termasuk melalui Postman. | Token Guru; ID kelas lain | API menolak akses; data laporan kelas lain tidak dikirim. | |
| LAP-04 | Laporan — Orang Tua | Buka halaman laporan atau panggil endpoint laporan langsung. | Token Orang Tua | Akses ditolak; laporan Admin/Guru tidak dapat dibaca. | |
| LAP-05 | Cetak Laporan — Admin/Guru | Tampilkan laporan lalu klik **Cetak PDF**. | Laporan dengan data | Dialog cetak browser terbuka dan tabel yang dicetak sesuai filter serta data yang tampil. | |
| EDGE-01 | Validasi — semua role | Kirim nilai wajib kosong atau format tidak valid melalui form dan API. | NIS kosong; nama kosong; ID kelas tidak valid | Request ditolak dengan pesan validasi; tidak ada perubahan database. | |
| EDGE-02 | Integritas Data — Admin | Coba hapus kelas yang masih digunakan siswa, lalu periksa data siswa dan kelas. | Kelas yang masih berelasi | Penghapusan tidak merusak relasi; siswa tidak hilang atau berpindah kelas tanpa tindakan yang jelas. | |
| EDGE-03 | Keamanan API — semua role | Ulangi request CRUD, absensi, pengumuman, dan laporan dari Postman tanpa token. | Tanpa header Bearer | Semua endpoint terproteksi menolak request; database tidak berubah. | |
| DASH-01 | Dashboard — Admin | Muat dashboard Admin dan bandingkan total siswa/guru/kelas, absensi hari ini, dan pengumuman dengan database. | Token Admin | Widget dan pengumuman menampilkan data aktual; tidak ada data dummy. | |
| DASH-02 | Dashboard — Guru | Muat dashboard Guru dan bandingkan kelas ampuan, jumlah siswa, absensi, dan pengumuman dengan database. | Token Guru | Dashboard menampilkan kelas yang diampu dan data aktual; tanpa kelas, tampil empty state. | |
| DASH-03 | Dashboard/Perkembangan — Orang Tua | Muat dashboard dan perkembangan; bandingkan anak, kelas, absensi, dan nilai dengan relasi akun di database. | Token Orang Tua dengan anak terhubung | Hanya data anak terkait yang tampil; tanpa anak terkait, tampil empty state tanpa fallback ID. | |

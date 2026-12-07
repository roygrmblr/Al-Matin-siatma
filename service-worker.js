'use strict';

// Naikkan versi setiap ada perubahan aset agar browser membangun cache baru.
var CACHE_NAME = 'siatma-static-v17';
// Daftarkan file penting supaya halaman dan fitur utama tetap bisa dibuka saat offline.
var STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './offline.html',
  './assets/logo-tk.png',
  './assets/logo-unpam.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './js/api.js',
  './js/auth.js',
  './js/layout.js',
  './js/ui-helpers.js',
  './js/toast.js',
  './js/network-status.js',
  './js/pwa-install.js',
  './js/class-detail.js',
  './js/development-management.js',
  './js/parent-attendance.js',
  './js/parent-profile.js',
  './js/student-detail.js',
  './js/student-import.js',
  './js/teacher-assessment.js',
  './js/teacher-detail.js',
  './js/teacher-students.js',
  './admin/dashboard.html',
  './admin/data-siswa.html',
  './admin/data-guru.html',
  './admin/data-kelas.html',
  './admin/absensi.html',
  './admin/pengumuman.html',
  './admin/perkembangan.html',
  './admin/laporan.html',
  './admin/pengaturan.html',
  './admin/manajemen-akun.html',
  './admin/tambah-siswa.html',
  './admin/tambah-guru.html',
  './admin/tambah-kelas.html',
  './admin/detail-siswa.html',
  './admin/detail-guru.html',
  './admin/detail-kelas.html',
  './admin/import-excel.html',
  './guru/dashboard.html',
  './guru/data-siswa.html',
  './guru/absensi.html',
  './guru/pengumuman.html',
  './guru/perkembangan.html',
  './guru/pengaturan.html',
  './orangtua/dashboard.html',
  './orangtua/profil-anak.html',
  './orangtua/riwayat-absensi.html',
  './orangtua/pengumuman.html',
  './orangtua/perkembangan.html',
  './orangtua/pengaturan.html'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        // Halaman fallback wajib tersimpan; aset lain tidak boleh menggagalkan instalasi.
        return cache.add('./offline.html').then(function () {
          return Promise.allSettled(STATIC_ASSETS.filter(function (url) {
            return url !== './offline.html';
          }).map(function (url) {
            return cache.add(url).catch(function (err) {
              console.warn('Gagal cache:', url, err);
            });
          }));
        });
      })
      // Aktifkan versi baru segera tanpa menunggu semua tab lama ditutup.
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        // Bersihkan cache versi lama agar aset usang tidak terpakai dan tidak memenuhi penyimpanan.
        return Promise.all(keys.filter(function (key) {
          return key !== CACHE_NAME;
        }).map(function (key) {
          return caches.delete(key);
        }));
      })
      // Ambil kendali tab yang sudah terbuka supaya langsung memakai service worker versi ini.
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  var requestUrl = new URL(request.url);
  // API dan request lintas origin harus selalu memakai jaringan, bukan cache aplikasi.
  if (request.method !== 'GET' || requestUrl.origin !== self.location.origin ||
      requestUrl.pathname === '/api' || requestUrl.pathname.indexOf('/api/') !== -1) return;

  event.respondWith(
    // Navigasi memakai network-first; bila offline, tampilkan fallback khusus.
    fetch(request).then(function (response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
      }
      return response;
    }).catch(function () {
      if (request.mode === 'navigate') {
        return caches.match('./offline.html').then(function (offline) {
          return offline || Response.error();
        });
      }
      return caches.match(request).then(function (cached) {
        if (cached) return cached;
        return Response.error();
      });
    })
  );
});

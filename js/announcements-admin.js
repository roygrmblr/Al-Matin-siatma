(function (window) {
  'use strict';

  function initialize() {
    var modal = document.getElementById('announcement-modal');
    var form = modal.querySelector('form');
    var list = document.getElementById('announcement-list');
    var detailModal = document.getElementById('announcement-detail-modal');
    var classSelect = document.getElementById('kelas');
    var announcements = [];
    var submitButton = form.querySelector('button[type="submit"]');

    function escapeHtml(value) {
      return String(value == null ? '' : value).replace(/&/g, '&amp;')
        .replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    function targetLabel(announcement) {
      if (announcement.target === 'kelas') return announcement.kelas || 'Kelas';
      return { semua: 'Semua', guru: 'Guru', 'orang-tua': 'Orang Tua' }[announcement.target] ||
        announcement.target;
    }

    function renderAnnouncement(announcement) {
      var statusClass = announcement.status === 'Aktif'
        ? 'bg-green-100 text-green-700'
        : 'bg-slate-100 text-text-muted';
      return '<article class="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm transition hover:shadow-md">' +
        '<div class="flex items-start justify-between gap-3"><h2 class="font-semibold">' +
        escapeHtml(announcement.judul) + '</h2><span class="rounded-full px-2 py-1 text-xs font-medium ' +
        statusClass + '">' + escapeHtml(announcement.status) + '</span></div>' +
        '<p class="mt-2 text-sm text-text-muted dark:text-slate-400">' +
        escapeHtml(window.SIATMA_UI.formatDate(announcement.tanggal, 'short')) + '</p>' +
        '<span class="mt-3 inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">' +
        escapeHtml(targetLabel(announcement)) + '</span>' +
        '<p class="mt-4 line-clamp-2 text-sm text-text-muted dark:text-slate-400">' +
        escapeHtml(announcement.isi) + '</p>' +
        '<div class="mt-4 flex flex-wrap gap-4"><button type="button" class="announcement-detail text-sm font-semibold text-primary hover:text-primary-dark" data-id="' +
        escapeHtml(announcement.id) + '">Lihat Detail →</button>' +
        '<button type="button" class="share-wa text-sm font-semibold text-green-600 hover:text-green-700" data-judul="' +
        escapeHtml(announcement.judul) + '" data-isi="' + escapeHtml(announcement.isi) +
        '">Bagikan ke WhatsApp</button></div></article>';
    }

    function renderAnnouncements() {
      if (!announcements.length) {
        list.innerHTML = '<div class="col-span-full">' + window.SIATMA_UI.emptyState({
          title: 'Belum ada pengumuman',
          description: 'Pengumuman akan tampil di sini setelah diterbitkan.'
        }) + '</div>';
        return;
      }
      list.innerHTML = announcements.map(renderAnnouncement).join('');
    }

    async function loadAnnouncements() {
      list.innerHTML = '<p class="col-span-full py-8 text-center">Memuat pengumuman...</p>';
      try {
        var response = await window.getAnnouncements();
        if (!Array.isArray(response)) throw new Error('Respons pengumuman tidak valid.');
        announcements = response;
        renderAnnouncements();
      } catch (error) {
        list.innerHTML = '<p class="col-span-full py-8 text-center text-red-600">' +
          escapeHtml(error.message) + '</p>';
        window.SIATMA_TOAST.error('Gagal memuat pengumuman: ' + error.message);
      }
    }

    async function loadClasses() {
      try {
        var classes = await window.getClasses();
        if (!Array.isArray(classes)) throw new Error('Respons daftar kelas tidak valid.');
        classSelect.innerHTML = '<option value="">Pilih kelas</option>' +
          classes.map(function (schoolClass) {
            return '<option value="' + escapeHtml(schoolClass.id) + '">' +
              escapeHtml(schoolClass.name) + '</option>';
          }).join('');
      } catch (error) {
        classSelect.innerHTML = '<option value="">Gagal memuat kelas</option>';
        window.SIATMA_TOAST.error('Gagal memuat daftar kelas: ' + error.message);
      }
    }

    function openModal() {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    function closeModal() {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }

    function closeDetailModal() {
      detailModal.classList.add('hidden');
      detailModal.classList.remove('flex');
    }

    document.getElementById('open-modal').addEventListener('click', openModal);
    document.getElementById('close-modal').addEventListener('click', closeModal);
    document.getElementById('cancel-modal').addEventListener('click', closeModal);
    modal.addEventListener('click', function (event) {
      if (event.target === modal) closeModal();
    });
    document.getElementById('close-detail-modal').addEventListener('click', closeDetailModal);
    detailModal.addEventListener('click', function (event) {
      if (event.target === detailModal) closeDetailModal();
    });

    document.querySelectorAll('input[name="target"]').forEach(function (radio) {
      radio.addEventListener('change', function (event) {
        document.getElementById('class-field').classList.toggle('hidden', event.target.value !== 'kelas');
      });
    });

    list.addEventListener('click', function (event) {
      var detailButton = event.target.closest('.announcement-detail');
      if (detailButton) {
        var announcement = announcements.find(function (item) {
          return String(item.id) === detailButton.dataset.id;
        });
        if (!announcement) return;
        document.getElementById('announcement-detail-title').textContent = announcement.judul;
        document.getElementById('announcement-detail-date').textContent =
          window.SIATMA_UI.formatDate(announcement.tanggal, 'short');
        document.getElementById('announcement-detail-target').textContent = targetLabel(announcement);
        document.getElementById('announcement-detail-status').textContent = announcement.status;
        document.getElementById('announcement-detail-content').textContent = announcement.isi;
        detailModal.classList.remove('hidden');
        detailModal.classList.add('flex');
        return;
      }

      var shareButton = event.target.closest('.share-wa');
      if (shareButton) {
        var text = '*Pengumuman ' + shareButton.dataset.judul + '*\n\n' +
          shareButton.dataset.isi + '\n\n— SIATMA TK Al-Matin';
        window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
      }
    });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      var judul = document.getElementById('judul').value.trim();
      var isi = document.getElementById('isi').value.trim();
      var target = form.querySelector('input[name="target"]:checked').value;
      var tanggal = document.getElementById('tanggal-publikasi').value;

      if (!judul || !isi) {
        window.SIATMA_TOAST.error('Judul dan isi pengumuman wajib diisi.');
        return;
      }
      if (target === 'kelas' && !classSelect.value) {
        window.SIATMA_TOAST.error('Pilih kelas tujuan pengumuman.');
        return;
      }

      submitButton.disabled = true;
      try {
        await window.createAnnouncement({
          judul: judul,
          isi: isi,
          target: target,
          class_id: target === 'kelas' ? Number(classSelect.value) : null,
          tanggal: tanggal || undefined,
          status: 'Aktif'
        });
        await loadAnnouncements();
        closeModal();
        form.reset();
        classSelect.value = '';
        document.getElementById('class-field').classList.add('hidden');
        window.SIATMA_TOAST.success('Pengumuman berhasil dibuat.');
      } catch (error) {
        window.SIATMA_TOAST.error('Gagal menyimpan pengumuman: ' + error.message);
      } finally {
        submitButton.disabled = false;
      }
    });

    loadClasses();
    loadAnnouncements();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
})(window);

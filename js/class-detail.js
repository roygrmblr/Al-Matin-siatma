(function (window, document) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    const container = document.getElementById('class-details');
    const id = new URLSearchParams(window.location.search).get('id');
    if (!container) return;
    const escapeHtml = (value) => String(value ?? '-').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
    const empty = (message) => `<p class="py-6 text-center text-sm text-slate-500">${escapeHtml(message)}</p>`;
    container.innerHTML = window.SIATMA_UI?.loadingState?.('Memuat data kelas...') || 'Memuat data kelas...';
    if (!id) {
      container.innerHTML = empty('ID kelas tidak tersedia.');
      return;
    }

    try {
      const [classes, students] = await Promise.all([window.getClasses(), window.getStudents(id)]);
      const schoolClass = classes.find((item) => String(item.id) === String(id));
      if (!schoolClass) {
        container.innerHTML = empty('Data kelas tidak ditemukan.');
        return;
      }
      const statusClass = schoolClass.status === 'Aktif' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700';
      container.innerHTML = `<section class="mb-4 flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-800">
        <div><p class="text-sm text-text-muted">Informasi Kelas</p><h2 class="mt-1 text-2xl font-bold">${escapeHtml(schoolClass.name)}</h2><p class="mt-2 text-sm text-text-muted">Guru pengampu: ${escapeHtml(schoolClass.teacher_name || 'Belum ditentukan')}</p></div>
        <a href="tambah-kelas.html?id=${encodeURIComponent(schoolClass.id)}" class="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white">Edit Kelas</a>
        <dl class="grid w-full grid-cols-2 gap-4 border-t border-slate-200 pt-4 text-sm dark:border-slate-700 md:grid-cols-4">
          <div><dt class="text-text-muted">Jumlah siswa</dt><dd class="mt-1 font-semibold">${Number(schoolClass.student_count) || 0}</dd></div>
          <div><dt class="text-text-muted">Tahun ajaran</dt><dd class="mt-1 font-semibold">${escapeHtml(schoolClass.academic_year)}</dd></div>
          <div><dt class="text-text-muted">Status</dt><dd class="mt-1"><span class="rounded-full px-2 py-1 text-xs ${statusClass}">${escapeHtml(schoolClass.status)}</span></dd></div>
          <div><dt class="text-text-muted">Terdaftar di kelas</dt><dd class="mt-1 font-semibold">${students.length}</dd></div>
        </dl></section>
        <section class="overflow-hidden rounded-2xl bg-white shadow-sm dark:bg-slate-800"><div class="border-b border-slate-200 px-6 py-4 dark:border-slate-700"><h3 class="font-semibold">Daftar Siswa</h3></div>
        ${students.length ? `<div class="overflow-x-auto"><table class="min-w-full text-left text-sm"><thead class="bg-bg text-xs uppercase tracking-wide text-text-muted dark:bg-slate-900"><tr><th class="px-6 py-4">NIS</th><th class="px-6 py-4">Nama Siswa</th><th class="px-6 py-4">Status</th></tr></thead><tbody class="divide-y divide-slate-100">${students.map((student) => `<tr><td class="px-6 py-4">${escapeHtml(student.nis)}</td><td class="px-6 py-4 font-medium">${escapeHtml(student.name)}</td><td class="px-6 py-4">${escapeHtml(student.status)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="p-6">${empty('Belum ada siswa di kelas ini.')}</div>`}</section>`;
    } catch (error) {
      container.innerHTML = `<p class="rounded-lg bg-red-50 p-4 text-sm text-red-700" role="alert">${escapeHtml(error.message || 'Gagal memuat detail kelas.')}</p>`;
    }
  });
})(window, document);

(function (window, document) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    const main = document.querySelector('main');
    const content = document.createElement('div');
    const id = new URLSearchParams(window.location.search).get('id');
    if (!main) return;
    main.appendChild(content);
    const escapeHtml = (value) => String(value ?? '-').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
    content.innerHTML = window.SIATMA_UI?.loadingState?.('Memuat data guru...') || 'Memuat data guru...';
    if (!id) {
      content.textContent = 'ID guru tidak tersedia.';
      return;
    }

    try {
      const [teachers, classes] = await Promise.all([window.getTeachers(), window.getClasses()]);
      const teacher = teachers.find((item) => String(item.id) === String(id));
      if (!teacher) {
        content.textContent = 'Data guru tidak ditemukan.';
        return;
      }
      const teacherClasses = classes.filter((schoolClass) => String(schoolClass.teacher_id) === String(teacher.id));
      const statusClass = teacher.status === 'Aktif' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700';
      const classNames = teacherClasses.map((schoolClass) => schoolClass.name);
      const initial = teacher.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase();
      content.innerHTML = `<section class="mb-4 flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-800">
        <div class="flex items-center gap-6"><div class="flex h-24 w-24 items-center justify-center rounded-full bg-primary/10 text-2xl font-semibold text-primary">${escapeHtml(initial)}</div>
        <div><h2 class="text-2xl font-bold">${escapeHtml(teacher.name)}</h2><div class="mt-2 flex flex-wrap gap-3 text-sm text-text-muted dark:text-slate-400"><span>NIP: ${escapeHtml(teacher.nip)}</span><span>Kelas: ${escapeHtml(classNames.join(', ') || 'Belum ditentukan')}</span><span class="rounded-full px-2 py-1 text-xs ${statusClass}">${escapeHtml(teacher.status)}</span></div></div></div>
        <a href="tambah-guru.html?id=${encodeURIComponent(teacher.id)}" class="rounded-lg border border-slate-300 px-4 py-2.5 text-sm dark:border-slate-600">Edit</a></section>
        <div class="grid gap-4 lg:grid-cols-3"><section class="rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-800 lg:col-span-2"><h2 class="mb-5 text-lg font-semibold">Informasi Pribadi</h2>
        <dl class="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2"><div><dt class="text-sm text-text-muted">ID Guru</dt><dd class="mt-1 font-medium">${escapeHtml(teacher.nip)}</dd></div><div><dt class="text-sm text-text-muted">Nama Lengkap</dt><dd class="mt-1 font-medium">${escapeHtml(teacher.name)}</dd></div><div><dt class="text-sm text-text-muted">Email</dt><dd class="mt-1 font-medium">${escapeHtml(teacher.email)}</dd></div><div><dt class="text-sm text-text-muted">Nomor HP</dt><dd class="mt-1 font-medium">${escapeHtml(teacher.phone)}</dd></div></dl></section>
        <section class="rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-800"><h2 class="mb-5 text-lg font-semibold">Kelas yang Diampu</h2>${teacherClasses.length ? teacherClasses.map((schoolClass) => `<article class="border-b border-slate-100 py-3 last:border-0 dark:border-slate-700"><p class="font-semibold">${escapeHtml(schoolClass.name)}</p><p class="mt-1 text-sm text-text-muted">${Number(schoolClass.student_count) || 0} siswa</p></article>`).join('') : '<p class="text-sm text-slate-500">Belum ada kelas yang diampu.</p>'}</section></div>`;
    } catch (error) {
      content.innerHTML = `<p class="rounded-lg bg-red-50 p-4 text-sm text-red-700" role="alert">${escapeHtml(error.message || 'Gagal memuat detail guru.')}</p>`;
    }
  });
})(window, document);

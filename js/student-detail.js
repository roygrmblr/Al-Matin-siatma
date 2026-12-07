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
    const field = (label, value) => `<div><dt class="text-sm text-text-muted dark:text-slate-400">${label}</dt><dd class="mt-1 font-medium">${escapeHtml(value || '-')}</dd></div>`;
    const empty = (message) => `<p class="py-6 text-center text-sm text-slate-500">${escapeHtml(message)}</p>`;
    content.innerHTML = window.SIATMA_UI?.loadingState?.('Memuat data siswa...') || 'Memuat data siswa...';
    if (!id) {
      content.innerHTML = empty('ID siswa tidak tersedia.');
      return;
    }

    try {
      const [student, attendance, developments] = await Promise.all([
        window.getStudent(id),
        window.getStudentAttendanceHistory(id),
        window.getDevelopments(id),
      ]);
      const attendanceSummary = { hadir: 0, sakit: 0, izin: 0, alpa: 0 };
      attendance.forEach((record) => {
        if (Object.prototype.hasOwnProperty.call(attendanceSummary, record.status)) {
          attendanceSummary[record.status] += 1;
        }
      });
      const initial = student.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase();
      const statusClass = student.status === 'Aktif' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700';
      const attendanceRows = attendance.length ? attendance.map((record) =>
        `<tr><td class="px-6 py-4">${escapeHtml(window.SIATMA_UI?.formatDate?.(record.tanggal, 'short') || record.tanggal)}</td><td class="px-6 py-4 capitalize">${escapeHtml(record.status)}</td><td class="px-6 py-4 text-text-muted dark:text-slate-400">${escapeHtml(record.catatan || '-')}</td></tr>`
      ).join('') : `<tr><td colspan="3">${empty('Belum ada riwayat absensi.')}</td></tr>`;
      const developmentRows = developments.length ? developments.map((record) =>
        `<article class="border-b border-slate-100 py-4 last:border-0 dark:border-slate-700"><div class="flex flex-wrap gap-3"><span class="font-medium">${escapeHtml(window.SIATMA_UI?.formatDate?.(record.created_at, 'short') || record.created_at)}</span><span class="text-sm text-primary">${escapeHtml(record.category)}</span><span class="text-sm text-text-muted">${escapeHtml(record.author_name || '-')}</span></div><p class="mt-2 text-sm text-text-muted dark:text-slate-400">${escapeHtml(record.note)}</p></article>`
      ).join('') : empty('Belum ada catatan perkembangan.');

      content.innerHTML = `<section class="mb-4 flex flex-col items-start justify-between gap-5 rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-800 sm:flex-row sm:items-center">
        <div class="flex items-center gap-6"><div class="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-primary/10 text-2xl font-bold text-primary">${escapeHtml(initial)}</div>
        <div><h2 class="text-2xl font-bold">${escapeHtml(student.name)}</h2><div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-text-muted dark:text-slate-400"><span>NIS ${escapeHtml(student.nis)}</span><span>Kelas ${escapeHtml(student.class_name || '-')}</span><span class="rounded-full px-2 py-1 text-xs ${statusClass}">${escapeHtml(student.status)}</span></div></div></div>
        <a href="tambah-siswa.html?id=${encodeURIComponent(student.id)}" class="rounded-lg border border-slate-300 px-4 py-2.5 text-sm dark:border-slate-600">Edit</a></section>
        <div class="mb-6 overflow-x-auto border-b border-slate-200 dark:border-slate-700"><nav class="flex min-w-max gap-6" aria-label="Tab detail siswa">
        ${['profil', 'orang-tua', 'absensi', 'perkembangan'].map((tab, index) => `<button type="button" data-tab="${tab}" class="tab-button border-b-2 px-1 pb-3 text-sm ${index === 0 ? 'border-primary font-medium text-primary' : 'border-transparent text-text-muted'}">${['Profil', 'Orang Tua', 'Absensi', 'Perkembangan'][index]}</button>`).join('')}</nav></div>
        <section data-panel="profil" class="grid grid-cols-1 gap-4 md:grid-cols-2"><article class="rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-800"><dl class="space-y-4">${field('NIS', student.nis)}${field('NIK', student.nik)}${field('Nama Lengkap', student.name)}${field('Nama Panggilan', student.nickname)}${field('Tempat Lahir', student.birth_place)}${field('Tanggal Lahir', student.birth_date ? window.SIATMA_UI?.formatDate?.(student.birth_date, 'long') : '-')}</dl></article>
        <article class="rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-800"><dl class="space-y-4">${field('Jenis Kelamin', student.gender)}${field('Alamat', student.address)}${field('Kelas', student.class_name)}${field('Tahun Ajaran', student.academic_year)}${field('Status', student.status)}</dl></article></section>
        <section data-panel="orang-tua" class="hidden grid grid-cols-1 gap-4 md:grid-cols-2"><article class="rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-800"><h3 class="mb-5 text-lg font-semibold">Data Ayah</h3><dl class="space-y-4">${field('Nama', student.father_name)}${field('Nomor HP', student.parent_phone)}</dl></article><article class="rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-800"><h3 class="mb-5 text-lg font-semibold">Data Ibu / Wali</h3><dl class="space-y-4">${field('Nama', student.mother_name)}${field('Email', student.parent_email)}${field('Akun Orang Tua', student.parent_name)}${field('Alamat', student.parent_address)}</dl></article></section>
        <section data-panel="absensi" class="hidden"><div class="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">${Object.entries(attendanceSummary).map(([status, total]) => `<article class="rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800"><p class="text-sm capitalize text-text-muted">${status}</p><p class="mt-2 text-2xl font-bold">${total}</p></article>`).join('')}</div>
        <div class="overflow-x-auto rounded-2xl bg-white dark:bg-slate-800"><table class="min-w-full text-left text-sm"><thead><tr><th class="px-6 py-4">Tanggal</th><th class="px-6 py-4">Status</th><th class="px-6 py-4">Catatan</th></tr></thead><tbody class="divide-y divide-slate-100">${attendanceRows}</tbody></table></div></section>
        <section data-panel="perkembangan" class="hidden rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-800"><h3 class="mb-4 text-lg font-semibold">Catatan Guru</h3>${developmentRows}</section>`;
      const tabs = content.querySelectorAll('.tab-button');
      tabs.forEach((button) => button.addEventListener('click', () => {
        tabs.forEach((tab) => {
          const active = tab === button;
          tab.classList.toggle('border-primary', active);
          tab.classList.toggle('text-primary', active);
          tab.classList.toggle('font-medium', active);
          tab.classList.toggle('border-transparent', !active);
        });
        content.querySelectorAll('[data-panel]').forEach((panel) => {
          panel.classList.toggle('hidden', panel.dataset.panel !== button.dataset.tab);
        });
      }));
    } catch (error) {
      content.innerHTML = `<p class="rounded-lg bg-red-50 p-4 text-sm text-red-700" role="alert">${escapeHtml(error.message || 'Gagal memuat detail siswa.')}</p>`;
    }
  });
})(window, document);

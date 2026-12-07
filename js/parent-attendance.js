(function (window, document) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    const monthFilter = document.getElementById('attendance-month');
    const childFilter = document.getElementById('attendance-child');
    const body = document.getElementById('attendance-history-body');
    const summaryTitle = document.getElementById('attendance-summary-title');
    const pageInfo = document.getElementById('attendance-page-info');
    if (!monthFilter || !body) return;

    const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
    const state = { children: [], records: [] };
    const statusStyles = {
      hadir: 'bg-green-100 text-green-700',
      sakit: 'bg-yellow-100 text-yellow-700',
      izin: 'bg-blue-100 text-blue-700',
      alpa: 'bg-red-100 text-red-700',
    };

    async function loadHistory() {
      const child = state.children.find((item) => String(item.id) === childFilter?.value) || state.children[0];
      if (!child) {
        body.innerHTML = '<tr><td colspan="4" class="p-6 text-center text-sm text-slate-500">Akun ini belum terhubung ke siswa.</td></tr>';
        return;
      }
      body.innerHTML = '<tr><td colspan="4" class="p-6 text-center text-sm text-slate-500">Memuat riwayat absensi...</td></tr>';
      try {
        state.records = await window.getStudentAttendanceHistory(child.id);
        const month = monthFilter.value;
        const records = state.records.filter((record) => String(record.tanggal).slice(0, 7) === month);
        const counts = { hadir: 0, sakit: 0, izin: 0, alpa: 0 };
        records.forEach((record) => {
          if (Object.prototype.hasOwnProperty.call(counts, record.status)) counts[record.status] += 1;
        });
        Object.entries(counts).forEach(([status, value]) => {
          const element = document.getElementById(`count-${status}`);
          if (element) element.textContent = String(value);
        });
        if (summaryTitle) {
          const date = new Date(`${month}-01T00:00:00`);
          summaryTitle.textContent = `Ringkasan ${date.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}`;
        }
        body.innerHTML = records.length ? records.map((record) => {
          const date = new Date(`${record.tanggal}T00:00:00`);
          const style = statusStyles[record.status] || 'bg-slate-100 text-slate-700';
          return `<tr class="hover:bg-slate-50 dark:hover:bg-slate-700">
            <td class="whitespace-nowrap px-6 py-4">${escapeHtml(window.SIATMA_UI?.formatDate?.(record.tanggal, 'short') || record.tanggal)}</td>
            <td class="px-6 py-4">${escapeHtml(date.toLocaleDateString('id-ID', { weekday: 'long' }))}</td>
            <td class="px-6 py-4"><span class="rounded-full px-2 py-1 text-xs capitalize ${style}">${escapeHtml(record.status)}</span></td>
            <td class="px-6 py-4 text-text-muted dark:text-slate-400">${escapeHtml(record.catatan || '-')}</td>
          </tr>`;
        }).join('') : '<tr><td colspan="4" class="p-6 text-center text-sm text-slate-500">Tidak ada data absensi pada bulan ini.</td></tr>';
        if (pageInfo) pageInfo.textContent = `${records.length} catatan absensi`;
      } catch (error) {
        body.innerHTML = `<tr><td colspan="4" class="p-6 text-center text-sm text-red-600" role="alert">${escapeHtml(error.message || 'Gagal memuat riwayat absensi.')}</td></tr>`;
        window.SIATMA_TOAST?.error(error.message || 'Gagal memuat riwayat absensi.');
      }
    }

    const today = new Date();
    monthFilter.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    try {
      state.children = await window.getStudents();
      if (childFilter) {
        childFilter.innerHTML = state.children.map((child) =>
          `<option value="${escapeHtml(child.id)}">${escapeHtml(child.name)}</option>`
        ).join('');
        childFilter.hidden = state.children.length < 2;
        if (childFilter.parentElement) childFilter.parentElement.hidden = state.children.length < 2;
        const requestedId = new URLSearchParams(window.location.search).get('student_id');
        if (requestedId && state.children.some((child) => String(child.id) === requestedId)) {
          childFilter.value = requestedId;
        }
      }
      await loadHistory();
    } catch (error) {
      body.innerHTML = `<tr><td colspan="4" class="p-6 text-center text-sm text-red-600" role="alert">${escapeHtml(error.message || 'Gagal memuat data anak.')}</td></tr>`;
      window.SIATMA_TOAST?.error(error.message || 'Gagal memuat data anak.');
    }
    monthFilter.addEventListener('change', loadHistory);
    childFilter?.addEventListener('change', loadHistory);
    document.getElementById('show-attendance')?.addEventListener('click', loadHistory);
  });
})(window, document);

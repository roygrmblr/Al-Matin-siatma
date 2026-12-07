(function (window, document) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    const user = window.SIATMA_AUTH?.getCurrentUser?.();
    const search = document.getElementById('student-search');
    const classFilter = document.getElementById('class-filter');
    const tbody = document.getElementById('students-table-body');
    const count = document.getElementById('student-count');
    if (!search || !classFilter || !tbody) return;

    const escapeHtml = (value) => String(value ?? '-').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
    let students = [];
    let selectedClass = '';

    function render() {
      const query = search.value.trim().toLocaleLowerCase();
      const matches = students.filter((student) => {
        const classMatches = !selectedClass || String(student.class_id) === selectedClass;
        const text = [student.name, student.nis, student.parent_name, student.class_name, student.gender]
          .join(' ').toLocaleLowerCase();
        return classMatches && text.includes(query);
      });
      tbody.innerHTML = matches.length ? matches.map((student) => `
        <tr class="hover:bg-slate-50 dark:hover:bg-slate-700">
          <td class="whitespace-nowrap px-6 py-4">${escapeHtml(student.nis)}</td>
          <td class="px-6 py-4 font-medium">${escapeHtml(student.name)}</td>
          <td class="px-6 py-4">${escapeHtml(student.gender)}</td>
          <td class="px-6 py-4">${escapeHtml(student.class_name)}</td>
          <td class="px-6 py-4">${escapeHtml(student.parent_name)}</td>
          <td class="px-6 py-4">${escapeHtml(student.status)}</td>
        </tr>`).join('') : '<tr><td colspan="6" class="px-6 py-8 text-center text-slate-500">Tidak ada data siswa yang cocok.</td></tr>';
      if (count) count.textContent = `Menampilkan ${matches.length} dari ${students.length} siswa di kelas yang diampu.`;
    }

    try {
      if (user?.role !== 'guru') throw new Error('Halaman ini hanya dapat diakses Guru.');
      const [classes, studentRecords] = await Promise.all([window.getClasses(), window.getStudents()]);
      const assignedClasses = classes.filter((schoolClass) => String(schoolClass.teacher_id) === String(user.id));
      const assignedIds = new Set(assignedClasses.map((schoolClass) => String(schoolClass.id)));
      students = studentRecords.filter((student) => assignedIds.has(String(student.class_id)));
      classFilter.innerHTML = `<option value="">Semua kelas yang diampu</option>${assignedClasses.map((schoolClass) =>
        `<option value="${escapeHtml(schoolClass.id)}">${escapeHtml(schoolClass.name)}</option>`
      ).join('')}`;
      classFilter.disabled = assignedClasses.length === 0;
      tbody.innerHTML = students.length
        ? ''
        : '<tr><td colspan="6" class="px-6 py-8 text-center text-slate-500">Belum ada siswa pada kelas yang diampu.</td></tr>';
      render();
      classFilter.addEventListener('change', () => {
        selectedClass = classFilter.value;
        render();
      });
      search.addEventListener('input', render);
    } catch (error) {
      tbody.innerHTML = `<tr><td colspan="6" class="px-6 py-8 text-center text-red-600" role="alert">${escapeHtml(error.message || 'Gagal memuat data siswa.')}</td></tr>`;
      if (count) count.textContent = '';
      window.SIATMA_TOAST?.error(error.message || 'Gagal memuat data siswa.');
    }
  });
})(window, document);

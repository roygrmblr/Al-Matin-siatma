(function (window, document) {
  'use strict';

  const categories = ['absensi', 'membaca', 'menulis', 'ujian'];
  const weights = { absensi: 0.15, membaca: 0.25, menulis: 0.25, ujian: 0.35 };
  const labels = { absensi: 'Absensi', membaca: 'Membaca', menulis: 'Menulis', ujian: 'Ujian' };

  document.addEventListener('DOMContentLoaded', async function () {
    const user = window.SIATMA_AUTH?.getCurrentUser?.();
    const classFilter = document.getElementById('class-filter');
    const studentFilter = document.getElementById('student-filter');
    const periodFilter = document.getElementById('period-filter');
    const history = document.getElementById('assessment-history');
    const count = document.getElementById('assessment-count');
    const heading = document.getElementById('assessment-student-heading');
    const badge = document.getElementById('assessment-status-badge');
    const result = document.getElementById('wsm-result-inline');
    const saveButton = document.getElementById('save-assessment');
    const fields = Object.fromEntries(categories.map((key) => [key, document.getElementById(`score-${key}`)]));
    if (!classFilter || !studentFilter || !periodFilter || !history || !saveButton) return;

    const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
    const toast = (message, type) => {
      if (window.SIATMA_TOAST) window.SIATMA_TOAST[type === 'error' ? 'error' : 'success'](message);
    };
    const formatScore = (value) => value === null || value === undefined || value === ''
      ? '-' : Number.isFinite(Number(value)) ? Number(value).toFixed(2) : '-';
    const showError = (error) => {
      history.innerHTML = `<p class="rounded-lg bg-red-50 p-4 text-sm text-red-700" role="alert">${escapeHtml(error.message || 'Gagal memuat penilaian.')}</p>`;
      if (heading) heading.textContent = 'Data penilaian tidak dapat dimuat.';
      if (count) count.textContent = '';
    };
    const readScores = () => Object.fromEntries(categories.map((key) => [key, Number(fields[key].value)]));
    const setScores = (scores) => categories.forEach((key) => {
      fields[key].value = scores?.[key] ?? '';
    });
    const selectedStudent = () => state.students.find((student) => String(student.id) === studentFilter.value);
    const state = { classes: [], students: [], assessments: [] };

    function renderHistory() {
      if (count) count.textContent = `${state.assessments.length} penilaian`;
      if (!state.assessments.length) {
        history.innerHTML = '<p class="py-6 text-center text-sm text-slate-500">Belum ada riwayat penilaian.</p>';
        return;
      }
      history.innerHTML = state.assessments.map((assessment) => {
        const scoreValues = categories.map((key) => assessment.scores?.[key]);
        const complete = scoreValues.every((value) => value !== null && value !== undefined);
        const finalScore = complete ? Number(assessment.finalScore) : null;
        const scoreLabel = finalScore === null ? 'Nilai belum lengkap'
          : finalScore >= 85 ? 'Sangat Baik'
            : finalScore >= 70 ? 'Baik'
              : finalScore >= 55 ? 'Cukup' : 'Perlu Perhatian';
        return `<article class="mb-3 rounded-xl border border-slate-200 p-4 last:mb-0 dark:border-slate-700">
          <div class="flex items-center justify-between gap-3">
            <div><p class="font-semibold">Periode ${escapeHtml(assessment.period)}</p>
            <p class="text-xs text-text-muted dark:text-slate-400">${escapeHtml(assessment.gradedAt ? window.SIATMA_UI?.formatDate?.(assessment.gradedAt, 'short') || assessment.gradedAt : '')}</p></div>
            <span class="rounded-full bg-primary/10 px-3 py-1 text-sm font-bold text-primary">${formatScore(finalScore)}</span>
          </div>
          <dl class="mt-3 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            ${categories.map((key) => `<div><dt class="text-text-muted">${labels[key]}</dt><dd class="font-medium">${formatScore(assessment.scores?.[key])}</dd></div>`).join('')}
          </dl><p class="mt-2 text-xs text-text-muted dark:text-slate-400">${scoreLabel}</p>
        </article>`;
      }).join('');
    }

    async function loadStudentData() {
      const student = selectedStudent();
      if (!student) {
        state.assessments = [];
        setScores(null);
        if (heading) heading.textContent = 'Pilih siswa terlebih dahulu.';
        if (badge) badge.classList.add('hidden');
        if (history) history.innerHTML = '<p class="py-6 text-center text-sm text-slate-500">Pilih siswa untuk melihat riwayat penilaian.</p>';
        if (count) count.textContent = '0 penilaian';
        if (saveButton) saveButton.disabled = true;
        return;
      }

      history.innerHTML = window.SIATMA_UI?.loadingState?.('Memuat riwayat penilaian...') || 'Memuat...';
      if (heading) heading.textContent = `${student.name} — ${student.class_name || ''} — Periode ${periodFilter.value}`;
      if (badge) badge.classList.add('hidden');
      try {
        const response = await window.getStudentAssessments(student.id);
        state.assessments = Array.isArray(response.assessments) ? response.assessments : [];
        const selected = state.assessments.find((assessment) => assessment.period === periodFilter.value);
        setScores(selected?.scores || null);
        renderHistory();
        if (selected?.finalScore !== null && selected?.finalScore !== undefined && badge) {
          badge.textContent = `Nilai terakhir: ${formatScore(selected.finalScore)}`;
          badge.className = 'rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary';
        }
        if (result) result.classList.add('hidden');
        saveButton.disabled = true;
      } catch (error) {
        showError(error);
      }
    }

    async function loadStudents() {
      const classId = classFilter.value;
      studentFilter.disabled = true;
      studentFilter.innerHTML = '<option value="">Memuat siswa...</option>';
      try {
        state.students = await window.getStudents(classId);
        state.students = state.students.filter((student) => student.status !== 'Tidak Aktif');
        studentFilter.innerHTML = state.students.length
          ? state.students.map((student) => `<option value="${escapeHtml(student.id)}">${escapeHtml(student.name)} — ${escapeHtml(student.nis)}</option>`).join('')
          : '<option value="">Tidak ada siswa aktif</option>';
        studentFilter.disabled = state.students.length === 0;
        await loadStudentData();
      } catch (error) {
        showError(error);
        studentFilter.innerHTML = '<option value="">Gagal memuat siswa</option>';
      }
    }

    try {
      if (user?.role !== 'guru') throw new Error('Halaman ini hanya dapat digunakan oleh Guru.');
      const todayMonth = new Date().getMonth();
      periodFilter.value = todayMonth >= 6 ? 'ganjil' : 'genap';
      const classes = await window.getClasses();
      state.classes = classes.filter((schoolClass) => String(schoolClass.teacher_id) === String(user.id));
      classFilter.innerHTML = state.classes.length
        ? state.classes.map((schoolClass) => `<option value="${escapeHtml(schoolClass.id)}">${escapeHtml(schoolClass.name)}</option>`).join('')
        : '<option value="">Belum ada kelas yang diampu</option>';
      classFilter.disabled = state.classes.length === 0;
      if (!state.classes.length) {
        history.innerHTML = '<p class="py-6 text-center text-sm text-slate-500">Belum ada kelas yang ditugaskan kepada akun ini.</p>';
        studentFilter.disabled = true;
        saveButton.disabled = true;
        return;
      }
      await loadStudents();
    } catch (error) {
      showError(error);
      toast(error.message || 'Gagal memuat data kelas.', 'error');
    }

    classFilter.addEventListener('change', loadStudents);
    studentFilter.addEventListener('change', loadStudentData);
    periodFilter.addEventListener('change', loadStudentData);
    document.getElementById('load-data')?.addEventListener('click', loadStudentData);
    document.getElementById('reset-form')?.addEventListener('click', () => {
      setScores(null);
      if (result) result.classList.add('hidden');
      saveButton.disabled = true;
    });
    document.getElementById('calculate-wsm')?.addEventListener('click', () => {
      if (categories.some((key) => fields[key].value === '' || !Number.isFinite(Number(fields[key].value)) || Number(fields[key].value) < 0 || Number(fields[key].value) > 100)) {
        toast('Isi semua nilai dengan angka antara 0 sampai 100.', 'error');
        return;
      }
      const finalScore = categories.reduce((total, key) => total + Number(fields[key].value) * weights[key], 0);
      if (result) {
        result.textContent = `Nilai Akhir: ${formatScore(finalScore)}`;
        result.classList.remove('hidden');
      }
      saveButton.disabled = false;
    });
    Object.values(fields).forEach((field) => field.addEventListener('input', () => {
      if (result) result.classList.add('hidden');
      saveButton.disabled = true;
    }));
    saveButton.addEventListener('click', async () => {
      const student = selectedStudent();
      if (!student) return toast('Pilih siswa terlebih dahulu.', 'error');
      const scores = readScores();
      if (categories.some((key) => fields[key].value === '' || !Number.isFinite(scores[key]) || scores[key] < 0 || scores[key] > 100)) {
        return toast('Isi semua nilai dengan angka antara 0 sampai 100.', 'error');
      }
      saveButton.disabled = true;
      try {
        const response = await window.saveStudentAssessments(student.id, {
          period: periodFilter.value,
          scores,
        });
        toast(`Penilaian berhasil disimpan. Nilai akhir: ${formatScore(response.assessment.finalScore)}`);
        await loadStudentData();
      } catch (error) {
        saveButton.disabled = false;
        toast(error.message || 'Gagal menyimpan penilaian.', 'error');
      }
    });
  });
})(window, document);

(function (window, document) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    const classFilter = document.getElementById('class-filter');
    const studentFilter = document.getElementById('student-filter');
    const monthFilter = document.getElementById('month-filter');
    const timeline = document.getElementById('development-list');
    const heading = document.getElementById('development-student-heading');
    const saveButton = document.getElementById('save-development');
    const noteInput = document.getElementById('teacher-note');
    if (!classFilter || !studentFilter || !timeline || !saveButton) return;

    const state = { classes: [], students: [], notes: [] };
    const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
    const toast = (message, type) => window.SIATMA_TOAST?.[type === 'error' ? 'error' : 'success'](message);
    const selectedStudent = () => state.students.find((student) => String(student.id) === studentFilter.value);
    const errorState = (message) => {
      timeline.innerHTML = `<p class="py-6 text-sm text-red-600" role="alert">${escapeHtml(message)}</p>`;
    };

    async function renderNotes() {
      const student = selectedStudent();
      if (!student) {
        if (heading) heading.textContent = 'Pilih siswa terlebih dahulu.';
        timeline.innerHTML = '<p class="py-6 text-center text-sm text-slate-500">Tidak ada siswa pada kelas ini.</p>';
        return;
      }
      if (heading) heading.textContent = `${student.name} — ${student.class_name || ''}`;
      timeline.innerHTML = window.SIATMA_UI?.loadingState?.('Memuat catatan...') || 'Memuat...';
      try {
        const notes = await window.getDevelopments(student.id);
        if (!Array.isArray(notes)) throw new Error('Format catatan perkembangan tidak valid.');
        const month = monthFilter?.value;
        state.notes = notes.filter((note) => !month || String(note.created_at).slice(0, 7) === month);
        timeline.innerHTML = state.notes.length
          ? state.notes.map((note, index) => `<article class="relative pl-8">
              <span class="absolute left-0 top-1.5 h-4 w-4 rounded-full border-4 border-white ${['bg-primary', 'bg-secondary', 'bg-accent', 'bg-purple-500'][index % 4]} shadow-sm"></span>
              <div class="rounded-lg border-l-4 border-primary bg-bg p-4 dark:bg-slate-900">
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span class="font-semibold">${escapeHtml(window.SIATMA_UI?.formatDate?.(note.created_at, 'short') || note.created_at)}</span>
                  <span class="text-text-muted">|</span><span class="text-text-muted">Kategori: ${escapeHtml(note.category)}</span>
                  <span class="text-text-muted">|</span><span class="text-text-muted">Guru: ${escapeHtml(note.author_name || '-')}</span>
                </div><p class="mt-2 text-sm leading-6">${escapeHtml(note.note)}</p>
              </div></article>`).join('')
          : '<p class="py-6 text-center text-sm text-slate-500">Belum ada catatan perkembangan pada periode ini.</p>';
      } catch (error) {
        errorState(error.message || 'Gagal memuat catatan perkembangan.');
      }
    }

    async function loadStudents() {
      studentFilter.disabled = true;
      studentFilter.innerHTML = '<option value="">Memuat siswa...</option>';
      try {
        state.students = await window.getStudents(classFilter.value);
        studentFilter.innerHTML = state.students.length
          ? state.students.map((student) => `<option value="${escapeHtml(student.id)}">${escapeHtml(student.name)} — ${escapeHtml(student.nis)}</option>`).join('')
          : '<option value="">Tidak ada siswa</option>';
        studentFilter.disabled = state.students.length === 0;
        await renderNotes();
      } catch (error) {
        errorState(error.message || 'Gagal memuat siswa.');
        studentFilter.innerHTML = '<option value="">Gagal memuat siswa</option>';
      }
    }

    try {
      state.classes = await window.getClasses();
      classFilter.innerHTML = state.classes.length
        ? state.classes.map((schoolClass) => `<option value="${escapeHtml(schoolClass.id)}">${escapeHtml(schoolClass.name)}</option>`).join('')
        : '<option value="">Belum ada kelas</option>';
      classFilter.disabled = state.classes.length === 0;
      if (monthFilter && !monthFilter.value) {
        const now = new Date();
        monthFilter.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      }
      if (state.classes.length) await loadStudents();
      else {
        studentFilter.disabled = true;
        timeline.innerHTML = '<p class="py-6 text-center text-sm text-slate-500">Belum ada data kelas.</p>';
      }
    } catch (error) {
      errorState(error.message || 'Gagal memuat data kelas.');
      toast(error.message || 'Gagal memuat data kelas.', 'error');
    }

    classFilter.addEventListener('change', loadStudents);
    studentFilter.addEventListener('change', renderNotes);
    monthFilter?.addEventListener('change', renderNotes);
    document.getElementById('show-developments')?.addEventListener('click', renderNotes);
    saveButton.addEventListener('click', async () => {
      const student = selectedStudent();
      const category = document.getElementById('note-category')?.value;
      const note = noteInput?.value.trim();
      if (!student) return toast('Pilih siswa terlebih dahulu.', 'error');
      if (!note) return toast('Catatan tidak boleh kosong.', 'error');

      saveButton.disabled = true;
      try {
        await window.createDevelopment({ student_id: student.id, category, note });
        noteInput.value = '';
        toast('Catatan perkembangan berhasil disimpan.');
        await renderNotes();
      } catch (error) {
        toast(error.message || 'Gagal menyimpan catatan.', 'error');
      } finally {
        saveButton.disabled = false;
      }
    });
  });
})(window, document);

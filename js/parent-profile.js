(function (window, document) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async function () {
    const escapeHtml = (value) => String(value ?? '-').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
    const setText = (id, value) => {
      const element = document.getElementById(id);
      if (element) element.textContent = value == null || value === '' ? '-' : String(value);
    };
    const nameElement = document.getElementById('child-name');
    const selector = document.getElementById('profile-child-select');
    try {
      const [students, classes] = await Promise.all([window.getStudents(), window.getClasses()]);
      if (!Array.isArray(students) || !students.length) {
        if (nameElement) nameElement.textContent = 'Data anak belum terhubung';
        return;
      }
      if (selector) {
        selector.innerHTML = students.map((student) =>
          `<option value="${escapeHtml(student.id)}">${escapeHtml(student.name)}</option>`
        ).join('');
        selector.hidden = students.length < 2;
        const requestedId = new URLSearchParams(window.location.search).get('student_id');
        if (requestedId && students.some((student) => String(student.id) === requestedId)) {
          selector.value = requestedId;
        }
      }
      const settings = await window.getSettings().catch((error) => {
        console.error('Gagal memuat identitas sekolah:', error);
        window.SIATMA_TOAST?.error('Gagal memuat identitas sekolah.');
        return null;
      });

      function renderStudent() {
        const student = students.find((item) => String(item.id) === selector?.value) || students[0];
        const schoolClass = classes.find((item) => String(item.id) === String(student.class_id));
        const initials = student.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase();
        setText('child-avatar', initials || '-');
        setText('child-name', student.name);
        setText('child-nis', `NIS ${student.nis || '-'}`);
        setText('child-class', `Kelas ${student.class_name || schoolClass?.name || '-'}`);
        setText('child-status', student.status || '-');
        setText('student-nis', student.nis);
        setText('student-nik', student.nik);
        setText('student-name', student.name);
        setText('student-nickname', student.nickname);
        setText('student-birth-place', student.birth_place);
        setText('student-birth-date', student.birth_date ? window.SIATMA_UI?.formatDate?.(student.birth_date, 'long') : '-');
        setText('student-gender', student.gender);
        setText('student-address', student.address);
        setText('parent-father', student.father_name);
        setText('parent-mother', student.mother_name);
        setText('parent-phone', student.parent_phone);
        setText('parent-email', student.parent_email);
        setText('parent-address', student.parent_address);
        setText('school-name', settings?.school_name);
        setText('school-year', student.academic_year);
        setText('class-teacher', schoolClass?.teacher_name);
      }

      selector?.addEventListener('change', renderStudent);
      renderStudent();
    } catch (error) {
      if (nameElement) nameElement.textContent = 'Gagal memuat data anak';
      window.SIATMA_TOAST?.error(error.message || 'Gagal memuat profil anak.');
    }
  });
})(window, document);

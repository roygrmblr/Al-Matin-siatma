(function (window) {
  'use strict';

  function initialize() {
    var classSelect = document.getElementById('kelas');
    var dateInput = document.getElementById('tanggal');
    var showButton = document.getElementById('show-attendance');
    var tbody = document.querySelector('tbody');
    var form = document.querySelector('form[action="#"]');
    var saveButton = form.querySelector('button[type="submit"]');
    var attendanceRows = [];
    var loadSequence = 0;
    var statuses = [
      { value: 'hadir', label: 'Hadir', classes: 'bg-green-100 text-green-700 peer-checked:ring-green-500' },
      { value: 'sakit', label: 'Sakit', classes: 'bg-yellow-100 text-yellow-700 peer-checked:ring-yellow-500' },
      { value: 'izin', label: 'Izin', classes: 'bg-blue-100 text-blue-700 peer-checked:ring-blue-500' },
      { value: 'alpa', label: 'Alpa', classes: 'bg-red-100 text-red-700 peer-checked:ring-red-500' }
    ];

    function localDate() {
      var today = new Date();
      return today.getFullYear() + '-' +
        String(today.getMonth() + 1).padStart(2, '0') + '-' +
        String(today.getDate()).padStart(2, '0');
    }

    function escapeHtml(value) {
      return String(value == null ? '' : value).replace(/&/g, '&amp;')
        .replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    function showMessage(message, isError) {
      tbody.innerHTML = '<tr><td colspan="4" class="px-6 py-8 text-center ' +
        (isError ? 'text-red-600' : 'text-text-muted') + '">' +
        escapeHtml(message) + '</td></tr>';
    }

    function renderAttendance() {
      if (!attendanceRows.length) {
        showMessage('Tidak ada siswa di kelas yang dipilih.');
        return;
      }

      tbody.innerHTML = attendanceRows.map(function (student, index) {
        var studentId = String(student.student_id);
        var selectedStatus = student.status || 'hadir';
        return '<tr class="hover:bg-slate-50 dark:hover:bg-slate-700">' +
          '<td class="px-6 py-5 text-text-muted dark:text-slate-400">' + (index + 1) + '</td>' +
          '<td class="px-6 py-5 text-text-muted dark:text-slate-400">' + escapeHtml(student.nis) + '</td>' +
          '<td class="px-6 py-5 font-medium">' + escapeHtml(student.name) + '</td>' +
          '<td class="px-6 py-5"><div class="flex flex-wrap gap-2">' +
          statuses.map(function (status) {
            var checked = selectedStatus === status.value;
            return '<label class="cursor-pointer"><input type="radio" name="status[' +
              escapeHtml(studentId) + ']" value="' + status.value + '"' +
              (checked ? ' checked' : '') +
              ' class="peer sr-only" /><span class="inline-flex rounded-full px-3 py-1 text-sm ring-0 peer-checked:ring-2 peer-checked:ring-offset-1 ' +
              status.classes + '">' + status.label + '</span></label>';
          }).join('') +
          '</div></td></tr>';
      }).join('');
    }

    async function loadAttendance() {
      var sequence = ++loadSequence;
      var classId = classSelect.value;
      if (!classId) {
        attendanceRows = [];
        showMessage('Pilih kelas untuk menampilkan absensi.');
        return;
      }

      showMessage('Memuat data absensi...');
      showButton.disabled = true;
      try {
        var response = await window.getAttendance(dateInput.value, classId);
        if (sequence !== loadSequence) return;
        if (!Array.isArray(response)) throw new Error('Respons data absensi tidak valid.');
        attendanceRows = response;
        renderAttendance();
      } catch (error) {
        if (sequence !== loadSequence) return;
        attendanceRows = [];
        showMessage(error.message, true);
        window.SIATMA_TOAST.error('Gagal memuat absensi: ' + error.message);
      } finally {
        if (sequence === loadSequence) showButton.disabled = false;
      }
    }

    async function loadClasses() {
      classSelect.innerHTML = '<option value="">Memuat kelas...</option>';
      classSelect.disabled = true;
      try {
        var classes = await window.getClasses();
        if (!Array.isArray(classes)) throw new Error('Respons daftar kelas tidak valid.');
        var currentUser = window.SIATMA_AUTH.getCurrentUser();
        if (currentUser && currentUser.role === 'guru') {
          classes = classes.filter(function (schoolClass) {
            return String(schoolClass.teacher_id) === String(currentUser.id);
          });
        }
        classSelect.innerHTML = '<option value="">Pilih kelas</option>' +
          classes.map(function (schoolClass) {
            return '<option value="' + escapeHtml(schoolClass.id) + '">' +
              escapeHtml(schoolClass.name) + '</option>';
          }).join('');

        var params = new URLSearchParams(window.location.search);
        var requestedClass = params.get('class_id') || params.get('kelas');
        var matchingClass = classes.find(function (schoolClass) {
          return String(schoolClass.id) === requestedClass || schoolClass.name === requestedClass;
        });
        if (matchingClass) classSelect.value = String(matchingClass.id);
        else if (classes.length) classSelect.value = String(classes[0].id);
        classSelect.disabled = classes.length === 0;
        if (!classes.length) {
          showMessage(currentUser && currentUser.role === 'guru'
            ? 'Belum ada kelas yang ditugaskan ke akun guru ini.'
            : 'Belum ada kelas. Tambahkan kelas terlebih dahulu.');
          return;
        }
        await loadAttendance();
      } catch (error) {
        classSelect.innerHTML = '<option value="">Gagal memuat kelas</option>';
        attendanceRows = [];
        showMessage(error.message, true);
        window.SIATMA_TOAST.error('Gagal memuat daftar kelas: ' + error.message);
      } finally {
        classSelect.disabled = classSelect.options.length < 2;
      }
    }

    dateInput.value = localDate();
    showButton.addEventListener('click', loadAttendance);
    classSelect.addEventListener('change', loadAttendance);
    dateInput.addEventListener('change', loadAttendance);
    document.getElementById('set-all-present').addEventListener('click', function () {
      document.querySelectorAll('input[type="radio"][value="hadir"]').forEach(function (radio) {
        radio.checked = true;
      });
      window.SIATMA_TOAST.info('Semua siswa ditandai Hadir');
    });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!attendanceRows.length || !classSelect.value) {
        window.SIATMA_TOAST.error('Tidak ada data absensi untuk disimpan.');
        return;
      }

      var records = attendanceRows.map(function (student) {
        var selected = form.querySelector('input[name="status[' + student.student_id + ']"]:checked');
        return selected ? { student_id: student.student_id, status: selected.value } : null;
      }).filter(Boolean);

      if (!records.length) {
        window.SIATMA_TOAST.error('Pilih status absensi untuk siswa terlebih dahulu.');
        return;
      }

      saveButton.disabled = true;
      try {
        await window.saveAttendance({
          date: dateInput.value,
          class_id: Number(classSelect.value),
          records: records
        });
        window.SIATMA_TOAST.success('Absensi berhasil disimpan.');
        await loadAttendance();
      } catch (error) {
        window.SIATMA_TOAST.error('Gagal menyimpan absensi: ' + error.message);
      } finally {
        saveButton.disabled = false;
      }
    });

    loadClasses();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
})(window);

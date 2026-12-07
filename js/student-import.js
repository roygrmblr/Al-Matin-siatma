(function (window, document) {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    const fileInput = document.getElementById('excel-file');
    const selectedFile = document.getElementById('selected-file');
    const preview = document.getElementById('import-preview');
    const previewBody = document.getElementById('import-preview-body');
    const summary = document.getElementById('validation-summary');
    const importButton = document.getElementById('import-button');
    const status = document.getElementById('import-data-status');
    if (!fileInput || !previewBody || !importButton) return;
    fileInput.disabled = true;

    let rows = [];
    let validRows = [];
    let existingNis = new Set();
    let classByName = new Map();
    let dataReady = false;
    let counts = { valid: 0, duplicate: 0, incomplete: 0 };

    const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
    })[character]);
    const toast = (type, message) => window.SIATMA_TOAST?.[type]?.(message);

    function normalizeRow(row) {
      const normalized = {};
      Object.keys(row).forEach((key) => {
        normalized[key.toLowerCase().replace(/[^a-z0-9]/g, '')] = row[key];
      });
      return {
        nis: String(normalized.nis || '').trim(),
        nik: String(normalized.nik || '').trim(),
        name: String(normalized.nama || normalized.namalengkap || normalized.namasiswa || '').trim(),
        className: String(normalized.kelas || '').trim(),
        gender: String(normalized.jeniskelamin || '').trim(),
        academicYear: String(normalized.tahunajaran || '').trim(),
        fatherName: String(normalized.namaayah || '').trim(),
        motherName: String(normalized.namaibu || '').trim(),
        parentPhone: String(normalized.nomorhp || normalized.telepon || '').trim(),
        parentEmail: String(normalized.email || '').trim(),
      };
    }

    function validateRows(importRows) {
      counts = { valid: 0, duplicate: 0, incomplete: 0 };
      validRows = [];
      const seenNis = new Set();
      rows = importRows.map(normalizeRow).map((student) => {
        let result = { student, status: 'valid' };
        const classId = student.className ? classByName.get(student.className.toLocaleLowerCase()) : null;
        if (!student.nis || !student.name || !/^\d{16}$/.test(student.nik) || (student.className && !classId)) {
          result.status = 'incomplete';
        } else if (existingNis.has(student.nis) || seenNis.has(student.nis)) {
          result.status = 'duplicate';
        } else {
          result.student.classId = classId || null;
          validRows.push(result.student);
        }
        if (student.nis) seenNis.add(student.nis);
        counts[result.status] += 1;
        return result;
      });

      const badge = {
        valid: ['Valid', 'bg-green-100 text-green-700'],
        duplicate: ['Duplikat', 'bg-yellow-100 text-yellow-700'],
        incomplete: ['Tidak Lengkap / Kelas Tidak Dikenal', 'bg-red-100 text-red-700'],
      };
      previewBody.innerHTML = rows.map(({ student, status: rowStatus }) => {
        const [label, classes] = badge[rowStatus];
        return `<tr><td class="px-4 py-3">${escapeHtml(student.nis || '-')}</td><td class="px-4 py-3 font-medium">${escapeHtml(student.name || '-')}</td><td class="px-4 py-3">${escapeHtml(student.className || '-')}</td><td class="px-4 py-3"><span class="rounded-full px-2 py-1 text-xs ${classes}">${label}</span></td></tr>`;
      }).join('');
      document.getElementById('valid-count').textContent = String(counts.valid);
      document.getElementById('duplicate-count').textContent = String(counts.duplicate);
      document.getElementById('incomplete-count').textContent = String(counts.incomplete);
      preview.classList.remove('hidden');
      summary.classList.remove('hidden');
      importButton.disabled = !dataReady || validRows.length === 0;
    }

    function resetPreview() {
      rows = [];
      validRows = [];
      counts = { valid: 0, duplicate: 0, incomplete: 0 };
      previewBody.innerHTML = '';
      preview.classList.add('hidden');
      summary.classList.add('hidden');
      importButton.disabled = true;
      importButton.textContent = 'Import Data';
      selectedFile?.classList.add('hidden');
    }

    async function loadReferenceData() {
      fileInput.disabled = true;
      try {
        const [students, classes] = await Promise.all([window.getStudents(), window.getClasses()]);
        existingNis = new Set(students.map((student) => String(student.nis)));
        classByName = new Map(classes.map((schoolClass) => [
          String(schoolClass.name).trim().toLocaleLowerCase(),
          schoolClass.id,
        ]));
        dataReady = true;
        fileInput.disabled = false;
        status.textContent = `${students.length} siswa dan ${classes.length} kelas siap digunakan.`;
        importButton.disabled = validRows.length === 0;
      } catch (error) {
        status.textContent = error.message || 'Gagal memuat data referensi.';
        status.classList.add('text-red-600');
        toast('error', status.textContent);
      }
    }

    fileInput.addEventListener('change', function (event) {
      const file = event.target.files?.[0];
      if (!file) return;
      resetPreview();
      if (!/\.xlsx?$/i.test(file.name)) {
        toast('error', 'Pilih file dengan format .xlsx atau .xls');
        fileInput.value = '';
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast('error', 'Ukuran file maksimal 5MB');
        fileInput.value = '';
        return;
      }
      selectedFile.textContent = `${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`;
      selectedFile.classList.remove('hidden');
      const reader = new FileReader();
      reader.onload = function (loadEvent) {
        try {
          const workbook = window.XLSX.read(loadEvent.target.result, { type: 'array' });
          const sheet = workbook.Sheets[workbook.SheetNames[0]];
          validateRows(window.XLSX.utils.sheet_to_json(sheet, { defval: '' }));
        } catch (error) {
          toast('error', 'File Excel tidak dapat dibaca.');
          importButton.disabled = true;
        }
      };
      reader.onerror = function () {
        toast('error', 'Gagal membaca file Excel.');
        importButton.disabled = true;
      };
      reader.readAsArrayBuffer(file);
    });

    importButton.addEventListener('click', async function () {
      if (importButton.disabled || !dataReady || !validRows.length) return;
      importButton.disabled = true;
      importButton.textContent = 'Mengimpor...';
      let imported = 0;
      const pendingRows = validRows.slice();
      for (const student of pendingRows) {
        try {
          await window.createStudent({
            nis: student.nis,
            nik: student.nik,
            name: student.name,
            class_id: student.classId,
            gender: student.gender || null,
            academic_year: student.academicYear || null,
            father_name: student.fatherName || null,
            mother_name: student.motherName || null,
            parent_phone: student.parentPhone || null,
            parent_email: student.parentEmail || null,
            status: 'Aktif',
          });
          imported += 1;
          existingNis.add(student.nis);
        } catch (error) {
          validRows = pendingRows.slice(imported);
          importButton.textContent = 'Coba Lagi';
          importButton.disabled = validRows.length === 0;
          status.textContent = `${imported} siswa berhasil diimpor; gagal pada NIS ${student.nis}: ${error.message}`;
          status.classList.add('text-red-600');
          toast('error', status.textContent);
          return;
        }
        importButton.textContent = `Mengimpor ${imported}/${pendingRows.length}...`;
      }
      validRows = [];
      status.textContent = `${imported} siswa berhasil disimpan ke database.`;
      status.classList.remove('text-red-600');
      toast('success', status.textContent);
      window.setTimeout(() => { window.location.href = 'data-siswa.html'; }, 700);
    });

    loadReferenceData();
  });
})(window, document);

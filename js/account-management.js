(function (window) {
  'use strict';

  function initialize() {
    var currentUser = window.SIATMA_AUTH.requireAuth('admin');
    if (!currentUser) return;

    var tbody = document.getElementById('accounts-table-body');
    var searchInput = document.getElementById('account-search');
    var modal = document.getElementById('edit-account-modal');
    var form = document.getElementById('edit-account-form');
    var createModal = document.getElementById('create-account-modal');
    var createForm = document.getElementById('create-account-form');
    var createRoleSelect = document.getElementById('create-account-role');
    var createStudentField = document.getElementById('create-parent-student-field');
    var createStudentSelect = document.getElementById('create-account-student');
    var editStudentField = document.getElementById('edit-parent-student-field');
    var editStudentSelect = document.getElementById('edit-account-student');
    var nameInput = document.getElementById('edit-name');
    var roleSelect = document.getElementById('edit-role');
    var submitButton = form.querySelector('button[type="submit"]');
    var users = [];
    var students = [];
    var editingUserId = null;

    function escapeHtml(value) {
      return String(value == null ? '' : value).replace(/&/g, '&amp;')
        .replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    function roleLabel(role) {
      return { admin: 'Admin', guru: 'Guru', orangtua: 'Orang Tua' }[role] || role || '-';
    }

    function populateStudentOptions(select, selectedStudentId, emptyLabel) {
      select.innerHTML = '<option value="">' + emptyLabel + '</option>' + students.map(function (student) {
        var label = student.name + ' - ' + (student.class_name || 'Tanpa kelas');
        return '<option value="' + escapeHtml(student.id) + '">' + escapeHtml(label) + '</option>';
      }).join('');
      select.value = selectedStudentId == null ? '' : String(selectedStudentId);
    }

    function toggleParentStudentField(role, field) {
      field.classList.toggle('hidden', role !== 'orangtua');
    }

    function renderTable() {
      var query = searchInput.value.trim().toLocaleLowerCase();
      // Filter akun yang sudah dimuat dari API berdasarkan identitas utama, email, dan role.
      var filteredUsers = users.filter(function (user) {
        var searchableText = [user.id, user.name, user.email, roleLabel(user.role)]
          .map(function (value) { return String(value == null ? '' : value); })
          .join(' ')
          .toLocaleLowerCase();
        return !query || searchableText.includes(query);
      });

      if (!filteredUsers.length) {
        var emptyMessage = users.length
          ? 'Tidak ada akun yang cocok dengan pencarian.'
          : 'Belum ada akun.';
        tbody.innerHTML = '<tr><td colspan="6" class="px-6 py-8 text-center text-text-muted dark:text-slate-400">' + emptyMessage + '</td></tr>';
        return;
      }

      tbody.innerHTML = filteredUsers.map(function (user, index) {
        var badgeClass = user.role === 'admin'
          ? 'bg-primary/10 text-primary'
          : user.role === 'guru'
            ? 'bg-secondary/10 text-secondary'
            : 'bg-accent/10 text-accent';
        var isCurrentUser = String(user.id) === String(currentUser.id);
        return '<tr class="hover:bg-slate-50 dark:hover:bg-slate-700">' +
          '<td class="whitespace-nowrap px-4 py-4 text-text-muted dark:text-slate-400">' + (index + 1) + '</td>' +
          '<td class="whitespace-nowrap px-4 py-4">' + escapeHtml(user.id) + '</td>' +
          '<td class="px-4 py-4 font-medium">' + escapeHtml(user.name) + '</td>' +
          '<td class="px-4 py-4">' + escapeHtml(user.email) + '</td>' +
          '<td class="px-4 py-4"><span class="inline-flex rounded-full px-2.5 py-1 text-xs font-medium ' +
          badgeClass + '">' + escapeHtml(roleLabel(user.role)) + '</span></td>' +
          '<td class="px-4 py-4"><div class="flex justify-center gap-2">' +
          '<button type="button" data-edit-user="' + escapeHtml(user.id) +
          '" class="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium transition hover:border-primary hover:text-primary dark:border-slate-600">Edit</button>' +
          '<button type="button" data-delete-user="' + escapeHtml(user.id) + '"' +
          (isCurrentUser ? ' disabled title="Akun yang sedang digunakan tidak dapat dihapus"' : '') +
          ' class="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900 dark:hover:bg-red-900/20">Hapus</button>' +
          '</div></td></tr>';
      }).join('');
    }

    function showModal() {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    function closeModal() {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
      form.reset();
      editingUserId = null;
      roleSelect.disabled = false;
    }

    function showCreateModal() {
      createModal.classList.remove('hidden');
      createModal.classList.add('flex');
      document.getElementById('create-account-name').focus();
    }

    function closeCreateModal() {
      createModal.classList.add('hidden');
      createModal.classList.remove('flex');
      createForm.reset();
      toggleParentStudentField(createRoleSelect.value, createStudentField);
    }

    async function loadUsers() {
      tbody.innerHTML = '<tr><td colspan="6" class="px-6 py-8 text-center text-text-muted dark:text-slate-400">Memuat daftar akun...</td></tr>';
      try {
        var response = await window.getUsers();
        if (!Array.isArray(response)) throw new Error('Respons daftar akun tidak valid.');
        users = response;
        renderTable();
      } catch (error) {
        tbody.innerHTML = '<tr><td colspan="6" class="px-6 py-8 text-center text-red-600" role="alert">' +
          escapeHtml(error.message) + '</td></tr>';
        window.SIATMA_TOAST.error('Gagal memuat akun: ' + error.message);
      }
    }

    async function loadStudents() {
      createStudentSelect.disabled = true;
      editStudentSelect.disabled = true;
      createStudentSelect.innerHTML = '<option value="">Memuat daftar siswa...</option>';
      editStudentSelect.innerHTML = '<option value="">Memuat daftar siswa...</option>';
      try {
        var response = await window.getStudents();
        if (!Array.isArray(response)) throw new Error('Respons daftar siswa tidak valid.');
        students = response;
        populateStudentOptions(createStudentSelect, createStudentSelect.value, 'Tidak dihubungkan');
        createStudentSelect.disabled = false;
        var editingUser = users.find(function (user) {
          return String(user.id) === String(editingUserId);
        });
        populateStudentOptions(editStudentSelect, editingUser && editingUser.student_id, 'Tidak mengubah relasi');
        editStudentSelect.disabled = false;
      } catch (error) {
        createStudentSelect.innerHTML = '<option value="">Daftar siswa gagal dimuat</option>';
        editStudentSelect.innerHTML = '<option value="">Daftar siswa gagal dimuat</option>';
        window.SIATMA_TOAST.error('Gagal memuat pilihan siswa: ' + error.message);
      }
    }

    createRoleSelect.addEventListener('change', function () {
      toggleParentStudentField(createRoleSelect.value, createStudentField);
    });
    searchInput.addEventListener('input', renderTable);
    roleSelect.addEventListener('change', function () {
      toggleParentStudentField(roleSelect.value, editStudentField);
    });
    document.getElementById('close-edit-modal').addEventListener('click', closeModal);
    document.getElementById('cancel-edit-modal').addEventListener('click', closeModal);
    document.getElementById('close-create-account-modal').addEventListener('click', closeCreateModal);
    document.getElementById('cancel-create-account-modal').addEventListener('click', closeCreateModal);
    document.getElementById('open-create-account-modal').addEventListener('click', function () {
      toggleParentStudentField(createRoleSelect.value, createStudentField);
      showCreateModal();
    });
    createModal.addEventListener('click', function (event) {
      if (event.target === createModal) closeCreateModal();
    });
    modal.addEventListener('click', function (event) {
      if (event.target === modal) closeModal();
    });

    createForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      var createButton = createForm.querySelector('button[type="submit"]');
      createButton.disabled = true;
      try {
        await window.createUser({
          name: document.getElementById('create-account-name').value.trim(),
          email: document.getElementById('create-account-email').value.trim(),
          password: document.getElementById('create-account-password').value,
          role: createRoleSelect.value,
          student_id: createRoleSelect.value === 'orangtua' && createStudentSelect.value
            ? createStudentSelect.value
            : null
        });
        closeCreateModal();
        window.SIATMA_TOAST.success('Akun berhasil ditambahkan.');
        await loadUsers();
      } catch (error) {
        window.SIATMA_TOAST.error('Gagal menambahkan akun: ' + error.message);
      } finally {
        createButton.disabled = false;
      }
    });

    tbody.addEventListener('click', async function (event) {
      var button = event.target.closest('button[data-edit-user], button[data-delete-user]');
      if (!button || button.disabled) return;

      var user = users.find(function (item) {
        return String(item.id) === button.dataset.editUser ||
          String(item.id) === button.dataset.deleteUser;
      });
      if (!user) return;

      if (button.hasAttribute('data-edit-user')) {
        editingUserId = user.id;
        nameInput.value = user.name;
        roleSelect.value = user.role;
        populateStudentOptions(editStudentSelect, user.student_id, 'Tidak mengubah relasi');
        toggleParentStudentField(roleSelect.value, editStudentField);
        roleSelect.disabled = String(user.id) === String(currentUser.id);
        showModal();
        nameInput.focus();
        return;
      }

      if (!window.confirm('Hapus akun ' + user.name + ' (' + user.email + ')?')) return;
      button.disabled = true;
      try {
        await window.deleteUser(user.id);
        window.SIATMA_TOAST.success('Akun berhasil dihapus.');
        await loadUsers();
      } catch (error) {
        button.disabled = false;
        window.SIATMA_TOAST.error('Gagal menghapus akun: ' + error.message);
      }
    });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (editingUserId === null) return;
      var name = nameInput.value.trim();
      if (!name) {
        window.SIATMA_TOAST.error('Nama wajib diisi.');
        return;
      }

      submitButton.disabled = true;
      try {
        await window.updateUser(editingUserId, {
          name: name,
          role: roleSelect.value,
          student_id: roleSelect.value === 'orangtua' && editStudentSelect.value
            ? editStudentSelect.value
            : null
        });
        if (String(editingUserId) === String(currentUser.id)) {
          currentUser.name = name;
          currentUser.nama = name;
          try {
            window.localStorage.setItem('siatma_user', JSON.stringify(currentUser));
          } catch (storageError) {
            window.SIATMA_TOAST.error('Nama akun diperbarui, tetapi sesi lokal tidak dapat diperbarui.');
            console.error('Gagal memperbarui profil lokal:', storageError);
          }
        }
        window.SIATMA_TOAST.success('Akun berhasil diperbarui.');
        closeModal();
        await loadUsers();
      } catch (error) {
        window.SIATMA_TOAST.error('Gagal memperbarui akun: ' + error.message);
      } finally {
        submitButton.disabled = false;
      }
    });

    loadUsers();
    loadStudents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
})(window);

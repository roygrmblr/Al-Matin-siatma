(function (window, document) {
  'use strict';

  function initialize() {
    var currentUser = window.SIATMA_AUTH && window.SIATMA_AUTH.getCurrentUser
      ? window.SIATMA_AUTH.getCurrentUser()
      : null;
    var schoolForm = document.getElementById('school-settings-form');
    var passwordForm = document.getElementById('password-form');

    if (schoolForm) {
      var schoolSection = document.getElementById('school-settings-section');
      if (!currentUser || currentUser.role !== 'admin') {
        if (schoolSection) schoolSection.hidden = true;
      } else {
        loadSchoolSettings(schoolForm);
        schoolForm.addEventListener('submit', saveSchoolSettings);
      }
    }

    if (passwordForm) passwordForm.addEventListener('submit', changePassword);
  }

  async function loadSchoolSettings(form) {
    try {
      var settings = await window.getSettings();
      form.querySelector('[name="school_name"]').value = settings.school_name || '';
      form.querySelector('[name="school_address"]').value = settings.school_address || '';
      form.querySelector('[name="principal_name"]').value = settings.principal_name || '';
    } catch (error) {
      window.SIATMA_TOAST.error('Gagal memuat profil sekolah: ' + error.message);
    }
  }

  async function saveSchoolSettings(event) {
    event.preventDefault();
    var form = event.currentTarget;
    var button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await window.saveSettings({
        school_name: form.querySelector('[name="school_name"]').value.trim(),
        school_address: form.querySelector('[name="school_address"]').value.trim(),
        principal_name: form.querySelector('[name="principal_name"]').value.trim()
      });
      window.SIATMA_TOAST.success('Profil sekolah berhasil disimpan.');
    } catch (error) {
      window.SIATMA_TOAST.error('Gagal menyimpan profil sekolah: ' + error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    var form = event.currentTarget;
    var oldPassword = form.querySelector('#old-password').value;
    var newPassword = form.querySelector('#new-password').value;
    var confirmation = form.querySelector('#confirm-password').value;
    var button = form.querySelector('button[type="submit"]');

    if (!oldPassword || !newPassword || !confirmation) {
      window.SIATMA_TOAST.error('Semua kolom password wajib diisi.');
      return;
    }
    if (newPassword.length < 8) {
      window.SIATMA_TOAST.error('Password baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmation) {
      window.SIATMA_TOAST.error('Konfirmasi password baru tidak cocok.');
      return;
    }

    button.disabled = true;
    try {
      await window.changeOwnPassword({
        oldPassword: oldPassword,
        newPassword: newPassword
      });
      form.reset();
      window.SIATMA_TOAST.success('Password berhasil diubah.');
    } catch (error) {
      window.SIATMA_TOAST.error('Gagal mengubah password: ' + error.message);
    } finally {
      button.disabled = false;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
})(window, document);

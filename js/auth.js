(function (window) {
  'use strict';

  // Kunci sesi di storage browser dan tujuan dashboard tiap role.
  var STORAGE_KEY = 'siatma_user';
  var REDIRECT_PATHS = {
    admin: 'admin/dashboard.html',
    guru: 'guru/dashboard.html',
    orangtua: 'orangtua/dashboard.html',
  };

  function getRedirectPath(role) {
    return REDIRECT_PATHS[role] || 'index.html';
  }

  function getPagePrefix() {
    var path = window.location.pathname.replace(/\\/g, '/');
    // Halaman role berada satu folder di bawah root, jadi butuh ../ saat mengarah balik ke login atau dashboard.
    return /\/(admin|guru|orangtua)\//.test(path) ? '../' : '';
  }

  function redirectTo(path) {
    window.location.href = getPagePrefix() + path;
  }

  // Login melalui backend dan simpan hanya identitas publik pengguna, bukan kredensialnya.
  async function login(email, password) {
    try {
      var response = await window.login(email, password);
      var storedUser = {
        id: response.user.id,
        name: response.user.name,
        nama: response.user.name,
        role: response.user.role,
        email: response.user.email
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(storedUser));
      window.sessionStorage.removeItem(STORAGE_KEY);
      return { success: true, role: storedUser.role, user: storedUser };
    } catch (error) {
      window.localStorage.removeItem('siatma_token');
      var message = error.name === 'QuotaExceededError'
        ? 'Penyimpanan browser penuh. Hapus data lama atau gunakan mode incognito.'
        : error.message || 'Login gagal. Silakan coba lagi.';
      return { success: false, message: message };
    }
  }

  function logout() {
    window.localStorage.removeItem('siatma_token');
    window.localStorage.removeItem(STORAGE_KEY);
    window.sessionStorage.removeItem(STORAGE_KEY);
    window.location.href = getPagePrefix() + 'index.html';
  }

  function getCurrentUser() {
    if (!window.localStorage.getItem('siatma_token')) return null;
    var storedUser = window.localStorage.getItem(STORAGE_KEY);
    if (!storedUser) return null;

    try {
      return JSON.parse(storedUser);
    } catch (error) {
      window.localStorage.removeItem('siatma_token');
      window.localStorage.removeItem(STORAGE_KEY);
      window.sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
  }

  function isLoggedIn() {
    return getCurrentUser() !== null;
  }

  function requireAuth(role) {
    // Alurnya: ambil user, cek halaman login dan role, lalu izinkan akses atau arahkan ke halaman yang sesuai.
    var user = getCurrentUser();
    var currentPath = window.location.pathname;
    var isLoginPage = /\/index\.html$/.test(currentPath) || /\/$/.test(currentPath);

    if (!user) {
      // Di halaman login jangan redirect lagi agar pemeriksaan ini tidak membuat redirect loop.
      if (!isLoginPage) {
        window.location.href = getPagePrefix() + 'index.html';
      }
      return null;
    }

    if (isLoginPage) {
      return user;
    }

    if (role && user.role !== role) {
      redirectTo(getRedirectPath(user.role));
      return null;
    }

    return user;
  }

  function validateParentAccess(userId, requestedClassId) {
    return !!(window.SIATMA && window.SIATMA.validateParentAccess &&
      window.SIATMA.validateParentAccess(userId, requestedClassId));
  }

  function showLoginError(message) {
    var errorElement = document.getElementById('loginError');

    if (errorElement) {
      errorElement.textContent = message || '';
      errorElement.classList.toggle('hidden', !message);
      if (message) {
        var passwordInput = document.getElementById('password');
        if (passwordInput) passwordInput.focus();
      }
      if (window.SIATMA_TOAST) {
        if (message) window.SIATMA_TOAST.error(message);
      }
    }
  }

  // Validasi input, panggil login backend, lalu arahkan pengguna sesuai role setelah sukses.
  async function handleLoginForm(event) {
    event.preventDefault();

    var form = event.currentTarget;
    var errorElement = document.getElementById('loginError');
    if (errorElement) {
      errorElement.textContent = '';
      errorElement.classList.add('hidden');
    }
    var email = form.elements.email.value.trim();
    var password = form.elements.password.value;
    if (!email) {
      showLoginError('Email wajib diisi.');
      return;
    }
    if (!password) {
      showLoginError('Password wajib diisi.');
      return;
    }

    var submitButton = form.querySelector('button[type="submit"]');
    if (submitButton) submitButton.disabled = true;
    try {
      var result = await login(email, password);
      if (!result.success) {
        showLoginError(result.message);
        return result;
      }

      if (window.SIATMA_TOAST) {
        window.SIATMA_TOAST.success('Login berhasil. Selamat datang!');
      }
      window.location.href = getRedirectPath(result.role);
      return result;
    } catch (error) {
      showLoginError(error.message || 'Login gagal. Silakan coba kembali.');
      return null;
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  }

  window.SIATMA_AUTH = {
    login: login,
    logout: logout,
    getCurrentUser: getCurrentUser,
    isLoggedIn: isLoggedIn,
    requireAuth: requireAuth,
    validateParentAccess: validateParentAccess,
    getRedirectPath: getRedirectPath,
    handleLoginForm: handleLoginForm,
  };

  document.addEventListener('DOMContentLoaded', function () {
    var loginForm = document.getElementById('loginForm');
    if (loginForm) {
      loginForm.addEventListener('submit', handleLoginForm);
    }
  });
})(window);

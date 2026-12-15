(function (window) {
  'use strict';

  function initNetworkStatus() {
    if (window.SIATMA_NETWORK_STATUS_INITIALIZED) return;
    window.SIATMA_NETWORK_STATUS_INITIALIZED = true;

    window.addEventListener('offline', function () {
      window.SIATMA_TOAST?.warning('Koneksi internet terputus. Beberapa fitur mungkin tidak tersedia.');
    });
    window.addEventListener('online', function () {
      window.SIATMA_TOAST?.success('Koneksi internet kembali pulih.');
    });
  }

  if (window.document.readyState === 'loading') {
    window.document.addEventListener('DOMContentLoaded', initNetworkStatus);
  } else {
    initNetworkStatus();
  }

  const LOCAL_HOSTS = ['localhost', '127.0.0.1'];
  let resolvedApiBaseUrl = null;
  let apiBaseRequest = null;
  let authRedirectPending = false;

  function normalizeApiBaseUrl(value) {
    let url;
    try {
      url = new URL(value);
    } catch (error) {
      throw new Error('URL backend tidak valid. Konfigurasikan alamat API yang berakhiran /api.');
    }

    if (!['http:', 'https:'].includes(url.protocol) ||
        !url.pathname.replace(/\/+$/, '').endsWith('/api')) {
      throw new Error('URL backend tidak valid. Konfigurasikan alamat API yang berakhiran /api.');
    }
    return url.toString().replace(/\/+$/, '');
  }

  async function getApiBaseUrl() {
    if (resolvedApiBaseUrl) return resolvedApiBaseUrl;

    const configuredUrl = window.SIATMA_API_BASE_URL;
    if (typeof configuredUrl === 'string' && configuredUrl.trim()) {
      resolvedApiBaseUrl = normalizeApiBaseUrl(configuredUrl.trim());
      return resolvedApiBaseUrl;
    }

    if (LOCAL_HOSTS.includes(window.location.hostname)) {
      resolvedApiBaseUrl = normalizeApiBaseUrl(
        window.location.protocol + '//' + window.location.hostname + ':5000/api'
      );
      return resolvedApiBaseUrl;
    }

    if (!apiBaseRequest) {
      apiBaseRequest = window.fetch('/api/config', { cache: 'no-store' })
        .then(readResponse)
        .then(function (config) {
          if (!config || typeof config.apiBaseUrl !== 'string' || !config.apiBaseUrl.trim()) {
            throw new Error('Konfigurasi URL backend tidak tersedia.');
          }
          resolvedApiBaseUrl = normalizeApiBaseUrl(config.apiBaseUrl.trim());
          return resolvedApiBaseUrl;
        })
        .catch(function (error) {
          apiBaseRequest = null;
          if (error instanceof TypeError) {
            throw new Error('Tidak dapat memuat konfigurasi backend dari hosting.');
          }
          throw error;
        });
    }
    return await apiBaseRequest;
  }

  // Biar setiap request terautentikasi otomatis membawa JWT yang tersimpan di browser.
  async function fetchWithAuth(endpoint, options) {
    const requestOptions = Object.assign({}, options || {});
    const headers = new Headers(requestOptions.headers || {});
    const token = window.localStorage.getItem('siatma_token');
    const apiBaseUrl = await getApiBaseUrl();

    if (token) headers.set('Authorization', 'Bearer ' + token);
    requestOptions.headers = headers;

    try {
      const response = await window.fetch(apiBaseUrl + endpoint, requestOptions);
      if (response.status === 401) {
        window.localStorage.removeItem('siatma_token');
        window.localStorage.removeItem('siatma_user');
        window.sessionStorage.removeItem('siatma_user');
        if (!authRedirectPending) {
          authRedirectPending = true;
          if (window.SIATMA_TOAST) {
            window.SIATMA_TOAST.error('Sesi berakhir. Silakan masuk kembali.');
          }
          const path = window.location.pathname.replace(/\\/g, '/');
          if (!/\/index\.html$/.test(path) && !/\/$/.test(path)) {
            window.setTimeout(function () {
              window.location.href = /\/(admin|guru|orangtua)\//.test(path)
                ? '../index.html'
                : 'index.html';
            }, 900);
          }
        }
      }
      return response;
    } catch (error) {
      if (error instanceof TypeError) {
        if (window.navigator.onLine === false) {
          throw new Error('Koneksi internet terputus. Beberapa fitur mungkin tidak tersedia.');
        }
        throw new Error('Tidak dapat terhubung ke server. Pastikan backend berjalan.');
      }
      throw error;
    }
  }

  // Baca JSON dari server dan ubah respons gagal jadi pesan yang enak ditampilkan.
  async function readResponse(response) {
    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error('Respons server tidak valid.');
    }

    if (!response.ok) {
      const message = data && data.message ? data.message : 'Permintaan gagal (' + response.status + ').';
      const apiError = new Error(message);
      apiError.status = response.status;
      throw apiError;
    }

    return data;
  }

  // Ambil peringkat berdasarkan kategori, kelas, dan periode yang dipilih.
  async function getRankings(categoryId, classId, period) {
    const query = new URLSearchParams({
      category_id: String(categoryId),
      class_id: String(classId),
      period: String(period)
    });

    const response = await fetchWithAuth('/assessments/rankings?' + query.toString());
    const data = await readResponse(response);
    return data;
  }

  async function getStudentAssessments(studentId) {
    const response = await fetchWithAuth('/assessments/student/' + encodeURIComponent(studentId));
    return await readResponse(response);
  }

  async function saveStudentAssessments(studentId, assessment) {
    const response = await fetchWithAuth('/assessments/student/' + encodeURIComponent(studentId), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(assessment)
    });
    return await readResponse(response);
  }

  async function getDevelopments(studentId) {
    const query = new URLSearchParams({ student_id: String(studentId) });
    const response = await fetchWithAuth('/developments?' + query.toString());
    return await readResponse(response);
  }

  async function createDevelopment(development) {
    const response = await fetchWithAuth('/developments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(development)
    });
    return await readResponse(response);
  }

  // Login ke backend, lalu simpan JWT dan profil user supaya bisa dipakai halaman lain.
  async function login(email, password) {
    try {
      const apiBaseUrl = await getApiBaseUrl();
      const response = await window.fetch(apiBaseUrl + '/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, password: password })
      });
      const data = await readResponse(response);
      if (!data.token || !data.user) {
        throw new Error('Respons login tidak berisi token atau data pengguna.');
      }

      const user = {
        id: data.user.id,
        name: data.user.name,
        email: data.user.email,
        role: data.user.role
      };
      window.localStorage.setItem('siatma_token', data.token);
      window.localStorage.setItem('siatma_user', JSON.stringify(user));
      return Object.assign({}, data, { user: user });
    } catch (error) {
      if (error.name === 'QuotaExceededError') {
        throw new Error('Penyimpanan browser penuh. Hapus data lama atau gunakan mode incognito.');
      }
      throw error;
    }
  }

  // Ambil data siswa dari backend buat mencari kelas anak akun orang tua.
  async function getStudents(classId) {
    const query = classId ? '?class_id=' + encodeURIComponent(classId) : '';
    const response = await fetchWithAuth('/students' + query);
    return await readResponse(response);
  }

  async function getStudent(id) {
    const response = await fetchWithAuth('/students/' + encodeURIComponent(id));
    return await readResponse(response);
  }

  // Simpan siswa beserta data profil melalui endpoint backend.
  async function createStudent(student) {
    const response = await fetchWithAuth('/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(student)
    });
    return await readResponse(response);
  }

  async function updateStudent(id, student) {
    const response = await fetchWithAuth('/students/' + encodeURIComponent(id), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(student)
    });
    return await readResponse(response);
  }

  async function deleteStudent(id) {
    const response = await fetchWithAuth('/students/' + encodeURIComponent(id), {
      method: 'DELETE'
    });
    return await readResponse(response);
  }

  // Ambil master kelas untuk dropdown dan halaman daftar kelas.
  async function getClasses() {
    const response = await fetchWithAuth('/classes');
    return await readResponse(response);
  }

  // Tambahkan kelas baru ke database.
  async function createClass(schoolClass) {
    const response = await fetchWithAuth('/classes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(schoolClass)
    });
    return await readResponse(response);
  }

  async function updateClass(id, schoolClass) {
    const response = await fetchWithAuth('/classes/' + encodeURIComponent(id), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(schoolClass)
    });
    return await readResponse(response);
  }

  async function deleteClass(id) {
    const response = await fetchWithAuth('/classes/' + encodeURIComponent(id), {
      method: 'DELETE'
    });
    return await readResponse(response);
  }

  // Ambil seluruh akun guru beserta profil tambahannya.
  async function getTeachers() {
    const response = await fetchWithAuth('/teachers');
    return await readResponse(response);
  }

  // Buat akun role guru dan profil guru melalui backend.
  async function createTeacher(teacher) {
    const response = await fetchWithAuth('/teachers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(teacher)
    });
    return await readResponse(response);
  }

  async function updateTeacher(id, teacher) {
    const response = await fetchWithAuth('/teachers/' + encodeURIComponent(id), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(teacher)
    });
    return await readResponse(response);
  }

  async function deleteTeacher(id) {
    const response = await fetchWithAuth('/teachers/' + encodeURIComponent(id), {
      method: 'DELETE'
    });
    return await readResponse(response);
  }

  async function getAttendance(date, classId) {
    const query = new URLSearchParams({ date: date, class_id: String(classId) });
    const response = await fetchWithAuth('/attendance?' + query.toString());
    return await readResponse(response);
  }

  async function getStudentAttendanceHistory(studentId) {
    const response = await fetchWithAuth('/attendance/student/' + encodeURIComponent(studentId));
    return await readResponse(response);
  }

  async function saveAttendance(attendance) {
    const response = await fetchWithAuth('/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(attendance)
    });
    return await readResponse(response);
  }

  async function getAnnouncements() {
    const response = await fetchWithAuth('/announcements');
    return await readResponse(response);
  }

  async function createAnnouncement(announcement) {
    const response = await fetchWithAuth('/announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(announcement)
    });
    return await readResponse(response);
  }

  async function getUsers() {
    const response = await fetchWithAuth('/users');
    return await readResponse(response);
  }

  async function createUser(user) {
    const response = await fetchWithAuth('/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(user)
    });
    return await readResponse(response);
  }

  async function updateUser(id, user) {
    const response = await fetchWithAuth('/users/' + encodeURIComponent(id), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(user)
    });
    return await readResponse(response);
  }

  async function deleteUser(id) {
    const response = await fetchWithAuth('/users/' + encodeURIComponent(id), {
      method: 'DELETE'
    });
    return await readResponse(response);
  }

  async function changeOwnPassword(passwords) {
    const response = await fetchWithAuth('/users/profile/password', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(passwords)
    });
    return await readResponse(response);
  }

  async function getSettings() {
    const response = await fetchWithAuth('/settings');
    return await readResponse(response);
  }

  async function saveSettings(settings) {
    const response = await fetchWithAuth('/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings)
    });
    return await readResponse(response);
  }

  async function getDashboardStats() {
    const response = await fetchWithAuth('/dashboard/stats');
    return await readResponse(response);
  }

  async function getReports(type, classId, period) {
    const query = new URLSearchParams({ type: type });
    if (classId !== undefined && classId !== null && classId !== '') {
      query.set('class_id', String(classId));
    }
    if (period !== undefined && period !== null && period !== '') {
      query.set('period', period);
    }
    const response = await fetchWithAuth('/reports?' + query.toString());
    return await readResponse(response);
  }

  window.fetchWithAuth = fetchWithAuth;
  window.getRankings = getRankings;
  window.getStudentAssessments = getStudentAssessments;
  window.saveStudentAssessments = saveStudentAssessments;
  window.getDevelopments = getDevelopments;
  window.createDevelopment = createDevelopment;
  window.login = login;
  window.getStudents = getStudents;
  window.getStudent = getStudent;
  window.createStudent = createStudent;
  window.updateStudent = updateStudent;
  window.deleteStudent = deleteStudent;
  window.getClasses = getClasses;
  window.createClass = createClass;
  window.updateClass = updateClass;
  window.deleteClass = deleteClass;
  window.getTeachers = getTeachers;
  window.createTeacher = createTeacher;
  window.updateTeacher = updateTeacher;
  window.deleteTeacher = deleteTeacher;
  window.getAttendance = getAttendance;
  window.getStudentAttendanceHistory = getStudentAttendanceHistory;
  window.saveAttendance = saveAttendance;
  window.getAnnouncements = getAnnouncements;
  window.createAnnouncement = createAnnouncement;
  window.getUsers = getUsers;
  window.createUser = createUser;
  window.updateUser = updateUser;
  window.deleteUser = deleteUser;
  window.changeOwnPassword = changeOwnPassword;
  window.getSettings = getSettings;
  window.saveSettings = saveSettings;
  window.getDashboardStats = getDashboardStats;
  window.getReports = getReports;
})(window);

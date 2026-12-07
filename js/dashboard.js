(function () {
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

  const showError = (element, message) => {
    if (element) element.innerHTML = `<p class="p-4 text-sm text-red-600">${escapeHtml(message)}</p>`;
  };

  const showLoading = (element) => {
    if (element) element.innerHTML = '<p class="col-span-full p-4 text-sm text-slate-500">Memuat...</p>';
  };

  const renderAnnouncements = (element, announcements) => {
    if (!element) return;
    if (!announcements.length) {
      element.innerHTML = '<p class="p-4 text-sm text-slate-500">Belum ada pengumuman.</p>';
      return;
    }
    element.innerHTML = announcements.map((item) => `
      <article class="border-b border-slate-100 p-4 last:border-0 dark:border-slate-700">
        <h3 class="font-semibold">${escapeHtml(item.judul || item.title)}</h3>
        <p class="mt-1 text-sm text-slate-600 dark:text-slate-300">${escapeHtml(item.isi || item.content)}</p>
        <p class="mt-2 text-xs text-slate-500">${escapeHtml(item.tanggal || item.publish_date || "")}</p>
      </article>
    `).join("");
  };

  const renderAdminDashboard = async () => {
    const cards = document.getElementById("statCards");
    const attendanceSummary = document.getElementById("attendanceSummary");
    const announcements = document.getElementById("announcements");
    const attendanceDate = document.getElementById("attendance-date");
    showLoading(cards);
    showLoading(attendanceSummary);
    showLoading(announcements);
    if (attendanceDate) attendanceDate.textContent = "Memuat...";
    try {
      const stats = await window.getDashboardStats();
      if (attendanceDate) attendanceDate.textContent = stats.date || "";
      const items = [
        ["Total Siswa", stats.totalSiswa],
        ["Total Guru", stats.totalGuru],
        ["Total Kelas", stats.totalKelas],
        ["Hadir Hari Ini", stats.kehadiranHariIni],
      ];
      if (cards) {
        cards.innerHTML = items.map(([label, value]) => `
          <article class="rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800">
            <p class="text-sm text-slate-500">${label}</p>
            <p class="mt-2 text-3xl font-bold">${Number(value) || 0}</p>
          </article>
        `).join("");
      }

      const attendance = stats.absensiHariIni || {};
      if (attendanceSummary) {
        attendanceSummary.innerHTML = ["hadir", "sakit", "izin", "alpa"].map((status) => `
          <div class="rounded-xl bg-slate-50 p-4 dark:bg-slate-700">
            <p class="text-sm capitalize text-slate-500">${status}</p>
            <p class="mt-1 text-2xl font-semibold">${Number(attendance[status]) || 0}</p>
          </div>
        `).join("");
      }
      if (window.Chart && document.getElementById("attendanceChart")) {
        new window.Chart(document.getElementById("attendanceChart"), {
          type: "doughnut",
          data: {
            labels: ["Hadir", "Sakit", "Izin", "Alpa"],
            datasets: [{
              data: ["hadir", "sakit", "izin", "alpa"].map((status) => Number(attendance[status]) || 0),
              backgroundColor: ["#10B981", "#F59E0B", "#3B82F6", "#EF4444"],
              borderWidth: 0,
            }],
          },
          options: { responsive: true, maintainAspectRatio: false },
        });
      }
      renderAnnouncements(announcements, stats.announcements || []);
    } catch (error) {
      showError(cards, error.message || "Gagal memuat statistik dashboard.");
      showError(announcements, error.message || "Gagal memuat pengumuman.");
      if (attendanceSummary) showError(attendanceSummary, error.message || "Gagal memuat absensi.");
      window.SIATMA_TOAST?.error(error.message || "Gagal memuat dashboard.");
    }
  };

  const renderTeacherDashboard = async () => {
    const announcements = document.getElementById("teacher-announcements");
    const className = document.getElementById("assigned-class-name");
    const studentCount = document.getElementById("assigned-student-count");
    const attendanceCount = document.getElementById("teacher-attendance-count");
    const summary = document.getElementById("teacher-attendance-summary");
    const todayClassName = document.getElementById("today-class-name");
    const todayClassStudentCount = document.getElementById("today-class-student-count");
    const todayClassDate = document.getElementById("today-class-date");
    [className, studentCount, attendanceCount, todayClassName, todayClassStudentCount, todayClassDate]
      .filter(Boolean)
      .forEach((element) => { element.textContent = "Memuat..."; });
    showLoading(summary);
    showLoading(announcements);
    try {
      const stats = await window.getDashboardStats();
      const schoolClass = stats.assignedClass;
      if (className) className.textContent = schoolClass?.name || "Belum ada kelas ditugaskan";
      if (studentCount) studentCount.textContent = Number(schoolClass?.student_count) || 0;
      if (attendanceCount) attendanceCount.textContent = Number(schoolClass?.attendance?.hadir) || 0;
      if (todayClassName) todayClassName.textContent = schoolClass?.name || "Belum ditugaskan";
      if (todayClassStudentCount) todayClassStudentCount.textContent = `${Number(schoolClass?.student_count) || 0} siswa`;
      if (todayClassDate) todayClassDate.textContent = stats.date || "-";
      if (summary) {
        const attendance = schoolClass?.attendance || stats.absensiHariIni || {};
        summary.innerHTML = ["hadir", "sakit", "izin", "alpa"].map((status) => `
          <div class="rounded-xl bg-slate-50 p-4 dark:bg-slate-700">
            <p class="text-sm capitalize text-slate-500">${status}</p>
            <p class="mt-1 text-2xl font-semibold">${Number(attendance[status]) || 0}</p>
          </div>
        `).join("");
      }
      const attendanceLink = document.getElementById("teacher-attendance-link");
      if (attendanceLink && schoolClass) {
        attendanceLink.href = `absensi.html?class_id=${encodeURIComponent(schoolClass.id)}`;
      }
      renderAnnouncements(announcements, stats.announcements || []);
    } catch (error) {
      [className, studentCount, attendanceCount, todayClassName, todayClassStudentCount, todayClassDate]
        .filter(Boolean)
        .forEach((element) => { element.textContent = "Gagal memuat data."; });
      showError(summary, error.message || "Gagal memuat absensi.");
      showError(announcements, error.message || "Gagal memuat pengumuman.");
      window.SIATMA_TOAST?.error(error.message || "Gagal memuat dashboard.");
    }
  };

  document.addEventListener("DOMContentLoaded", () => {
    if (document.getElementById("statCards")) renderAdminDashboard();
    else if (document.getElementById("teacher-announcements")) renderTeacherDashboard();
  });
})();

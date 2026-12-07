(function () {
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

  const statusLabel = (status) => {
    if (!status) return "Belum ada data";
    return status.charAt(0).toUpperCase() + status.slice(1);
  };

  const formatDate = (value) => {
    if (!value) return "-";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("id-ID");
  };

  const renderAnnouncements = (announcements) => {
    const list = document.getElementById("parent-announcements");
    if (!list) return;
    if (!announcements.length) {
      list.innerHTML = '<p class="p-4 text-sm text-slate-500">Belum ada pengumuman untuk ditampilkan.</p>';
      return;
    }
    list.innerHTML = announcements.map((item) => `
      <article class="border-b border-slate-100 p-4 last:border-0 dark:border-slate-700">
        <h3 class="font-semibold">${escapeHtml(item.judul || item.title)}</h3>
        <p class="mt-1 text-sm text-slate-600 dark:text-slate-300">${escapeHtml(item.isi || item.content)}</p>
        <p class="mt-2 text-xs text-slate-500">${escapeHtml(formatDate(item.tanggal || item.publish_date))}</p>
      </article>
    `).join("");
  };

  document.addEventListener("DOMContentLoaded", async () => {
    const errorTarget = document.getElementById("parent-announcements");
    try {
      const stats = await window.getDashboardStats();
      const children = stats.children || (stats.child ? [stats.child] : []);
      const selector = document.getElementById("child-select");
      if (selector) {
        selector.innerHTML = children.map((child) =>
          `<option value="${escapeHtml(child.id)}">${escapeHtml(child.name)}</option>`
        ).join("");
        selector.hidden = children.length < 2;
      }
      const renderChild = (child) => {
        if (!child) {
          ["student-class", "student-nis", "student-avatar", "child-latest-score"].forEach((id) => {
            const element = document.getElementById(id);
            if (element) element.textContent = "-";
          });
          const name = document.getElementById("student-name");
          if (name) name.textContent = "Data anak belum terhubung";
          const attendanceStatus = document.getElementById("attendance-status");
          if (attendanceStatus) attendanceStatus.textContent = "Belum ada data";
          const period = document.getElementById("child-latest-period");
          if (period) period.textContent = "Belum ada data penilaian.";
          ["month-hadir", "month-sakit", "month-izin", "month-alpa"].forEach((id) => {
            const element = document.getElementById(id);
            if (element) element.textContent = "-";
          });
          const card = document.getElementById("attendance-card");
          if (card) card.className = "mb-4 rounded-2xl bg-gradient-to-br from-slate-500 to-slate-600 p-6 text-white shadow-sm";
          return;
        }
        const values = {
          "student-name": child.name,
          "student-class": child.class_name || "Kelas belum ditentukan",
          "student-nis": child.nis ? `NIS: ${child.nis}` : "NIS: -",
          "student-avatar": child.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase(),
          "attendance-status": statusLabel(child.attendanceToday),
          "month-hadir": child.monthAttendance?.hadir || 0,
          "month-sakit": child.monthAttendance?.sakit || 0,
          "month-izin": child.monthAttendance?.izin || 0,
          "month-alpa": child.monthAttendance?.alpa || 0,
        };
        Object.entries(values).forEach(([id, value]) => {
          const element = document.getElementById(id);
          if (element) element.textContent = String(value);
        });
        const date = document.getElementById("attendance-date");
        if (date) date.textContent = formatDate(stats.date);
        const score = document.getElementById("child-latest-score");
        if (score) score.textContent = child.latestAssessment?.finalScore ?? "-";
        const scorePeriod = document.getElementById("child-latest-period");
        if (scorePeriod) {
          scorePeriod.textContent = child.latestAssessment?.period
            ? `Periode ${child.latestAssessment.period}`
            : "Belum ada data penilaian.";
        }
        const card = document.getElementById("attendance-card");
        if (card) {
          const colors = {
            hadir: "from-green-500 to-green-600",
            sakit: "from-yellow-500 to-yellow-600",
            izin: "from-blue-500 to-blue-600",
            alpa: "from-red-500 to-red-600",
          };
          card.className = `mb-4 rounded-2xl bg-gradient-to-br ${colors[child.attendanceToday] || "from-slate-500 to-slate-600"} p-6 text-white shadow-sm`;
        }
      };

      renderChild(children[0] || null);
      selector?.addEventListener("change", () => {
        const child = children.find((item) => String(item.id) === selector.value);
        renderChild(child || null);
      });
      renderAnnouncements(stats.announcements || []);
    } catch (error) {
      const attendanceStatus = document.getElementById("attendance-status");
      if (attendanceStatus) attendanceStatus.textContent = "Gagal memuat data";
      const studentName = document.getElementById("student-name");
      if (studentName) studentName.textContent = "Gagal memuat data anak";
      if (errorTarget) {
        errorTarget.innerHTML = `<p class="p-4 text-sm text-red-600">${escapeHtml(error.message || "Gagal memuat data dashboard.")}</p>`;
      }
      window.SIATMA_UI?.showToast?.(error.message || "Gagal memuat dashboard.", "error");
    }
  });
})();

(function () {
  const scoreLabels = {
    absensi: "Absensi",
    membaca: "Membaca",
    menulis: "Menulis",
    ujian: "Ujian",
  };
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
  const formatDate = (value) => {
    if (!value) return "-";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("id-ID");
  };

  const renderChild = (child) => {
    window.SIATMA_SELECTED_CHILD_ID = child?.id || null;
    const name = document.getElementById("child-name");
    const className = document.getElementById("child-class");
    const nis = document.getElementById("child-nis");
    const avatar = document.getElementById("child-avatar");
    if (name) name.textContent = child?.name || "Data anak belum tersedia";
    if (className) className.textContent = child?.class_name || "Kelas belum ditentukan";
    if (nis) nis.textContent = child?.nis ? `NIS: ${child.nis}` : "";
    if (avatar) avatar.textContent = child?.name
      ? child.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase()
      : "-";

    const assessment = child?.latestAssessment;
    const finalScore = document.getElementById("wsm-score");
    const period = document.getElementById("wsm-period");
    const result = document.getElementById("wsm-result-content");
    if (finalScore) finalScore.textContent = assessment?.finalScore ?? "-";
    if (period) period.textContent = assessment?.period || "Belum ada penilaian";
    if (result) {
      result.textContent = assessment?.finalScore === null || !assessment
        ? "Belum ada nilai lengkap untuk menghitung hasil."
        : "Nilai dihitung dari penilaian yang tersimpan di database.";
    }
    Object.entries(scoreLabels).forEach(([key]) => {
      const element = document.getElementById(`score-${key}`);
      if (element) element.textContent = assessment?.scores?.[key] ?? "-";
    });

    const timeline = document.getElementById("development-timeline");
    if (timeline) {
      const rows = Object.entries(scoreLabels)
        .filter(([key]) => assessment?.scores?.[key] !== null && assessment?.scores?.[key] !== undefined)
        .map(([key, label]) => `
          <article class="border-b border-slate-100 py-4 last:border-0 dark:border-slate-700">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="font-semibold">${label}</h3>
              <time class="text-sm text-slate-500">${escapeHtml(formatDate(assessment.gradedAt))}</time>
            </div>
            <p class="mt-1 text-sm text-slate-600 dark:text-slate-300">Nilai: ${escapeHtml(assessment.scores[key])}</p>
          </article>
        `);
      timeline.innerHTML = rows.length
        ? rows.join("")
        : '<p class="py-4 text-sm text-slate-500">Belum ada data penilaian tersimpan.</p>';
    }
    if (window.SIATMA_APRESIASI?.refresh) window.SIATMA_APRESIASI.refresh();
  };

  document.addEventListener("DOMContentLoaded", async () => {
    try {
      const stats = await window.getDashboardStats();
      const children = stats.children || (stats.child ? [stats.child] : []);
      const selector = document.getElementById("development-child-select");
      if (selector) {
        selector.innerHTML = children.map((child) =>
          `<option value="${escapeHtml(child.id)}">${escapeHtml(child.name)}</option>`
        ).join("");
        selector.hidden = children.length < 2;
      }
      renderChild(children[0] || null);
      selector?.addEventListener("change", () => {
        const child = children.find((item) => String(item.id) === selector.value);
        renderChild(child || null);
      });
      if (window.SIATMA_APRESIASI?.init) window.SIATMA_APRESIASI.init();
    } catch (error) {
      const timeline = document.getElementById("development-timeline");
      if (timeline) timeline.innerHTML = `<p class="py-4 text-sm text-red-600">${escapeHtml(error.message || "Gagal memuat perkembangan anak.")}</p>`;
      window.SIATMA_UI?.showToast?.(error.message || "Gagal memuat data anak.", "error");
    }
  });
})();

(function (window, document) {
  "use strict";

  const categories = [
    { id: "table-terajin", categoryId: 1, title: "kehadiran" },
    { id: "table-membaca", categoryId: 2, title: "membaca" },
    { id: "table-menulis", categoryId: 3, title: "menulis" },
    { id: "table-ujian", categoryId: 4, title: "ujian" },
  ];
  let state = null;

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

  const showError = (error) => {
    const message = escapeHtml(error?.message || "Gagal memuat data penilaian.");
    categories.forEach((item) => {
      const container = document.getElementById(item.id);
      if (container) {
        container.innerHTML = `<p class="rounded-lg border border-red-200 bg-red-50 px-4 py-6 text-center text-sm text-red-700" role="alert">${message}</p>`;
      }
    });
  };

  const initialize = () => {
    if (state) return;
    const section = document.getElementById("apresiasi-section");
    const user = window.SIATMA_AUTH?.getCurrentUser?.();
    if (!section || !user || !window.getRankings || !window.renderApresiasiTable) return;

    state = {
      user,
      classes: [],
      children: [],
      classFilter: document.getElementById("apresiasi-class-filter"),
      periodFilter: document.getElementById("apresiasi-period-filter"),
      childClass: document.getElementById("apresiasi-child-class"),
    };

    const render = async () => {
      const period = state.periodFilter?.value || "semester";
      const apiPeriod = period === "tahunan" ? "tahunan" : (new Date().getMonth() >= 6 ? "ganjil" : "genap");
      let classId;
      let schoolClass;
      if (user.role === "orangtua") {
        const selectedChildId = window.SIATMA_SELECTED_CHILD_ID;
        const child = state.children.find((item) => String(item.id) === String(selectedChildId))
          || state.children[0];
        classId = child?.class_id;
        schoolClass = state.classes.find((item) => String(item.id) === String(classId));
        if (state.childClass) {
          state.childClass.textContent = child
            ? `Kelas anak: ${child.class_name || schoolClass?.name || "Belum ditentukan"}`
            : "Data anak belum tersedia.";
        }
      } else {
        classId = state.classFilter?.value;
        schoolClass = state.classes.find((item) => String(item.id) === String(classId));
      }
      if (!classId) {
        if (user.role === "guru") {
          categories.forEach((item) => {
            window.renderApresiasiTable(item.id, [], item.title, period);
          });
          return;
        }
        showError(new Error("Kelas anak atau kelas yang diampu belum tersedia."));
        return;
      }

      categories.forEach((item) => {
        const container = document.getElementById(item.id);
        if (container) container.innerHTML = window.SIATMA_UI?.loadingState?.("Memuat data...") || "Memuat...";
      });

      try {
        const results = await Promise.all(categories.map(async (item) => {
          const response = await window.getRankings(item.categoryId, classId, apiPeriod);
          if (!Array.isArray(response)) throw new Error("Format respons peringkat tidak valid.");
          const className = user.role === "orangtua"
            ? state.children.find((child) => String(child.class_id) === String(classId))?.class_name
            : schoolClass?.name;
          return {
            id: item.id,
            title: item.title,
            rankings: response.map((ranking) => ({
              rank: ranking.rank,
              nama: ranking.student_name,
              kelas: className || "Kelas",
              nilai: ranking.score,
              periode: ranking.period === "tahunan" ? "Tahunan" : `Semester ${ranking.period}`,
            })),
          };
        }));
        results.forEach((result) => {
          window.renderApresiasiTable(result.id, result.rankings, result.title, period);
        });
      } catch (error) {
        showError(error);
      }
    };

    state.refresh = render;
    if (user.role === "orangtua") {
      if (!window.getDashboardStats) {
        showError(new Error("API dashboard tidak tersedia."));
        return;
      }
      window.getDashboardStats().then((stats) => {
        state.children = stats.children || (stats.child ? [stats.child] : []);
        state.classes = classesFromChildren(state.children);
        return render();
      }).catch(showError);
    } else {
      window.getClasses().then((classes) => {
        if (!Array.isArray(classes)) throw new Error("Format respons kelas tidak valid.");
        state.classes = classes;
        if (user.role === "guru") {
          state.classes = classes.filter((item) => String(item.teacher_id) === String(user.id));
        }
        if (state.classFilter) {
          state.classFilter.innerHTML = state.classes.length
            ? state.classes.map((item) =>
            `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`
            ).join("")
            : '<option value="">Belum ada kelas yang diampu</option>';
          state.classFilter.disabled = state.classes.length === 0;
          if (state.classes.length) state.classFilter.value = String(state.classes[0].id);
        }
        return render();
      }).catch(showError);
    }

    state.classFilter?.addEventListener("change", render);
    state.periodFilter?.addEventListener("change", render);
  };

  const classesFromChildren = (children) =>
    children.filter((child) => child.class_id).map((child) => ({
      id: child.class_id,
      name: child.class_name,
    }));

  window.SIATMA_APRESIASI = {
    init: initialize,
    refresh: () => state?.refresh?.(),
  };

  const initializeWhenReady = () => {
    const section = document.getElementById("apresiasi-section");
    if (section?.hasAttribute("data-manual-init")) return;
    initialize();
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeWhenReady);
  } else {
    initializeWhenReady();
  }
})(window, document);

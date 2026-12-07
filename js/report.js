(function () {
  const typeSelect = document.getElementById("report-type");
  const periodSelect = document.getElementById("report-period");
  const classSelect = document.getElementById("class-select");
  const classFilter = document.getElementById("class-filter");
  const periodFilter = document.getElementById("period-filter");
  const form = document.getElementById("report-filter");
  const tableHead = document.getElementById("report-head");
  const tableBody = document.getElementById("report-body");
  const status = document.getElementById("report-status");
  const printSchoolName = document.getElementById("print-school-name");
  const printSchoolAddress = document.getElementById("print-school-address");
  const printPrincipalName = document.getElementById("print-principal-name");
  const printTitle = document.getElementById("print-title");
  const printButton = document.getElementById("print-report");
  const excelButton = document.getElementById("export-excel");
  const classScopedTypes = new Set(["siswa", "absensi", "penilaian"]);
  const periodOptions = {
    absensi: [["bulan_ini", "Bulan Ini"], ["3_bulan", "3 Bulan Terakhir"], ["semester", "6 Bulan Terakhir"], ["tahunan", "1 Tahun Terakhir"]],
    penilaian: [["ganjil", "Semester Ganjil"], ["genap", "Semester Genap"], ["tahunan", "Tahunan"]],
  };
  const reportTitles = {
    siswa: "LAPORAN DATA SISWA",
    absensi: "LAPORAN REKAP ABSENSI",
    guru: "LAPORAN DATA GURU",
    kelas: "LAPORAN DATA KELAS",
    penilaian: "LAPORAN PENILAIAN",
  };
  let classes = [];
  let lastLoadedFilter = null;

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

  const setStatus = (message, isError) => {
    status.textContent = message;
    status.className = `mb-4 text-sm ${isError ? "text-red-600" : "text-slate-500"}`;
  };

  const currentFilterKey = () => JSON.stringify({
    type: typeSelect.value,
    period: periodSelect.value,
    classId: classScopedTypes.has(typeSelect.value) ? classSelect.value : "",
  });

  const updatePeriodsAndFilters = () => {
    const options = periodOptions[typeSelect.value] || [];
    periodSelect.innerHTML = options.map(([value, label]) =>
      `<option value="${value}">${label}</option>`
    ).join("");
    periodFilter.hidden = options.length === 0;
    classFilter.hidden = !classScopedTypes.has(typeSelect.value);
    updatePrintHeader();
  };

  const renderRows = (report) => {
    const columnsByType = {
      siswa: ["NIS", "Nama Siswa", "Kelas", "Tingkat"],
      absensi: ["NIS", "Nama Siswa", "Kelas", "Hadir", "Sakit", "Izin", "Alpa", "Total Absensi", "Persentase Hadir"],
      guru: ["NIP", "Nama Guru", "Email", "Kelas Diampu", "Jumlah Kelas"],
      kelas: ["Nama Kelas", "Tingkat", "Tahun Ajaran", "Kepala/Guru Kelas", "Jumlah Siswa", "Status"],
      penilaian: ["NIS", "Nama Siswa", "Kelas", "Rata-rata Nilai", "Jumlah Penilaian"],
    };
    const columns = columnsByType[report.type];
    if (!columns) throw new Error("Jenis laporan dari server tidak dikenal.");

    tableHead.innerHTML = `<tr>${columns.map((column) =>
      `<th scope="col" class="px-4 py-3 text-left font-semibold">${column}</th>`
    ).join("")}</tr>`;
    if (!report.rows.length) {
      tableBody.innerHTML = `<tr><td class="px-4 py-8 text-center text-slate-500" colspan="${columns.length}">Tidak ada data untuk filter ini.</td></tr>`;
      return;
    }

    const valuesForRow = {
      siswa: (row) => [row.nis, row.name, row.class_name, row.level],
      absensi: (row) => [row.nis, row.name, row.class_name, row.hadir, row.sakit, row.izin, row.alpa, row.total_absensi, `${row.persentase ?? 0}%`],
      guru: (row) => [row.nip || "-", row.name, row.email, row.kelas_diampu || "-", row.jumlah_kelas],
      kelas: (row) => [row.name, row.level, row.academic_year, row.teacher_name || "-", row.total_siswa, row.status],
      penilaian: (row) => [row.nis, row.name, row.class_name, row.rata_rata ?? "-", row.jumlah_nilai],
    };
    tableBody.innerHTML = report.rows.map((row) =>
      `<tr class="border-t border-slate-100 dark:border-slate-700">${valuesForRow[report.type](row).map((value) =>
        `<td class="px-4 py-3">${escapeHtml(value)}</td>`
      ).join("")}</tr>`
    ).join("");
  };

  const updatePrintHeader = () => {
    const type = typeSelect.value;
    const selectedClass = classes.find((item) => String(item.id) === classSelect.value);
    const title = reportTitles[type] || "LAPORAN";
    const titleSuffix = classScopedTypes.has(type)
      ? selectedClass
        ? ` KELAS ${selectedClass.name.toLocaleUpperCase()}`
        : " SEMUA KELAS"
      : "";
    if (printTitle) printTitle.textContent = title + titleSuffix;

    const periodLabel = periodSelect.options[periodSelect.selectedIndex]?.textContent || "";
    const printPeriod = document.getElementById("print-period");
    if (printPeriod) printPeriod.textContent = periodLabel;
    const printDate = document.getElementById("print-date");
    if (printDate) printDate.textContent = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const loadSchoolIdentity = async () => {
    try {
      const settings = await window.getSettings();
      if (printSchoolName) printSchoolName.textContent = settings.school_name || "SIATMA";
      if (printSchoolAddress) printSchoolAddress.textContent = settings.school_address || "";
      if (printPrincipalName) printPrincipalName.textContent = settings.principal_name || "";
    } catch (error) {
      window.SIATMA_UI?.showToast?.("Gagal memuat identitas sekolah: " + error.message, "error");
    }
  };

  const loadReport = async () => {
    lastLoadedFilter = null;
    const filter = {
      type: typeSelect.value,
      period: periodSelect.value || null,
      classId: classScopedTypes.has(typeSelect.value) ? classSelect.value || null : null,
    };
    const filterKey = JSON.stringify({
      type: filter.type,
      period: filter.period || "",
      classId: filter.classId || "",
    });
    setStatus("Memuat laporan...", false);
    tableBody.innerHTML = '<tr><td class="px-4 py-8 text-center text-slate-500" colspan="9">Memuat...</td></tr>';
    try {
      const report = await window.getReports(filter.type, filter.classId, filter.period);
      if (filterKey !== currentFilterKey()) return;
      if (!report || !Array.isArray(report.rows)) {
        throw new Error("Format data laporan dari server tidak valid.");
      }
      renderRows(report);
      updatePrintHeader();
      lastLoadedFilter = filterKey;
      setStatus(`${report.rows.length} baris data ditampilkan.`, false);
    } catch (error) {
      if (filterKey !== currentFilterKey()) return;
      setStatus(error.message || "Gagal memuat laporan.", true);
      tableBody.innerHTML = `<tr><td class="px-4 py-8 text-center text-red-600" colspan="9">${escapeHtml(error.message || "Gagal memuat laporan.")}</td></tr>`;
      window.SIATMA_UI?.showToast?.(error.message || "Gagal memuat laporan.", "error");
    }
  };

  const loadClasses = async () => {
    classes = await window.getClasses();
    const user = window.SIATMA_AUTH?.getCurrentUser?.() || {};
    if (user.role === "guru") {
      classes = classes.filter((schoolClass) => String(schoolClass.teacher_id) === String(user.id));
    }
    classSelect.innerHTML = '<option value="">Semua kelas</option>' + classes.map((schoolClass) =>
      `<option value="${escapeHtml(schoolClass.id)}">${escapeHtml(schoolClass.name)}</option>`
    ).join("");
    updatePrintHeader();
    await loadReport();
  };

  typeSelect.addEventListener("change", updatePeriodsAndFilters);
  classSelect.addEventListener("change", updatePrintHeader);
  periodSelect.addEventListener("change", updatePrintHeader);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    loadReport();
  });
  printButton?.addEventListener("click", () => {
    // Print CSS menyembunyikan kontrol dan menampilkan kop beserta tanda tangan.
    window.print();
  });
  excelButton?.addEventListener("click", () => {
    // SheetJS membaca tabel aktif agar file Excel sama dengan data hasil filter yang tampil.
    if (!window.XLSX) {
      window.SIATMA_UI?.showToast?.("Library Export Excel belum tersedia.", "error");
      return;
    }
    const table = document.getElementById("report-table");
    if (!table || lastLoadedFilter !== currentFilterKey()) {
      window.SIATMA_UI?.showToast?.("Tampilkan laporan sebelum mengekspor.", "error");
      return;
    }
    const safePart = (value) => String(value || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "") || "Semua_Kelas";
    const typeName = typeSelect.options[typeSelect.selectedIndex]?.textContent || typeSelect.value;
    const selectedClass = classScopedTypes.has(typeSelect.value)
      ? classes.find((item) => String(item.id) === classSelect.value)
      : null;
    const fileName = `Laporan_${safePart(typeName)}_${safePart(selectedClass?.name || "Semua Kelas")}.xlsx`;
    try {
      const workbook = window.XLSX.utils.table_to_book(table, { sheet: "Laporan" });
      window.XLSX.writeFile(workbook, fileName);
    } catch (error) {
      window.SIATMA_UI?.showToast?.("Gagal mengekspor Excel: " + error.message, "error");
    }
  });

  updatePeriodsAndFilters();
  loadSchoolIdentity();
  loadClasses().catch((error) => {
    setStatus(error.message || "Gagal memuat daftar kelas.", true);
    window.SIATMA_UI?.showToast?.(error.message || "Gagal memuat kelas.", "error");
  });
})();

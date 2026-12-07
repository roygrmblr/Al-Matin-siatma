const pool = require("../config/db");

const REPORT_TYPES = new Set(["siswa", "absensi", "guru", "kelas", "penilaian"]);
const PERIODS = {
  absensi: ["bulan_ini", "3_bulan", "semester", "tahunan"],
  penilaian: ["ganjil", "genap", "tahunan"],
};

const isPositiveId = (value) =>
  (typeof value === "number" && Number.isSafeInteger(value) && value > 0) ||
  (typeof value === "string" && /^[1-9]\d*$/.test(value));

const getDateRange = (period) => {
  const today = new Date();
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const start = new Date(end);
  if (period === "3_bulan") start.setMonth(start.getMonth() - 3);
  else if (period === "semester") start.setMonth(start.getMonth() - 6);
  else if (period === "tahunan") start.setFullYear(start.getFullYear() - 1);
  else start.setDate(1);
  const format = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return { startDate: format(start), endDate: format(end) };
};

const getStudentScope = (classId, user) => {
  const conditions = [];
  const params = [];
  if (classId) {
    conditions.push("s.class_id = ?");
    params.push(classId);
  } else if (user.role === "guru") {
    conditions.push("s.class_id IN (SELECT id FROM classes WHERE teacher_id = ?)");
    params.push(user.id);
  }
  return {
    where: conditions.length ? `WHERE ${conditions.join(" AND ")}` : "",
    params,
  };
};

const getReports = async (req, res) => {
  const { type, class_id: classIdParam, period } = req.query;
  if (!REPORT_TYPES.has(type)) {
    return res.status(400).json({ message: "Jenis laporan tidak valid." });
  }

  const supportsClassFilter = ["siswa", "absensi", "penilaian"].includes(type);
  const hasClassFilter = classIdParam !== undefined && classIdParam !== "";
  if (hasClassFilter && (!supportsClassFilter || !isPositiveId(classIdParam))) {
    return res.status(400).json({ message: "Filter kelas laporan tidak valid." });
  }
  const classId = hasClassFilter ? classIdParam : null;

  let selectedPeriod = null;
  if (PERIODS[type]) {
    selectedPeriod = typeof period === "string" && period
      ? period
      : PERIODS[type][0];
    if (!PERIODS[type].includes(selectedPeriod)) {
      return res.status(400).json({ message: "Periode laporan tidak valid." });
    }
  }

  try {
    if (classId) {
      const classQuery = req.user.role === "guru"
        ? "SELECT id FROM classes WHERE id = ? AND teacher_id = ? LIMIT 1"
        : "SELECT id FROM classes WHERE id = ? LIMIT 1";
      const classParams = req.user.role === "guru" ? [classId, req.user.id] : [classId];
      const [classes] = await pool.execute(classQuery, classParams);
      if (classes.length === 0) {
        return res.status(req.user.role === "guru" ? 403 : 404).json({
          message: req.user.role === "guru"
            ? "Anda tidak ditugaskan pada kelas tersebut."
            : "Kelas tidak ditemukan.",
        });
      }
    }

    let rows;
    let range = null;
    if (type === "siswa") {
      const scope = getStudentScope(classId, req.user);
      [rows] = await pool.execute(
        `SELECT s.id AS student_id, s.nis, s.name, s.class_id,
                c.name AS class_name, c.level
         FROM students s
         LEFT JOIN classes c ON c.id = s.class_id
         ${scope.where}
         ORDER BY c.name ASC, s.name ASC`,
        scope.params
      );
    } else if (type === "absensi") {
      range = getDateRange(selectedPeriod);
      const scope = getStudentScope(classId, req.user);
      [rows] = await pool.execute(
        `SELECT s.id AS student_id, s.nis, s.name, s.class_id,
                c.name AS class_name,
                COALESCE(SUM(a.status = 'hadir'), 0) AS hadir,
                COALESCE(SUM(a.status = 'sakit'), 0) AS sakit,
                COALESCE(SUM(a.status = 'izin'), 0) AS izin,
                COALESCE(SUM(a.status = 'alpa'), 0) AS alpa,
                COUNT(a.id) AS total_absensi,
                CASE WHEN COUNT(a.id) = 0 THEN 0
                     ELSE ROUND(SUM(a.status = 'hadir') / COUNT(a.id) * 100, 1)
                END AS persentase
         FROM students s
         LEFT JOIN classes c ON c.id = s.class_id
         LEFT JOIN attendance a ON a.student_id = s.id
           AND a.\`date\` BETWEEN ? AND ?
         ${scope.where}
         GROUP BY s.id, s.nis, s.name, s.class_id, c.name
         ORDER BY c.name ASC, s.name ASC`,
        [range.startDate, range.endDate, ...scope.params]
      );
    } else if (type === "guru") {
      const teacherScope = req.user.role === "guru" ? " AND u.id = ?" : "";
      const teacherParams = req.user.role === "guru" ? [req.user.id] : [];
      [rows] = await pool.execute(
        `SELECT u.id AS teacher_id, tp.nip, u.name, u.email,
                COUNT(DISTINCT c.id) AS jumlah_kelas,
                COALESCE(GROUP_CONCAT(DISTINCT c.name ORDER BY c.name SEPARATOR ', '), '') AS kelas_diampu
         FROM users u
         LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
         LEFT JOIN classes c ON c.teacher_id = u.id
         WHERE u.role = 'guru'${teacherScope}
         GROUP BY u.id, tp.nip, u.name, u.email
         ORDER BY u.name ASC`,
        teacherParams
      );
    } else if (type === "kelas") {
      const where = req.user.role === "guru" ? "WHERE c.teacher_id = ?" : "";
      const params = req.user.role === "guru" ? [req.user.id] : [];
      [rows] = await pool.execute(
        `SELECT c.id AS class_id, c.name, c.level, c.academic_year, c.status,
                u.name AS teacher_name, COUNT(s.id) AS total_siswa
         FROM classes c
         LEFT JOIN users u ON u.id = c.teacher_id
         LEFT JOIN students s ON s.class_id = c.id
         ${where}
         GROUP BY c.id, u.name
         ORDER BY c.name ASC`,
        params
      );
    } else {
      const scope = getStudentScope(classId, req.user);
      [rows] = await pool.execute(
        `SELECT s.id AS student_id, s.nis, s.name, c.name AS class_name,
                ROUND(AVG(a.score), 2) AS rata_rata,
                COUNT(a.id) AS jumlah_nilai
         FROM students s
         INNER JOIN classes c ON c.id = s.class_id
         LEFT JOIN assessments a ON a.student_id = s.id AND a.period = ?
         ${scope.where}
         GROUP BY s.id, s.nis, s.name, c.name
         ORDER BY c.name ASC, s.name ASC`,
        [selectedPeriod, ...scope.params]
      );
    }

    const reportRows = rows.map((row) => ({
      ...row,
      ...(row.student_id !== undefined ? { student_id: Number(row.student_id) } : {}),
      ...(row.teacher_id !== undefined ? { teacher_id: Number(row.teacher_id) } : {}),
      ...(row.class_id !== undefined ? { class_id: Number(row.class_id) } : {}),
      ...(["hadir", "sakit", "izin", "alpa", "total_absensi", "jumlah_nilai", "jumlah_kelas", "total_siswa"].reduce((counts, key) => {
        if (row[key] !== undefined) counts[key] = Number(row[key]);
        return counts;
      }, {})),
      ...(row.persentase !== undefined ? { persentase: Number(row.persentase) } : {}),
      ...(row.rata_rata !== undefined
        ? { rata_rata: row.rata_rata === null ? null : Number(row.rata_rata) }
        : {}),
    }));

    return res.json({
      type,
      class_id: classId ? Number(classId) : null,
      period: selectedPeriod,
      ...(range || {}),
      rows: reportRows,
    });
  } catch (error) {
    console.error("Gagal membuat laporan:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

module.exports = { getReports };

const pool = require("../config/db");

const VALID_STATUSES = new Set(["hadir", "sakit", "izin", "alpa"]);

const isPositiveId = (value) =>
  (typeof value === "number" && Number.isSafeInteger(value) && value > 0) ||
  (typeof value === "string" && /^[1-9]\d*$/.test(value));

const isValidDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const teacherHasClass = async (teacherId, classId) => {
  const [classes] = await pool.execute(
    "SELECT id FROM classes WHERE id = ? AND teacher_id = ? LIMIT 1",
    [classId, teacherId]
  );
  return classes.length > 0;
};

const getAttendance = async (req, res) => {
  const { date, class_id: classId } = req.query;
  if (!isValidDate(date) || !isPositiveId(classId)) {
    return res.status(400).json({ message: "date dan class_id wajib diisi dengan format yang valid." });
  }

  try {
    if (req.user.role === "guru" && !(await teacherHasClass(req.user.id, classId))) {
      return res.status(403).json({ message: "Anda tidak ditugaskan pada kelas tersebut." });
    }

    const [students] = await pool.execute(
      `SELECT s.id AS student_id, s.nis, s.name, s.class_id,
              a.status, a.\`date\` AS attendance_date
       FROM students s
       LEFT JOIN attendance a ON a.student_id = s.id AND a.\`date\` = ?
       WHERE s.class_id = ?
       ORDER BY s.name ASC`,
      [date, classId]
    );
    return res.json(students);
  } catch (error) {
    console.error("Gagal mengambil data absensi:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const getStudentAttendanceHistory = async (req, res) => {
  const { studentId } = req.params;
  if (!isPositiveId(studentId)) {
    return res.status(400).json({ message: "ID siswa tidak valid." });
  }

  try {
    const [students] = await pool.execute(
      `SELECT s.parent_id, c.teacher_id
       FROM students s
       LEFT JOIN classes c ON c.id = s.class_id
       WHERE s.id = ?
       LIMIT 1`,
      [studentId]
    );
    if (students.length === 0) {
      return res.status(404).json({ message: "Siswa tidak ditemukan." });
    }
    const student = students[0];
    if (
      (req.user.role === "orangtua" && Number(student.parent_id) !== Number(req.user.id)) ||
      (req.user.role === "guru" && Number(student.teacher_id) !== Number(req.user.id))
    ) {
      return res.status(403).json({ message: "Anda tidak memiliki akses ke riwayat absensi siswa ini." });
    }

    const [records] = await pool.execute(
      `SELECT DATE_FORMAT(a.\`date\`, '%Y-%m-%d') AS tanggal,
              LOWER(a.status) AS status, NULL AS catatan
       FROM attendance a
       WHERE a.student_id = ?
       ORDER BY a.\`date\` DESC`,
      [studentId]
    );
    return res.json(records);
  } catch (error) {
    console.error("Gagal mengambil riwayat absensi siswa:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const saveAttendance = async (req, res) => {
  const { date, class_id: classId, records } = req.body || {};
  if (!isValidDate(date) || !isPositiveId(classId)) {
    return res.status(400).json({ message: "date dan class_id wajib diisi dengan format yang valid." });
  }
  if (!Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ message: "Tidak ada data absensi untuk disimpan." });
  }

  const studentIds = records.map((record) => record && record.student_id);
  if (
    records.some((record) =>
      !record ||
      !isPositiveId(record.student_id) ||
      !VALID_STATUSES.has(record.status)
    ) ||
    new Set(studentIds.map(String)).size !== studentIds.length
  ) {
    return res.status(400).json({ message: "Data siswa atau status absensi tidak valid." });
  }

  let connection;
  let transactionStarted = false;
  try {
    if (req.user.role === "guru" && !(await teacherHasClass(req.user.id, classId))) {
      return res.status(403).json({ message: "Anda tidak ditugaskan pada kelas tersebut." });
    }

    connection = await pool.getConnection();
    const placeholders = studentIds.map(() => "?").join(", ");
    const [students] = await connection.execute(
      `SELECT id FROM students WHERE class_id = ? AND id IN (${placeholders})`,
      [classId, ...studentIds]
    );
    if (students.length !== studentIds.length) {
      return res.status(400).json({ message: "Satu atau lebih siswa tidak ditemukan di kelas tersebut." });
    }

    await connection.beginTransaction();
    transactionStarted = true;
    const values = records.map(() => "(?, ?, ?)").join(", ");
    const params = records.flatMap((record) => [record.student_id, date, record.status]);
    await connection.execute(
      `INSERT INTO attendance (student_id, \`date\`, status)
       VALUES ${values}
       ON DUPLICATE KEY UPDATE status = VALUES(status)`,
      params
    );
    await connection.commit();
    transactionStarted = false;
    return res.json({ message: "Absensi berhasil disimpan.", saved: records.length });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    console.error("Gagal menyimpan data absensi:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  } finally {
    if (connection) connection.release();
  }
};

module.exports = { getAttendance, getStudentAttendanceHistory, saveAttendance };

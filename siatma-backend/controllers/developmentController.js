const pool = require("../config/db");

const isPositiveId = (value) =>
  (typeof value === "number" && Number.isSafeInteger(value) && value > 0) ||
  (typeof value === "string" && /^[1-9]\d*$/.test(value));

const getAuthorizedStudent = async (studentId, user) => {
  const [students] = await pool.execute(
    `SELECT s.id, s.parent_id, c.teacher_id
     FROM students s
     LEFT JOIN classes c ON c.id = s.class_id
     WHERE s.id = ?
     LIMIT 1`,
    [studentId]
  );
  const student = students[0];
  if (!student) return { status: 404 };
  if (
    (user.role === "guru" && Number(student.teacher_id) !== Number(user.id)) ||
    (user.role === "orangtua" && Number(student.parent_id) !== Number(user.id))
  ) {
    return { status: 403 };
  }
  return { student };
};

const getDevelopments = async (req, res) => {
  const { student_id: studentId } = req.query;
  if (!isPositiveId(studentId)) {
    return res.status(400).json({ message: "student_id wajib berupa ID positif." });
  }

  try {
    const access = await getAuthorizedStudent(studentId, req.user);
    if (access.status === 404) return res.status(404).json({ message: "Siswa tidak ditemukan." });
    if (access.status === 403) {
      return res.status(403).json({ message: "Anda tidak memiliki akses ke catatan siswa ini." });
    }

    const [rows] = await pool.execute(
      `SELECT d.id, d.student_id, d.category, d.note, d.created_at,
              u.name AS author_name
       FROM developments d
       LEFT JOIN users u ON u.id = d.author_id
       WHERE d.student_id = ?
       ORDER BY d.created_at DESC, d.id DESC`,
      [studentId]
    );
    return res.json(rows);
  } catch (error) {
    console.error("Gagal mengambil catatan perkembangan:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const createDevelopment = async (req, res) => {
  const {
    student_id: studentId,
    category,
    note,
  } = req.body || {};
  if (
    !isPositiveId(studentId) ||
    typeof category !== "string" ||
    !category.trim() ||
    category.trim().length > 100 ||
    typeof note !== "string" ||
    !note.trim()
  ) {
    return res.status(400).json({ message: "Siswa, kategori, dan catatan wajib diisi dengan benar." });
  }

  try {
    const access = await getAuthorizedStudent(studentId, req.user);
    if (access.status === 404) return res.status(404).json({ message: "Siswa tidak ditemukan." });
    if (access.status === 403) {
      return res.status(403).json({ message: "Anda tidak ditugaskan pada kelas siswa tersebut." });
    }

    const [result] = await pool.execute(
      "INSERT INTO developments (student_id, author_id, category, note) VALUES (?, ?, ?, ?)",
      [studentId, req.user.id, category.trim(), note.trim()]
    );
    return res.status(201).json({
      message: "Catatan perkembangan berhasil disimpan.",
      development: {
        id: result.insertId,
        student_id: Number(studentId),
        category: category.trim(),
        note: note.trim(),
      },
    });
  } catch (error) {
    console.error("Gagal menyimpan catatan perkembangan:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

module.exports = { getDevelopments, createDevelopment };

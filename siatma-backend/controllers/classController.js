const pool = require("../config/db");

const isPositiveId = (value) =>
  (typeof value === "number" && Number.isSafeInteger(value) && value > 0) ||
  (typeof value === "string" && /^[1-9]\d*$/.test(value));

const getAllClasses = async (req, res) => {
  try {
    let scope = "";
    let params = [];
    if (req.user.role === "guru") {
      scope = "WHERE c.teacher_id = ?";
      params = [req.user.id];
    } else if (req.user.role === "orangtua") {
      scope = `WHERE EXISTS (
        SELECT 1 FROM students child
        WHERE child.class_id = c.id AND child.parent_id = ?
      )`;
      params = [req.user.id];
    }

    // Jumlah siswa dan guru pengampu diambil langsung dari relasi database.
    const [classes] = await pool.execute(
      `SELECT c.id, c.name, c.level, c.academic_year, c.status, c.teacher_id,
              u.name AS teacher_name, COUNT(s.id) AS student_count
       FROM classes c
       LEFT JOIN users u ON u.id = c.teacher_id AND u.role = 'guru'
       LEFT JOIN students s ON s.class_id = c.id
       ${scope}
       GROUP BY c.id, c.name, c.level, c.academic_year, c.status, c.teacher_id, u.name
       ORDER BY c.name ASC`,
      params
    );

    return res.json(classes);
  } catch (error) {
    console.error("Gagal mengambil data kelas:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const createClass = async (req, res) => {
  const {
    name,
    level,
    academic_year: academicYear = "",
    status = "Aktif",
    teacher_id: teacherId = null,
  } = req.body || {};

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof level !== "string" ||
    !level.trim() ||
    typeof academicYear !== "string" ||
    !["Aktif", "Draft"].includes(status) ||
    (teacherId !== null && !isPositiveId(teacherId))
  ) {
    return res.status(400).json({ message: "Data kelas tidak valid." });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    // Pastikan guru yang dipilih benar-benar memiliki role guru sebelum mengaitkannya.
    if (teacherId !== null) {
      const [teachers] = await connection.execute(
        "SELECT id FROM users WHERE id = ? AND role = 'guru' LIMIT 1",
        [teacherId]
      );
      if (teachers.length === 0) {
        return res.status(400).json({ message: "Guru pengampu tidak ditemukan." });
      }
    }

    const [result] = await connection.execute(
      `INSERT INTO classes (name, level, academic_year, status, teacher_id)
       VALUES (?, ?, ?, ?, ?)`,
      [name.trim(), level.trim(), academicYear.trim(), status, teacherId]
    );

    return res.status(201).json({
      message: "Data kelas berhasil ditambahkan.",
      class: {
        id: result.insertId,
        name: name.trim(),
        level: level.trim(),
        academic_year: academicYear.trim(),
        status,
        teacher_id: teacherId,
      },
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Nama kelas sudah digunakan pada tahun ajaran ini." });
    }
    console.error("Gagal menambahkan data kelas:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  } finally {
    if (connection) connection.release();
  }
};

const updateClass = async (req, res) => {
  const { id } = req.params;
  const {
    name,
    level,
    academic_year: academicYear,
    status,
    teacher_id: teacherId,
  } = req.body || {};

  if (
    !isPositiveId(id) ||
    typeof name !== "string" ||
    !name.trim() ||
    typeof level !== "string" ||
    !level.trim() ||
    typeof academicYear !== "string" ||
    !["Aktif", "Draft"].includes(status) ||
    (teacherId !== null && !isPositiveId(teacherId))
  ) {
    return res.status(400).json({ message: "Data kelas tidak valid." });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    if (teacherId !== null) {
      const [teachers] = await connection.execute(
        "SELECT id FROM users WHERE id = ? AND role = 'guru' LIMIT 1",
        [teacherId]
      );
      if (teachers.length === 0) {
        return res.status(400).json({ message: "Guru pengampu tidak ditemukan." });
      }
    }

    const [result] = await connection.execute(
      `UPDATE classes
       SET name = ?, level = ?, academic_year = ?, status = ?, teacher_id = ?
       WHERE id = ?`,
      [name.trim(), level.trim(), academicYear.trim(), status, teacherId, id]
    );
    if (result.affectedRows === 0) {
      const [existing] = await connection.execute(
        "SELECT id FROM classes WHERE id = ? LIMIT 1",
        [id]
      );
      if (existing.length === 0) {
        return res.status(404).json({ message: "Kelas tidak ditemukan." });
      }
    }
    return res.json({ message: "Data kelas berhasil diperbarui." });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Nama kelas sudah digunakan pada tahun ajaran ini." });
    }
    console.error("Gagal memperbarui data kelas:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  } finally {
    if (connection) connection.release();
  }
};

const deleteClass = async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) {
    return res.status(400).json({ message: "ID kelas tidak valid." });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [classes] = await connection.execute(
      "SELECT id FROM classes WHERE id = ? FOR UPDATE",
      [id]
    );
    if (classes.length === 0) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Kelas tidak ditemukan." });
    }

    const [students] = await connection.execute(
      "SELECT id FROM students WHERE class_id = ? LIMIT 1",
      [id]
    );
    if (students.length > 0) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({
        message: "Kelas tidak dapat dihapus karena masih memiliki siswa.",
      });
    }

    await connection.execute("DELETE FROM classes WHERE id = ?", [id]);
    await connection.commit();
    transactionStarted = false;
    return res.json({ message: "Data kelas berhasil dihapus." });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    console.error("Gagal menghapus data kelas:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  } finally {
    if (connection) connection.release();
  }
};

module.exports = {
  getAllClasses,
  createClass,
  updateClass,
  deleteClass,
};

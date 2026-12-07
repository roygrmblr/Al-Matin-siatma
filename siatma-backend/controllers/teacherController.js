const bcrypt = require("bcryptjs");
const pool = require("../config/db");

const isPositiveId = (value) =>
  (typeof value === "number" && Number.isSafeInteger(value) && value > 0) ||
  (typeof value === "string" && /^[1-9]\d*$/.test(value));

const getAllTeachers = async (req, res) => {
  try {
    // Profil guru berasal dari users ber-role guru; metadata opsional dimuat lewat LEFT JOIN.
    const [teachers] = await pool.execute(
      `SELECT u.id, tp.nip, u.name, u.email, tp.phone,
              c.id AS class_id, c.name AS class_name,
              COALESCE(tp.status, 'Aktif') AS status
       FROM users u
       LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
       LEFT JOIN classes c ON c.id = (
         SELECT MIN(assigned_class.id) FROM classes assigned_class
         WHERE assigned_class.teacher_id = u.id
       )
       WHERE u.role = 'guru'
       ORDER BY u.name ASC`
    );

    return res.json(teachers);
  } catch (error) {
    console.error("Gagal mengambil data guru:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const createTeacher = async (req, res) => {
  const {
    nip,
    name,
    email,
    password,
    phone = "",
    status = "Aktif",
    class_id: classId = null,
  } = req.body || {};

  if (
    typeof nip !== "string" ||
    !nip.trim() ||
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !email.trim() ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof password !== "string" ||
    password.length < 8 ||
    typeof phone !== "string" ||
    !["Aktif", "Tidak Aktif"].includes(status) ||
    (classId !== null && !isPositiveId(classId))
  ) {
    return res.status(400).json({
      message: "NIP, nama, email, dan password (minimal 8 karakter) wajib valid.",
    });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    if (classId !== null) {
      const [classes] = await connection.execute(
        "SELECT id FROM classes WHERE id = ? LIMIT 1",
        [classId]
      );
      if (classes.length === 0) {
        return res.status(400).json({ message: "Kelas tidak ditemukan." });
      }
    }

    const normalizedEmail = email.trim().toLowerCase();
    const hashedPassword = await bcrypt.hash(password, 10);
    // Pembuatan akun dan profil dibungkus satu transaksi agar tidak ada data parsial.
    await connection.beginTransaction();
    transactionStarted = true;
    const [userResult] = await connection.execute(
      "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, 'guru')",
      [name.trim(), normalizedEmail, hashedPassword]
    );
    const teacherId = userResult.insertId;

    await connection.execute(
      "INSERT INTO teacher_profiles (user_id, nip, phone, status) VALUES (?, ?, ?, ?)",
      [teacherId, nip.trim(), phone.trim() || null, status]
    );
    if (classId !== null) {
      await connection.execute(
        "UPDATE classes SET teacher_id = ? WHERE id = ?",
        [teacherId, classId]
      );
    }
    await connection.commit();
    transactionStarted = false;

    return res.status(201).json({
      message: "Data guru berhasil ditambahkan.",
      teacher: {
        id: teacherId,
        nip: nip.trim(),
        name: name.trim(),
        email: normalizedEmail,
        phone: phone.trim() || null,
        class_id: classId,
        status,
      },
    });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Email atau NIP sudah terdaftar." });
    }
    console.error("Gagal menambahkan data guru:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  } finally {
    if (connection) connection.release();
  }
};

const updateTeacher = async (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const { nip, name, email, phone, status, class_id: classId } = body;

  if (
    !isPositiveId(id) ||
    typeof nip !== "string" ||
    !nip.trim() ||
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !email.trim() ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof phone !== "string" ||
    !["Aktif", "Tidak Aktif"].includes(status) ||
    (classId !== null && !isPositiveId(classId))
  ) {
    return res.status(400).json({ message: "Data guru tidak valid." });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    const [existingTeachers] = await connection.execute(
      "SELECT id FROM users WHERE id = ? AND role = 'guru' LIMIT 1",
      [id]
    );
    if (existingTeachers.length === 0) {
      return res.status(404).json({ message: "Guru tidak ditemukan." });
    }

    if (classId !== null) {
      const [classes] = await connection.execute(
        "SELECT id FROM classes WHERE id = ? LIMIT 1",
        [classId]
      );
      if (classes.length === 0) {
        return res.status(400).json({ message: "Kelas tidak ditemukan." });
      }
    }

    await connection.beginTransaction();
    transactionStarted = true;
    const normalizedEmail = email.trim().toLowerCase();
    await connection.execute(
      "UPDATE users SET name = ?, email = ? WHERE id = ? AND role = 'guru'",
      [name.trim(), normalizedEmail, id]
    );

    await connection.execute(
      `INSERT INTO teacher_profiles (user_id, nip, phone, status)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        nip = VALUES(nip), phone = VALUES(phone), status = VALUES(status)`,
      [id, nip.trim(), phone.trim() || null, status]
    );
    await connection.execute(
      "UPDATE classes SET teacher_id = NULL WHERE teacher_id = ? AND id <> ?",
      [id, classId || 0]
    );
    if (classId !== null) {
      await connection.execute(
        "UPDATE classes SET teacher_id = ? WHERE id = ?",
        [id, classId]
      );
    }

    await connection.commit();
    transactionStarted = false;
    return res.json({ message: "Data guru berhasil diperbarui." });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Email atau NIP sudah terdaftar." });
    }
    console.error("Gagal memperbarui data guru:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  } finally {
    if (connection) connection.release();
  }
};

const deleteTeacher = async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) {
    return res.status(400).json({ message: "ID guru tidak valid." });
  }

  try {
    const [result] = await pool.execute(
      "DELETE FROM users WHERE id = ? AND role = 'guru'",
      [id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Guru tidak ditemukan." });
    }
    return res.json({ message: "Data guru berhasil dihapus." });
  } catch (error) {
    console.error("Gagal menghapus data guru:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

module.exports = {
  getAllTeachers,
  createTeacher,
  updateTeacher,
  deleteTeacher,
};

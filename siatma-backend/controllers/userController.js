const bcrypt = require("bcryptjs");
const pool = require("../config/db");

const VALID_ROLES = new Set(["admin", "guru", "orangtua"]);

const isPositiveId = (value) =>
  (typeof value === "number" && Number.isSafeInteger(value) && value > 0) ||
  (typeof value === "string" && /^[1-9]\d*$/.test(value));

const getUsers = async (req, res) => {
  try {
    const [users] = await pool.execute(
      `SELECT u.id, u.name, u.email, u.role,
              (SELECT s.id FROM students s
               WHERE s.parent_id = u.id
               ORDER BY s.id ASC LIMIT 1) AS student_id
       FROM users u
       ORDER BY u.name ASC`
    );
    return res.json(users);
  } catch (error) {
    console.error("Gagal mengambil daftar akun:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const createUser = async (req, res) => {
  const { name, email, password, role, student_id: studentId } = req.body || {};
  const hasStudentId = studentId !== undefined && studentId !== null && studentId !== "";
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 150 ||
    typeof email !== "string" ||
    email.trim().length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof password !== "string" ||
    password.length < 8 ||
    !VALID_ROLES.has(role) ||
    (hasStudentId && (!isPositiveId(studentId) || role !== "orangtua"))
  ) {
    return res.status(400).json({
      message: "Nama, email, role, dan password minimal 8 karakter wajib valid.",
    });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const normalizedEmail = email.trim().toLowerCase();
    const hashedPassword = await bcrypt.hash(password, 10);
    const [result] = await connection.execute(
      "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
      [name.trim(), normalizedEmail, hashedPassword, role]
    );
    if (hasStudentId) {
      const [students] = await connection.execute(
        "SELECT id FROM students WHERE id = ? FOR UPDATE",
        [studentId]
      );
      if (students.length === 0) {
        await connection.rollback();
        transactionStarted = false;
        return res.status(404).json({ message: "Siswa yang dipilih tidak ditemukan." });
      }
      await connection.execute(
        "UPDATE students SET parent_id = ? WHERE id = ?",
        [result.insertId, studentId]
      );
    }

    await connection.commit();
    transactionStarted = false;
    return res.status(201).json({
      message: "Akun berhasil ditambahkan.",
      user: {
        id: result.insertId,
        name: name.trim(),
        email: normalizedEmail,
        role,
        student_id: hasStudentId ? studentId : null,
      },
    });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Email sudah terdaftar." });
    }
    console.error("Gagal menambahkan akun:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  } finally {
    if (connection) connection.release();
  }
};

const updateUser = async (req, res) => {
  const { id } = req.params;
  const { name, role, student_id: studentId } = req.body || {};
  const hasStudentId = studentId !== undefined && studentId !== null && studentId !== "";
  if (
    !isPositiveId(id) ||
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 150 ||
    !VALID_ROLES.has(role) ||
    (hasStudentId && (!isPositiveId(studentId) || role !== "orangtua"))
  ) {
    return res.status(400).json({ message: "ID, nama, atau role akun tidak valid." });
  }
  if (String(req.user.id) === String(id) && role !== "admin") {
    return res.status(400).json({ message: "Role admin pada akun yang sedang digunakan tidak dapat diubah." });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    const [users] = await connection.execute(
      "SELECT id, role FROM users WHERE id = ? FOR UPDATE",
      [id]
    );
    if (users.length === 0) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Akun tidak ditemukan." });
    }

    if (users[0].role === "admin" && role !== "admin") {
      const [admins] = await connection.execute(
        "SELECT id FROM users WHERE role = 'admin' FOR UPDATE"
      );
      if (admins.length <= 1) {
        await connection.rollback();
        transactionStarted = false;
        return res.status(409).json({ message: "Akun admin terakhir tidak dapat diubah rolenya." });
      }
    }

    await connection.execute(
      "UPDATE users SET name = ?, role = ? WHERE id = ?",
      [name.trim(), role, id]
    );
    if (hasStudentId) {
      const [students] = await connection.execute(
        "SELECT id FROM students WHERE id = ? FOR UPDATE",
        [studentId]
      );
      if (students.length === 0) {
        await connection.rollback();
        transactionStarted = false;
        return res.status(404).json({ message: "Siswa yang dipilih tidak ditemukan." });
      }
      await connection.execute(
        "UPDATE students SET parent_id = ? WHERE id = ?",
        [id, studentId]
      );
    }

    await connection.commit();
    transactionStarted = false;
    return res.json({
      message: "Akun berhasil diperbarui.",
      user: { id: users[0].id, name: name.trim(), role },
    });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    console.error("Gagal memperbarui akun:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  } finally {
    if (connection) connection.release();
  }
};

const changePassword = async (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (
    typeof oldPassword !== "string" ||
    !oldPassword ||
    typeof newPassword !== "string" ||
    newPassword.length < 8 ||
    Buffer.byteLength(newPassword, "utf8") > 72
  ) {
    return res.status(400).json({
      message: "Password lama wajib diisi dan password baru harus 8-72 byte.",
    });
  }
  if (oldPassword === newPassword) {
    return res.status(400).json({ message: "Password baru harus berbeda dari password lama." });
  }

  try {
    const [users] = await pool.execute(
      "SELECT password FROM users WHERE id = ? LIMIT 1",
      [req.user.id]
    );
    if (users.length === 0) {
      return res.status(404).json({ message: "Akun tidak ditemukan." });
    }
    const passwordMatches = await bcrypt.compare(oldPassword, users[0].password);
    if (!passwordMatches) {
      return res.status(400).json({ message: "Password lama salah." });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await pool.execute(
      "UPDATE users SET password = ? WHERE id = ?",
      [hashedPassword, req.user.id]
    );
    return res.json({ message: "Password berhasil diubah." });
  } catch (error) {
    console.error("Gagal mengubah password:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const deleteUser = async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) {
    return res.status(400).json({ message: "ID akun tidak valid." });
  }
  if (String(req.user.id) === String(id)) {
    return res.status(400).json({ message: "Akun yang sedang digunakan tidak dapat dihapus." });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    const [users] = await connection.execute(
      "SELECT id, role FROM users WHERE id = ? FOR UPDATE",
      [id]
    );
    if (users.length === 0) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Akun tidak ditemukan." });
    }

    if (users[0].role === "admin") {
      const [admins] = await connection.execute(
        "SELECT id FROM users WHERE role = 'admin' FOR UPDATE"
      );
      if (admins.length <= 1) {
        await connection.rollback();
        transactionStarted = false;
        return res.status(409).json({ message: "Akun admin terakhir tidak dapat dihapus." });
      }
    }

    await connection.execute("DELETE FROM users WHERE id = ?", [id]);
    await connection.commit();
    transactionStarted = false;
    return res.json({ message: "Akun berhasil dihapus." });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    console.error("Gagal menghapus akun:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  } finally {
    if (connection) connection.release();
  }
};

module.exports = { getUsers, createUser, updateUser, changePassword, deleteUser };

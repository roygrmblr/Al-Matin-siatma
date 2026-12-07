const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../config/db");

const VALID_ROLES = ["admin", "guru", "orangtua"];

const register = async (req, res) => {
  const { name, email, password, role } = req.body || {};

  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string" ||
    typeof role !== "string" ||
    !name.trim() ||
    !email.trim() ||
    !password ||
    !VALID_ROLES.includes(role)
  ) {
    return res.status(400).json({ message: "Data registrasi tidak valid." });
  }

  if (role !== "orangtua") {
    return res.status(403).json({
      message: "Registrasi publik hanya tersedia untuk role orangtua.",
    });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const hashedPassword = await bcrypt.hash(password, 10);
    const [result] = await pool.execute(
      "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
      [name.trim(), normalizedEmail, hashedPassword, role]
    );

    return res.status(201).json({
      message: "Registrasi berhasil.",
      user: {
        id: result.insertId,
        name: name.trim(),
        email: normalizedEmail,
        role,
      },
    });
  } catch (error) {
    // Email yang sudah terdaftar ditangani sebagai konflik, bukan error server.
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Email sudah terdaftar." });
    }

    console.error("Gagal mendaftarkan user:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const login = async (req, res) => {
  const { email, password } = req.body || {};

  if (typeof email !== "string" || typeof password !== "string") {
    return res.status(400).json({ message: "Email dan password wajib diisi." });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const [users] = await pool.execute(
      "SELECT id, name, email, password, role FROM users WHERE email = ? LIMIT 1",
      [normalizedEmail]
    );
    const user = users[0];

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Email atau password salah." });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    return res.json({
      message: "Login berhasil.",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Gagal login:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

module.exports = { register, login };

const jwt = require("jsonwebtoken");
const pool = require("../config/db");

const verifyToken = async (req, res, next) => {
  const authorization = req.headers.authorization;
  const [scheme, token] = authorization ? authorization.split(" ") : [];

  if (scheme !== "Bearer" || !token) {
    return res.status(403).json({ message: "Token autentikasi wajib diisi." });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return res.status(401).json({ message: "Token tidak valid atau kedaluwarsa." });
  }

  if (!payload || !Number.isSafeInteger(Number(payload.id))) {
    return res.status(401).json({ message: "Token tidak valid atau kedaluwarsa." });
  }

  try {
    const [users] = await pool.execute(
      "SELECT id, role FROM users WHERE id = ? LIMIT 1",
      [payload.id]
    );
    if (users.length === 0) {
      return res.status(401).json({ message: "Akun tidak lagi tersedia." });
    }

    req.user = Object.assign({}, payload, {
      id: users[0].id,
      role: users[0].role,
    });
    return next();
  } catch (error) {
    console.error("Gagal memverifikasi akun:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const isAdminOrGuru = (req, res, next) => {
  if (!req.user || !["admin", "guru"].includes(req.user.role)) {
    return res.status(403).json({ message: "Akses khusus admin atau guru." });
  }

  return next();
};

const isAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ message: "Akses khusus admin." });
  }

  return next();
};

const isOrangTua = (req, res, next) => {
  if (!req.user || req.user.role !== "orangtua") {
    return res.status(403).json({ message: "Akses khusus orangtua." });
  }

  return next();
};

module.exports = { verifyToken, isAdmin, isAdminOrGuru, isOrangTua };

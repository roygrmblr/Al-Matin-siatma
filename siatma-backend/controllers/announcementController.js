const pool = require("../config/db");

const VALID_TARGETS = new Set(["semua", "guru", "orang-tua", "kelas"]);
const VALID_STATUSES = new Set(["Aktif", "Draft"]);

const isPositiveId = (value) =>
  (typeof value === "number" && Number.isSafeInteger(value) && value > 0) ||
  (typeof value === "string" && /^[1-9]\d*$/.test(value));

const isValidDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const getAnnouncements = async (req, res) => {
  try {
    let visibility = "";
    let params = [];
    if (req.user.role === "guru") {
      visibility = `WHERE a.status = 'Aktif'
                    AND (a.target IN ('semua', 'guru')
                         OR (a.target = 'kelas' AND c.teacher_id = ?))`;
      params = [req.user.id];
    } else if (req.user.role === "orangtua") {
      visibility = `WHERE a.status = 'Aktif'
                    AND (a.target IN ('semua', 'orang-tua')
                         OR (a.target = 'kelas' AND EXISTS (
                           SELECT 1 FROM students child
                           WHERE child.class_id = a.class_id AND child.parent_id = ?
                         )))`;
      params = [req.user.id];
    }

    const [announcements] = await pool.execute(
      `SELECT a.id, a.title AS judul, a.content AS isi,
              a.publish_date AS tanggal, a.target, c.name AS kelas,
              a.status, u.name AS author
       FROM announcements a
       LEFT JOIN classes c ON c.id = a.class_id
       LEFT JOIN users u ON u.id = a.author_id
       ${visibility}
       ORDER BY a.publish_date DESC, a.id DESC`,
      params
    );
    return res.json(announcements);
  } catch (error) {
    console.error("Gagal mengambil pengumuman:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const createAnnouncement = async (req, res) => {
  const {
    judul,
    isi,
    target = "semua",
    class_id: classId = null,
    tanggal,
    status = "Aktif",
  } = req.body || {};
  const publishDate = tanggal || new Date().toISOString().slice(0, 10);

  if (
    typeof judul !== "string" ||
    !judul.trim() ||
    typeof isi !== "string" ||
    !isi.trim() ||
    !VALID_TARGETS.has(target) ||
    !VALID_STATUSES.has(status) ||
    !isValidDate(publishDate) ||
    (target === "kelas" ? !isPositiveId(classId) : classId !== null)
  ) {
    return res.status(400).json({ message: "Data pengumuman tidak valid." });
  }

  if (req.user.role === "guru" && target !== "kelas") {
    return res.status(403).json({
      message: "Guru hanya dapat membuat pengumuman untuk kelas yang diampu.",
    });
  }

  try {
    if (target === "kelas") {
      const [classes] = await pool.execute(
        req.user.role === "guru"
          ? "SELECT id FROM classes WHERE id = ? AND teacher_id = ? LIMIT 1"
          : "SELECT id FROM classes WHERE id = ? LIMIT 1",
        req.user.role === "guru" ? [classId, req.user.id] : [classId]
      );
      if (classes.length === 0) {
        return res.status(req.user.role === "guru" ? 403 : 400).json({
          message: req.user.role === "guru"
            ? "Anda tidak ditugaskan pada kelas tersebut."
            : "Kelas tujuan tidak ditemukan.",
        });
      }
    }

    const [result] = await pool.execute(
      `INSERT INTO announcements
       (title, content, target, class_id, publish_date, status, author_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        judul.trim(),
        isi.trim(),
        target,
        target === "kelas" ? classId : null,
        publishDate,
        status,
        req.user.id,
      ]
    );
    return res.status(201).json({
      message: "Pengumuman berhasil dibuat.",
      announcement: {
        id: result.insertId,
        judul: judul.trim(),
        isi: isi.trim(),
        target,
        class_id: target === "kelas" ? classId : null,
        tanggal: publishDate,
        status,
      },
    });
  } catch (error) {
    console.error("Gagal menyimpan pengumuman:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

module.exports = { getAnnouncements, createAnnouncement };

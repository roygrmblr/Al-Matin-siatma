const pool = require("../config/db");

const ALLOWED_SETTINGS = {
  school_name: 200,
  school_address: 2000,
  principal_name: 150,
};

const getSettings = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      "SELECT setting_key, setting_value FROM settings"
    );
    const settings = {};
    rows.forEach(({ setting_key: key, setting_value: value }) => {
      settings[key] = value;
    });
    return res.json(settings);
  } catch (error) {
    console.error("Gagal mengambil pengaturan sekolah:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const saveSettings = async (req, res) => {
  const values = req.body;
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    return res.status(400).json({ message: "Data pengaturan tidak valid." });
  }

  const entries = Object.entries(values);
  if (
    entries.length === 0 ||
    entries.some(([key, value]) =>
      !Object.prototype.hasOwnProperty.call(ALLOWED_SETTINGS, key) ||
      typeof value !== "string" ||
      (key === "school_name" && !value.trim()) ||
      value.trim().length > ALLOWED_SETTINGS[key]
    )
  ) {
    return res.status(400).json({ message: "Nama, alamat, atau kepala sekolah tidak valid." });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    for (const [key, value] of entries) {
      await connection.execute(
        `INSERT INTO settings (setting_key, setting_value)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [key, value.trim()]
      );
    }
    await connection.commit();
    transactionStarted = false;
    return res.json({ message: "Pengaturan sekolah berhasil disimpan." });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    console.error("Gagal menyimpan pengaturan sekolah:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  } finally {
    if (connection) connection.release();
  }
};

module.exports = { getSettings, saveSettings };

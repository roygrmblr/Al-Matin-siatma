const pool = require("../config/db");

const isPositiveId = (value) =>
  (typeof value === "number" && Number.isSafeInteger(value) && value > 0) ||
  (typeof value === "string" && /^[1-9]\d*$/.test(value));

const isValidDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const getAllStudents = async (req, res) => {
  const { class_id: classId } = req.query;

  if (classId !== undefined && !isPositiveId(classId)) {
    return res.status(400).json({ message: "class_id harus berupa ID positif." });
  }

  try {
    let query = `
      SELECT s.id, s.nis, s.name, s.class_id, s.parent_id,
             c.name AS class_name,
             COALESCE(u.name, NULLIF(CONCAT_WS(' ', sp.father_name, sp.mother_name), '')) AS parent_name,
             sp.nik, sp.nickname, sp.birth_place, sp.birth_date, sp.gender, sp.address,
             sp.academic_year, COALESCE(sp.status, 'Aktif') AS status,
             sp.father_name, sp.mother_name, sp.parent_phone, sp.parent_email,
             sp.parent_address, s.created_at
      FROM students s
      LEFT JOIN users u ON u.id = s.parent_id AND u.role = 'orangtua'
      LEFT JOIN classes c ON c.id = s.class_id
      LEFT JOIN student_profiles sp ON sp.student_id = s.id
    `;
    const conditions = [];
    const params = [];

    if (req.user.role === "orangtua") {
      conditions.push("s.parent_id = ?");
      params.push(req.user.id);
    } else if (req.user.role === "guru") {
      conditions.push("s.class_id IN (SELECT id FROM classes WHERE teacher_id = ?)");
      params.push(req.user.id);
    }
    if (classId !== undefined) {
      conditions.push("s.class_id = ?");
      params.push(classId);
    }

    if (conditions.length) query += ` WHERE ${conditions.join(" AND ")}`;
    query += " ORDER BY s.name ASC";

    const [students] = await pool.execute(query, params);
    return res.json(students);
  } catch (error) {
    console.error("Gagal mengambil data siswa:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const getStudentById = async (req, res) => {
  const { id } = req.params;

  if (!isPositiveId(id)) {
    return res.status(400).json({ message: "ID siswa tidak valid." });
  }

  try {
    let accessScope = "";
    let params = [id];
    if (req.user.role === "orangtua") {
      accessScope = " AND s.parent_id = ?";
      params.push(req.user.id);
    } else if (req.user.role === "guru") {
      accessScope = " AND s.class_id IN (SELECT id FROM classes WHERE teacher_id = ?)";
      params.push(req.user.id);
    }
    const [students] = await pool.execute(
      `SELECT s.id, s.nis, s.name, s.class_id, s.parent_id,
              c.name AS class_name,
              COALESCE(u.name, NULLIF(CONCAT_WS(' ', sp.father_name, sp.mother_name), '')) AS parent_name,
              sp.nik, sp.nickname, sp.birth_place, sp.birth_date, sp.gender, sp.address,
              sp.academic_year, COALESCE(sp.status, 'Aktif') AS status,
              sp.father_name, sp.mother_name, sp.parent_phone, sp.parent_email,
              sp.parent_address, sp.photo, s.created_at
       FROM students s
       LEFT JOIN users u ON u.id = s.parent_id AND u.role = 'orangtua'
       LEFT JOIN classes c ON c.id = s.class_id
       LEFT JOIN student_profiles sp ON sp.student_id = s.id
       WHERE s.id = ?${accessScope}
       LIMIT 1`,
      params
    );

    if (students.length === 0) {
      return res.status(404).json({ message: "Siswa tidak ditemukan." });
    }

    return res.json(students[0]);
  } catch (error) {
    console.error("Gagal mengambil data siswa:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const createStudent = async (req, res) => {
  const {
    nis,
    name,
    class_id: classId = null,
    parent_id: parentId = null,
    nik = null,
    nickname = null,
    birth_place: birthPlace = null,
    birth_date: birthDate = null,
    gender = null,
    address = null,
    academic_year: academicYear = null,
    status = "Aktif",
    father_name: fatherName = null,
    mother_name: motherName = null,
    parent_phone: parentPhone = null,
    parent_email: parentEmail = null,
    parent_address: parentAddress = null,
    photo = null,
  } = req.body || {};

  if (
    typeof nis !== "string" ||
    !nis.trim() ||
    typeof name !== "string" ||
    !name.trim() ||
    (classId !== null && !isPositiveId(classId)) ||
    (parentId !== null && !isPositiveId(parentId)) ||
    !["Aktif", "Tidak Aktif"].includes(status)
  ) {
    return res.status(400).json({ message: "Data siswa tidak valid." });
  }

  const optionalTextFields = [
    nik, nickname, birthPlace, birthDate, gender, address, academicYear,
    fatherName, motherName, parentPhone, parentEmail, parentAddress,
    photo,
  ];
  if (optionalTextFields.some((value) => value !== null && typeof value !== "string")) {
    return res.status(400).json({ message: "Data profil siswa tidak valid." });
  }
  if (nik && !/^\d{16}$/.test(nik)) {
    return res.status(400).json({ message: "NIK harus 16 digit angka." });
  }
  if (photo && (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo) || photo.length > 2_800_000)) {
    return res.status(400).json({ message: "Format foto siswa tidak valid atau ukurannya terlalu besar." });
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
        return res.status(400).json({ message: "class_id tidak ditemukan." });
      }
    }

    await connection.beginTransaction();
    transactionStarted = true;
    const [result] = await connection.execute(
      "INSERT INTO students (nis, name, class_id, parent_id) VALUES (?, ?, ?, ?)",
      [nis.trim(), name.trim(), classId, parentId]
    );
    await connection.execute(
      `INSERT INTO student_profiles
       (student_id, nik, nickname, birth_place, birth_date, gender, address,
       academic_year, status, father_name, mother_name, parent_phone, parent_email, parent_address, photo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        result.insertId, nik, nickname, birthPlace, birthDate || null, gender, address,
        academicYear, status,         fatherName, motherName, parentPhone, parentEmail, parentAddress, photo,
      ]
    );
    await connection.commit();
    transactionStarted = false;

    return res.status(201).json({
      message: "Data siswa berhasil ditambahkan.",
      student: {
        id: result.insertId,
        nis: nis.trim(),
        name: name.trim(),
        class_id: classId,
        parent_id: parentId,
        class_name: null,
        nik,
        nickname,
        birth_place: birthPlace,
        birth_date: birthDate,
        gender,
        address,
        academic_year: academicYear,
        status,
        father_name: fatherName,
        mother_name: motherName,
        parent_phone: parentPhone,
        parent_email: parentEmail,
        parent_address: parentAddress,
        photo,
      },
    });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "NIS sudah terdaftar." });
    }

    if (error.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({ message: "class_id atau parent_id tidak ditemukan." });
    }

    console.error("Gagal menambahkan data siswa:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  } finally {
    if (connection) connection.release();
  }
};

const updateStudent = async (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const {
    nis,
    name,
    class_id: classId,
    status,
  } = body;

  if (
    !isPositiveId(id) ||
    typeof nis !== "string" ||
    !/^\d{7,}$/.test(nis.trim()) ||
    typeof name !== "string" ||
    !name.trim() ||
    (classId !== null && !isPositiveId(classId)) ||
    !["Aktif", "Tidak Aktif"].includes(status)
  ) {
    return res.status(400).json({ message: "Data siswa tidak valid." });
  }

  const profileFields = [
    "nik",
    "nickname",
    "birth_place",
    "birth_date",
    "gender",
    "address",
    "academic_year",
    "father_name",
    "mother_name",
    "parent_phone",
    "parent_email",
    "parent_address",
    "photo",
  ];
  if (profileFields.some((field) =>
    Object.prototype.hasOwnProperty.call(body, field) &&
    body[field] !== null &&
    typeof body[field] !== "string"
  )) {
    return res.status(400).json({ message: "Data profil siswa tidak valid." });
  }
  if (body.nik && !/^\d{16}$/.test(body.nik)) {
    return res.status(400).json({ message: "NIK harus 16 digit angka." });
  }
  if (
    body.birth_date !== undefined &&
    body.birth_date !== null &&
    body.birth_date !== "" &&
    !isValidDate(body.birth_date)
  ) {
    return res.status(400).json({ message: "Tanggal lahir tidak valid." });
  }
  if (
    body.photo &&
    (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(body.photo) ||
      body.photo.length > 2_800_000)
  ) {
    return res.status(400).json({ message: "Format foto siswa tidak valid atau ukurannya terlalu besar." });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    const [existingStudents] = await connection.execute(
      "SELECT id FROM students WHERE id = ? LIMIT 1",
      [id]
    );
    if (existingStudents.length === 0) {
      return res.status(404).json({ message: "Siswa tidak ditemukan." });
    }

    if (classId !== null) {
      const [classes] = await connection.execute(
        "SELECT id FROM classes WHERE id = ? LIMIT 1",
        [classId]
      );
      if (classes.length === 0) {
        return res.status(400).json({ message: "class_id tidak ditemukan." });
      }
    }

    await connection.beginTransaction();
    transactionStarted = true;
    await connection.execute(
      "UPDATE students SET nis = ?, name = ?, class_id = ? WHERE id = ?",
      [nis.trim(), name.trim(), classId, id]
    );

    const [profiles] = await connection.execute(
      "SELECT * FROM student_profiles WHERE student_id = ? FOR UPDATE",
      [id]
    );
    const existingProfile = profiles[0] || {};
    const profileValues = profileFields.map((field) => {
      if (!Object.prototype.hasOwnProperty.call(body, field)) {
        return existingProfile[field] ?? null;
      }
      if (field === "birth_date" && body[field] === "") return null;
      return body[field];
    });
    await connection.execute(
      `INSERT INTO student_profiles
       (student_id, nik, nickname, birth_place, birth_date, gender, address,
        academic_year, status, father_name, mother_name, parent_phone, parent_email,
        parent_address, photo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        nik = VALUES(nik), nickname = VALUES(nickname), birth_place = VALUES(birth_place),
        birth_date = VALUES(birth_date), gender = VALUES(gender), address = VALUES(address),
        academic_year = VALUES(academic_year), status = VALUES(status),
        father_name = VALUES(father_name), mother_name = VALUES(mother_name),
        parent_phone = VALUES(parent_phone), parent_email = VALUES(parent_email),
        parent_address = VALUES(parent_address), photo = VALUES(photo)`,
      [id, ...profileValues.slice(0, 7), status, ...profileValues.slice(7)]
    );
    await connection.commit();
    transactionStarted = false;

    return res.json({ message: "Data siswa berhasil diperbarui." });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "NIS sudah terdaftar." });
    }
    if (error.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({ message: "class_id tidak ditemukan." });
    }
    console.error("Gagal memperbarui data siswa:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  } finally {
    if (connection) connection.release();
  }
};

const deleteStudent = async (req, res) => {
  const { id } = req.params;
  if (!isPositiveId(id)) {
    return res.status(400).json({ message: "ID siswa tidak valid." });
  }

  try {
    const [result] = await pool.execute("DELETE FROM students WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Siswa tidak ditemukan." });
    }
    return res.json({ message: "Data siswa berhasil dihapus." });
  } catch (error) {
    console.error("Gagal menghapus data siswa:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

module.exports = {
  getAllStudents,
  getStudentById,
  createStudent,
  updateStudent,
  deleteStudent,
};

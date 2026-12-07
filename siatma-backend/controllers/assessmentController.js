const pool = require("../config/db");

const VALID_PERIODS = ["ganjil", "genap", "tahunan"];
const SCORE_CATEGORIES = {
  1: "absensi",
  2: "membaca",
  3: "menulis",
  4: "ujian",
};
const CATEGORY_IDS = {
  absensi: 1,
  membaca: 2,
  menulis: 3,
  ujian: 4,
};
const SCORE_WEIGHTS = {
  absensi: 0.15,
  membaca: 0.25,
  menulis: 0.25,
  ujian: 0.35,
};
const isPositiveId = (value) =>
  (typeof value === "number" && Number.isSafeInteger(value) && value > 0) ||
  (typeof value === "string" && /^[1-9]\d*$/.test(value));

const getRankings = async (req, res) => {
  const { category_id: categoryId, class_id: classId, period } = req.query;

  if (
    !isPositiveId(categoryId) ||
    !isPositiveId(classId) ||
    typeof period !== "string" ||
    !VALID_PERIODS.includes(period.toLowerCase())
  ) {
    return res.status(400).json({
      message: "category_id, class_id, dan period (ganjil/genap/tahunan) wajib valid.",
    });
  }

  const normalizedPeriod = period.toLowerCase();

  try {
    if (req.user.role === "guru") {
      const [assignedClasses] = await pool.execute(
        "SELECT id FROM classes WHERE id = ? AND teacher_id = ? LIMIT 1",
        [classId, req.user.id]
      );
      if (assignedClasses.length === 0) {
        return res.status(403).json({ message: "Anda tidak ditugaskan pada kelas tersebut." });
      }
    }

    if (req.user.role === "orangtua") {
      // Orangtua hanya boleh melihat ranking kelas yang memiliki anaknya.
      const [children] = await pool.execute(
        "SELECT 1 FROM students WHERE parent_id = ? AND class_id = ? LIMIT 1",
        [req.user.id, classId]
      );

      if (children.length === 0) {
        return res.status(403).json({ message: "Anda tidak memiliki anak di kelas tersebut." });
      }
    }

    // Rata-rata dihitung per siswa untuk kategori, kelas, dan periode yang diminta.
    // LIMIT 5 membatasi hasil ke lima nilai tertinggi; id menjadi pemecah nilai seri.
    const parentScope = req.user.role === "orangtua" ? " AND s.parent_id = ?" : "";
    const params = [categoryId, classId, normalizedPeriod];
    if (req.user.role === "orangtua") params.push(req.user.id);
    const [rows] = await pool.execute(
      `SELECT s.name AS student_name, s.class_id,
              ROUND(AVG(a.score), 2) AS score, a.period
       FROM assessments a
       INNER JOIN students s ON s.id = a.student_id
       WHERE a.category_id = ? AND s.class_id = ? AND a.period = ?${parentScope}
       GROUP BY s.id, s.name, s.class_id, a.period
       ORDER BY AVG(a.score) DESC, s.id ASC
       LIMIT 5`,
      params
    );

    const rankings = rows.map((row, index) => ({
      rank: index + 1,
      student_name: row.student_name,
      class_id: row.class_id,
      score: Number(row.score),
      period: row.period,
    }));

    return res.json(rankings);
  } catch (error) {
    console.error("Gagal mengambil ranking penilaian:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const getStudentAssessments = async (req, res) => {
  const { studentId } = req.params;
  if (!isPositiveId(studentId)) {
    return res.status(400).json({ message: "ID siswa tidak valid." });
  }

  try {
    const [students] = await pool.execute(
      `SELECT s.id, s.parent_id, c.teacher_id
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
      (req.user.role === "guru" && Number(student.teacher_id) !== Number(req.user.id)) ||
      (req.user.role === "orangtua" && Number(student.parent_id) !== Number(req.user.id))
    ) {
      return res.status(403).json({ message: "Anda tidak memiliki akses ke penilaian siswa ini." });
    }

    const [rows] = await pool.execute(
      `SELECT category_id, period, ROUND(AVG(score), 2) AS score,
              MAX(created_at) AS graded_at
       FROM assessments
       WHERE student_id = ?
       GROUP BY category_id, period
       ORDER BY MAX(created_at) DESC`,
      [studentId]
    );

    const byPeriod = new Map();
    rows.forEach((row) => {
      const period = String(row.period);
      if (!byPeriod.has(period)) {
        byPeriod.set(period, {
          period,
          scores: { absensi: null, membaca: null, menulis: null, ujian: null },
          finalScore: null,
          gradedAt: row.graded_at,
        });
      }
      const assessment = byPeriod.get(period);
      const category = SCORE_CATEGORIES[Number(row.category_id)];
      if (category) assessment.scores[category] = Number(row.score);
      if (row.graded_at > assessment.gradedAt) assessment.gradedAt = row.graded_at;
    });

    const assessments = Array.from(byPeriod.values()).map((assessment) => {
      const values = Object.values(assessment.scores);
      if (values.every((score) => score !== null)) {
        assessment.finalScore = Number(
          Object.entries(SCORE_WEIGHTS)
            .reduce((total, [category, weight]) => total + assessment.scores[category] * weight, 0)
            .toFixed(2)
        );
      }
      return assessment;
    });

    return res.json({ student_id: Number(studentId), assessments });
  } catch (error) {
    console.error("Gagal mengambil riwayat penilaian siswa:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

const replaceStudentAssessment = async (req, res) => {
  const { studentId } = req.params;
  const { period, scores } = req.body || {};
  const categories = Object.keys(CATEGORY_IDS);
  if (
    !isPositiveId(studentId) ||
    typeof period !== "string" ||
    !VALID_PERIODS.includes(period.toLowerCase()) ||
    !scores ||
    typeof scores !== "object" ||
    Array.isArray(scores) ||
    categories.some((category) =>
      typeof scores[category] !== "number" ||
      !Number.isFinite(scores[category]) ||
      scores[category] < 0 ||
      scores[category] > 100
    )
  ) {
    return res.status(400).json({ message: "Periode dan empat nilai (0-100) wajib diisi dengan benar." });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    const [students] = await connection.execute(
      `SELECT s.id, c.teacher_id
       FROM students s
       LEFT JOIN classes c ON c.id = s.class_id
       WHERE s.id = ?
       LIMIT 1`,
      [studentId]
    );
    if (students.length === 0) {
      return res.status(404).json({ message: "Siswa tidak ditemukan." });
    }
    if (req.user.role === "guru" && Number(students[0].teacher_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: "Anda tidak ditugaskan pada kelas siswa tersebut." });
    }

    await connection.beginTransaction();
    transactionStarted = true;
    await connection.execute(
      "DELETE FROM assessments WHERE student_id = ? AND period = ? AND category_id IN (1, 2, 3, 4)",
      [studentId, period.toLowerCase()]
    );
    const values = categories.map(() => "(?, ?, ?, ?)").join(", ");
    const parameters = categories.flatMap((category) => [
      studentId,
      CATEGORY_IDS[category],
      scores[category],
      period.toLowerCase(),
    ]);
    await connection.execute(
      `INSERT INTO assessments (student_id, category_id, score, period) VALUES ${values}`,
      parameters
    );
    await connection.commit();
    transactionStarted = false;

    const finalScore = Number(
      categories
        .reduce((total, category) => total + scores[category] * SCORE_WEIGHTS[category], 0)
        .toFixed(2)
    );
    return res.json({
      message: "Penilaian berhasil disimpan.",
      assessment: {
        student_id: Number(studentId),
        period: period.toLowerCase(),
        scores,
        finalScore,
      },
    });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    console.error("Gagal menyimpan penilaian siswa:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  } finally {
    if (connection) connection.release();
  }
};

const createAssessment = async (req, res) => {
  const {
    student_id: studentId,
    category_id: categoryId,
    score,
    period,
  } = req.body || {};
  const hasValidScoreType =
    typeof score === "number" ||
    (typeof score === "string" && score.trim() !== "");
  const numericScore = typeof score === "number" ? score : Number(score);

  if (
    !isPositiveId(studentId) ||
    !isPositiveId(categoryId) ||
    !hasValidScoreType ||
    !Number.isFinite(numericScore) ||
    numericScore < 0 ||
    numericScore > 999.99 ||
    typeof period !== "string" ||
    !VALID_PERIODS.includes(period.toLowerCase())
  ) {
    return res.status(400).json({ message: "Data penilaian tidak valid." });
  }

  try {
    const normalizedPeriod = period.toLowerCase();
    const [students] = await pool.execute(
      `SELECT s.id, c.teacher_id
       FROM students s
       LEFT JOIN classes c ON c.id = s.class_id
       WHERE s.id = ?
       LIMIT 1`,
      [studentId]
    );
    if (students.length === 0) {
      return res.status(404).json({ message: "Siswa tidak ditemukan." });
    }
    if (req.user.role === "guru" && Number(students[0].teacher_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: "Anda tidak ditugaskan pada kelas siswa tersebut." });
    }

    const [result] = await pool.execute(
      `INSERT INTO assessments (student_id, category_id, score, period)
       VALUES (?, ?, ?, ?)`,
      [studentId, categoryId, numericScore, normalizedPeriod]
    );

    return res.status(201).json({
      message: "Penilaian berhasil ditambahkan.",
      assessment: {
        id: result.insertId,
        student_id: studentId,
        category_id: categoryId,
        score: numericScore,
        period: normalizedPeriod,
      },
    });
  } catch (error) {
    if (error.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({ message: "student_id tidak ditemukan." });
    }

    console.error("Gagal menambahkan penilaian:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

module.exports = {
  getRankings,
  getStudentAssessments,
  replaceStudentAssessment,
  createAssessment,
};

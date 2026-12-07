const pool = require("../config/db");

const SCORE_CATEGORIES = {
  1: "absensi",
  2: "membaca",
  3: "menulis",
  4: "ujian",
};

const EMPTY_ATTENDANCE = () => ({ hadir: 0, sakit: 0, izin: 0, alpa: 0 });

const getLatestAnnouncements = async (classIds, role, userId) => {
  let query = `SELECT a.id, a.title AS judul, a.content AS isi,
                      a.publish_date AS tanggal, a.target, c.name AS kelas
               FROM announcements a
               LEFT JOIN classes c ON c.id = a.class_id
               WHERE a.status = 'Aktif'`;
  const params = [];

  if (role === "orangtua") {
    if (classIds.length) {
      query += ` AND (a.target IN ('semua', 'orang-tua')
                 OR (a.target = 'kelas' AND a.class_id IN (${classIds.map(() => "?").join(", ")})))`;
      params.push(...classIds);
    } else {
      query += " AND a.target IN ('semua', 'orang-tua')";
    }
  } else if (role === "guru") {
    query += ` AND (a.target IN ('semua', 'guru')
               OR (a.target = 'kelas' AND c.teacher_id = ?))`;
    params.push(userId);
  }

  query += " ORDER BY a.publish_date DESC, a.id DESC LIMIT 3";
  const [announcements] = await pool.execute(query, params);
  return announcements;
};

const getParentStats = async (req, res) => {
  const [[today]] = await pool.execute(
    "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today, DATE_FORMAT(CURDATE(), '%Y-%m-01') AS month_start"
  );
  const [children] = await pool.execute(
    `SELECT s.id, s.nis, s.name, s.class_id, c.name AS class_name
     FROM students s
     LEFT JOIN classes c ON c.id = s.class_id
     WHERE s.parent_id = ?
     ORDER BY s.name ASC`,
    [req.user.id]
  );
  const childIds = children.map((child) => child.id);
  const attendanceByChild = new Map();
  const latestAssessmentByChild = new Map();

  if (childIds.length) {
    const placeholders = childIds.map(() => "?").join(", ");
    const [attendance] = await pool.execute(
      `SELECT student_id, LOWER(status) AS status,
              SUM(\`date\` = CURDATE()) AS today_count,
              SUM(\`date\` >= ?) AS month_count
       FROM attendance
       WHERE student_id IN (${placeholders}) AND \`date\` >= ?
       GROUP BY student_id, LOWER(status)`,
      [today.month_start, ...childIds, today.month_start]
    );

    attendance.forEach((row) => {
      const key = String(row.student_id);
      if (!attendanceByChild.has(key)) {
        attendanceByChild.set(key, { todayStatus: null, month: EMPTY_ATTENDANCE() });
      }
      const summary = attendanceByChild.get(key);
      if (Number(row.today_count) > 0) summary.todayStatus = row.status;
      if (Object.prototype.hasOwnProperty.call(summary.month, row.status)) {
        summary.month[row.status] = Number(row.month_count);
      }
    });

    const [assessmentRows] = await pool.execute(
      `SELECT student_id, category_id, period,
              ROUND(AVG(score), 2) AS score, MAX(created_at) AS graded_at
       FROM assessments
       WHERE student_id IN (${placeholders})
       GROUP BY student_id, category_id, period
       ORDER BY MAX(created_at) DESC`,
      childIds
    );
    assessmentRows.forEach((row) => {
      const key = String(row.student_id);
      let assessment = latestAssessmentByChild.get(key);
      if (!assessment) {
        assessment = {
          period: row.period,
          gradedAt: row.graded_at,
          scores: { absensi: null, membaca: null, menulis: null, ujian: null },
        };
        latestAssessmentByChild.set(key, assessment);
      }
      if (row.period !== assessment.period) return;
      const category = SCORE_CATEGORIES[Number(row.category_id)];
      if (category) assessment.scores[category] = Number(row.score);
      if (row.graded_at > assessment.gradedAt) assessment.gradedAt = row.graded_at;
    });
  }

  const parentChildren = children.map((child) => {
    const attendance = attendanceByChild.get(String(child.id)) || {
      todayStatus: null,
      month: EMPTY_ATTENDANCE(),
    };
    const assessment = latestAssessmentByChild.get(String(child.id)) || null;
    if (assessment) {
      const scores = assessment.scores;
      assessment.finalScore = Object.values(scores).every((score) => score !== null)
        ? Number((
            scores.absensi * 0.15 +
            scores.membaca * 0.25 +
            scores.menulis * 0.25 +
            scores.ujian * 0.35
          ).toFixed(2))
        : null;
    }
    return {
      id: child.id,
      nis: child.nis,
      name: child.name,
      class_id: child.class_id,
      class_name: child.class_name,
      attendanceToday: attendance.todayStatus,
      monthAttendance: attendance.month,
      latestAssessment: assessment,
    };
  });
  const announcements = await getLatestAnnouncements(
    parentChildren.map((child) => child.class_id).filter(Boolean),
    "orangtua",
    req.user.id
  );

  return res.json({
    role: "orangtua",
    date: today.today,
    children: parentChildren,
    child: parentChildren[0] || null,
    announcements,
  });
};

const getSchoolStats = async (req, res) => {
  const isTeacher = req.user.role === "guru";
  const [classes] = await pool.execute(
    `SELECT c.id, c.name, c.teacher_id, COUNT(s.id) AS student_count
     FROM classes c
     LEFT JOIN students s ON s.class_id = c.id
     ${isTeacher ? "WHERE c.teacher_id = ?" : ""}
     GROUP BY c.id, c.name, c.teacher_id
     ORDER BY c.name ASC`,
    isTeacher ? [req.user.id] : []
  );
  const classIds = classes.map((schoolClass) => schoolClass.id);
  const attendanceByClass = new Map();

  if (classIds.length) {
    const [attendance] = await pool.execute(
      `SELECT s.class_id, LOWER(a.status) AS status, COUNT(*) AS total
       FROM attendance a
       INNER JOIN students s ON s.id = a.student_id
       WHERE s.class_id IN (${classIds.map(() => "?").join(", ")})
         AND a.\`date\` = CURDATE()
       GROUP BY s.class_id, LOWER(a.status)`,
      classIds
    );
    attendance.forEach((row) => {
      const classId = String(row.class_id);
      if (!attendanceByClass.has(classId)) attendanceByClass.set(classId, EMPTY_ATTENDANCE());
      attendanceByClass.get(classId)[row.status] = Number(row.total);
    });
  }

  const classStats = classes.map((schoolClass) => ({
    id: schoolClass.id,
    name: schoolClass.name,
    student_count: Number(schoolClass.student_count),
    attendance: attendanceByClass.get(String(schoolClass.id)) || EMPTY_ATTENDANCE(),
  }));
  const absensiHariIni = classStats.reduce((summary, schoolClass) => {
    Object.keys(summary).forEach((status) => {
      summary[status] += schoolClass.attendance[status];
    });
    return summary;
  }, EMPTY_ATTENDANCE());

  const [[counts]] = await pool.execute(
    `SELECT (SELECT COUNT(*) FROM students) AS students,
            (SELECT COUNT(*) FROM users WHERE role = 'guru') AS teachers,
            (SELECT COUNT(*) FROM classes) AS classes,
            DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today`
  );
  const announcements = await getLatestAnnouncements([], req.user.role, req.user.id);

  return res.json({
    role: req.user.role,
    date: counts.today,
    totalSiswa: Number(counts.students),
    totalGuru: Number(counts.teachers),
    totalKelas: Number(counts.classes),
    kehadiranHariIni: absensiHariIni.hadir,
    absensiHariIni,
    classes: classStats,
    assignedClass: isTeacher ? classStats[0] || null : null,
    announcements,
  });
};

const getDashboardStats = async (req, res) => {
  try {
    if (req.user.role === "orangtua") return await getParentStats(req, res);
    return await getSchoolStats(req, res);
  } catch (error) {
    console.error("Gagal mengambil statistik dashboard:", error);
    return res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
};

module.exports = { getDashboardStats };

const express = require("express");
const attendanceController = require("../controllers/attendanceController");
const {
  verifyToken,
  isAdminOrGuru,
} = require("../middlewares/authMiddleware");

const router = express.Router();

router.use(verifyToken);
router.get("/student/:studentId", attendanceController.getStudentAttendanceHistory);
router.get("/", isAdminOrGuru, attendanceController.getAttendance);
router.post("/", isAdminOrGuru, attendanceController.saveAttendance);

module.exports = router;

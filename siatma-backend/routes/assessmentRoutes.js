const express = require("express");
const assessmentController = require("../controllers/assessmentController");
const {
  verifyToken,
  isAdminOrGuru,
} = require("../middlewares/authMiddleware");

const router = express.Router();

router.use(verifyToken);
router.get("/rankings", assessmentController.getRankings);
router.get("/student/:studentId", assessmentController.getStudentAssessments);
router.put("/student/:studentId", isAdminOrGuru, assessmentController.replaceStudentAssessment);
router.post("/", isAdminOrGuru, assessmentController.createAssessment);

module.exports = router;

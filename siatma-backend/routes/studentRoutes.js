const express = require("express");
const studentController = require("../controllers/studentController");
const {
  verifyToken,
  isAdminOrGuru,
  isAdmin,
} = require("../middlewares/authMiddleware");

const router = express.Router();

router.use(verifyToken);
router.get("/", studentController.getAllStudents);
router.get("/:id", studentController.getStudentById);
router.post("/", isAdminOrGuru, studentController.createStudent);
router.put("/:id", isAdmin, studentController.updateStudent);
router.delete("/:id", isAdmin, studentController.deleteStudent);

module.exports = router;

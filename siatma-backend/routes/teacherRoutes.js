const express = require("express");
const teacherController = require("../controllers/teacherController");
const { verifyToken, isAdmin } = require("../middlewares/authMiddleware");

const router = express.Router();

router.use(verifyToken);
router.get("/", isAdmin, teacherController.getAllTeachers);
router.post("/", isAdmin, teacherController.createTeacher);
router.put("/:id", isAdmin, teacherController.updateTeacher);
router.delete("/:id", isAdmin, teacherController.deleteTeacher);

module.exports = router;

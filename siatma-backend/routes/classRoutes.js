const express = require("express");
const classController = require("../controllers/classController");
const { verifyToken, isAdmin } = require("../middlewares/authMiddleware");

const router = express.Router();

router.use(verifyToken);
router.get("/", classController.getAllClasses);
router.post("/", isAdmin, classController.createClass);
router.put("/:id", isAdmin, classController.updateClass);
router.delete("/:id", isAdmin, classController.deleteClass);

module.exports = router;

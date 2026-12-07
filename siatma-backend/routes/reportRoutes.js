const express = require("express");
const reportController = require("../controllers/reportController");
const { verifyToken, isAdminOrGuru } = require("../middlewares/authMiddleware");

const router = express.Router();

router.use(verifyToken, isAdminOrGuru);
router.get("/", reportController.getReports);

module.exports = router;

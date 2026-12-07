const express = require("express");
const announcementController = require("../controllers/announcementController");
const { verifyToken, isAdminOrGuru } = require("../middlewares/authMiddleware");

const router = express.Router();

router.use(verifyToken);
router.get("/", announcementController.getAnnouncements);
router.post("/", isAdminOrGuru, announcementController.createAnnouncement);

module.exports = router;

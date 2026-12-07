const express = require("express");
const settingsController = require("../controllers/settingsController");
const { verifyToken, isAdmin } = require("../middlewares/authMiddleware");

const router = express.Router();

router.use(verifyToken);
router.get("/", settingsController.getSettings);
router.post("/", isAdmin, settingsController.saveSettings);

module.exports = router;

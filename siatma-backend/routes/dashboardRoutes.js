const express = require("express");
const dashboardController = require("../controllers/dashboardController");
const { verifyToken } = require("../middlewares/authMiddleware");

const router = express.Router();

router.get("/stats", verifyToken, dashboardController.getDashboardStats);

module.exports = router;

const express = require("express");
const developmentController = require("../controllers/developmentController");
const { verifyToken, isAdminOrGuru } = require("../middlewares/authMiddleware");

const router = express.Router();

router.use(verifyToken);
router.get("/", developmentController.getDevelopments);
router.post("/", isAdminOrGuru, developmentController.createDevelopment);

module.exports = router;

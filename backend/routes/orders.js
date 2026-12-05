const express = require("express");
const router = express.Router();
const orderController = require("../controllers/orderController");
const protect = require("../middleware/auth");
const adminOnly = require("../middleware/admin");

router.post("/", protect, orderController.create);
router.get("/my", protect, orderController.myOrders);
router.patch("/:id/status", protect, adminOnly, orderController.updateStatus);
router.get("/:id", protect, orderController.getOne);

module.exports = router;
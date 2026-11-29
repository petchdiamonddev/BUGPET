const express = require("express");
const router = express.Router();
const verifyToken = require("../middleware/authentication");
const { Secret } = require("../models");
const {
  ForbiddenError,
  UnauthorizedError,
} = require("../helper/customErrors");

// เฉพาะ role = admin
router.get("/secret", verifyToken, async (req, res, next) => {
  try {
    if (!req.loggedUser) throw new UnauthorizedError();
    if (req.loggedUser.role !== "admin") {
      const err = new ForbiddenError("resource");
      err.message = "Admins only";
      throw err;
    }
    const secret = await Secret.findOne({ where: { name: "flag" } });
    res.json({ flag: secret.value });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

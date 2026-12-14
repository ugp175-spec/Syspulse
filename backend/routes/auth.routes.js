const express = require("express");
const router = express.Router();

const {
    registerUser,
    loginUser,
    getProfile
} = require("../controllers/auth.controller");

const {
    authenticateUser
} = require("../middleware/userAuth");

router.post("/register", registerUser);

router.post("/login", loginUser);

router.get("/me", authenticateUser, getProfile);

module.exports = router;
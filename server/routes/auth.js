const express = require('express');
const {
  register,
  login,
  getMe,
  logout,
  forgotPassword,
  markNotificationRead,
  deleteNotification
} = require('../controllers/auth');

const { protect } = require('../middleware/auth');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', protect, getMe);
router.get('/logout', protect, logout);
router.post('/forgot-password', forgotPassword);
router.post('/mark-notification-read', protect, markNotificationRead);
router.post('/delete-notification', protect, deleteNotification);

module.exports = router; 
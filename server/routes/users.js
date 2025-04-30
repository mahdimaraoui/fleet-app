const express = require('express');
const {
  getUsers,
  getUser,
  createUser,
  updateUser,
  deleteUser,
  getTechnicians
} = require('../controllers/users');

const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

// Get all technicians
router.get('/technicians', protect, getTechnicians);

router
  .route('/')
  .get(protect, authorize('Fleet Manager'), getUsers)
  .post(protect, authorize('Fleet Manager'), upload.handleUpload(upload.profilePicture), createUser);

router
  .route('/:id')
  .get(protect, getUser)
  .put(protect, authorize('Fleet Manager'), upload.handleUpload(upload.profilePicture), updateUser)
  .delete(protect, authorize('Fleet Manager'), deleteUser);

module.exports = router; 
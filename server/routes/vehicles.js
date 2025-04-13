const express = require('express');
const {
  getVehicles,
  getVehicle,
  createVehicle,
  updateVehicle,
  deleteVehicle,
  getDrivers,
  getAssignedVehicle
} = require('../controllers/vehicles');

const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

// Protect all routes
router.use(protect);

// Get assigned vehicle route (for drivers)
router.get('/assigned', authorize('Driver'), getAssignedVehicle);

// Get drivers list route should be before other routes
router.get('/drivers/list', authorize('Fleet Manager'), getDrivers);

router
  .route('/')
  .get(authorize('Fleet Manager', 'Technician'), getVehicles)
  .post(authorize('Fleet Manager'), upload.handleUpload(upload.vehiclePicture), createVehicle);

router
  .route('/:id')
  .get(authorize('Fleet Manager', 'Driver', 'Technician'), getVehicle)
  .put(authorize('Fleet Manager'), upload.handleUpload(upload.vehiclePicture), updateVehicle)
  .delete(authorize('Fleet Manager'), deleteVehicle);

module.exports = router; 
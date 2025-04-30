const express = require('express');
const {
  updateVehicleLocation,
  getActiveVehicleLocations,
  getVehicleLocationHistory,
  getLatestVehicleLocation,
  deleteVehicleLocationHistory
} = require('../controllers/vehicleLocations');

const router = express.Router();

// Middleware for authentication and authorization
const { protect, authorize } = require('../middleware/auth');

// All routes require authentication
router.use(protect);

// Routes for all authenticated users
router.route('/')
  .post(updateVehicleLocation)
  .get(getActiveVehicleLocations);

// Get latest location for a specific vehicle
router.get('/latest/:vehicleId', getLatestVehicleLocation);

// Routes for specific vehicle
router.route('/:vehicleId')
  .get(getVehicleLocationHistory)
  .delete(authorize('Admin', 'Fleet Manager'), deleteVehicleLocationHistory);

module.exports = router; 
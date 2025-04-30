const asyncHandler = require('../middleware/async');
const VehicleLocation = require('../models/VehicleLocation');
const Vehicle = require('../models/Vehicle');
const ErrorResponse = require('../utils/errorResponse');

// @desc    Update vehicle location
// @route   POST /api/vehicle-locations
// @access  Private
exports.updateVehicleLocation = asyncHandler(async (req, res) => {
  const { vehicleId, latitude, longitude, speed, heading } = req.body;

  // Validate data
  if (!vehicleId || !latitude || !longitude) {
    return res.status(400).json({
      success: false,
      message: 'Vehicle ID, latitude and longitude are required'
    });
  }

  // Validate that vehicle exists
  const vehicle = await Vehicle.findById(vehicleId);
  if (!vehicle) {
    return res.status(404).json({
      success: false,
      message: 'Vehicle not found'
    });
  }

  // Set any previous active location for this vehicle to inactive
  await VehicleLocation.updateMany(
    { vehicle: vehicleId, isActive: true },
    { isActive: false }
  );

  // Create new location record
  const vehicleLocation = await VehicleLocation.create({
    vehicle: vehicleId,
    latitude,
    longitude,
    speed: speed || 0,
    heading: heading || 0,
    timestamp: new Date(),
    isActive: true
  });

  res.status(201).json({
    success: true,
    data: vehicleLocation
  });
});

// @desc    Get all active vehicle locations
// @route   GET /api/vehicle-locations
// @access  Private
exports.getActiveVehicleLocations = asyncHandler(async (req, res) => {
  const locations = await VehicleLocation.find({ isActive: true })
    .populate('vehicle', 'licensePlate brand model status');

  res.status(200).json({
    success: true,
    count: locations.length,
    data: locations
  });
});

// @desc    Get vehicle location history
// @route   GET /api/vehicle-locations/:vehicleId
// @access  Private
exports.getVehicleLocationHistory = asyncHandler(async (req, res) => {
  const { vehicleId } = req.params;
  const { startDate, endDate, limit } = req.query;

  // Validate that vehicle exists
  const vehicle = await Vehicle.findById(vehicleId);
  if (!vehicle) {
    return res.status(404).json({
      success: false,
      message: 'Vehicle not found'
    });
  }

  // Build query
  const query = { vehicle: vehicleId };

  // Add date range if provided
  if (startDate && endDate) {
    query.timestamp = {
      $gte: new Date(startDate),
      $lte: new Date(endDate)
    };
  }

  // Execute query with limit if provided
  let locationQuery = VehicleLocation.find(query)
    .sort('-timestamp');

  if (limit) {
    locationQuery = locationQuery.limit(parseInt(limit));
  }

  const locations = await locationQuery;

  res.status(200).json({
    success: true,
    count: locations.length,
    data: locations
  });
});

// @desc    Get the latest location for a specific vehicle
// @route   GET /api/vehicle-locations/latest/:vehicleId
// @access  Private
exports.getLatestVehicleLocation = asyncHandler(async (req, res) => {
  const { vehicleId } = req.params;

  // Validate that vehicle exists
  const vehicle = await Vehicle.findById(vehicleId);
  if (!vehicle) {
    return res.status(404).json({
      success: false,
      message: 'Vehicle not found'
    });
  }

  const location = await VehicleLocation.findOne({ 
    vehicle: vehicleId,
    isActive: true 
  }).sort('-timestamp');

  if (!location) {
    return res.status(404).json({
      success: false,
      message: 'No active location found for this vehicle'
    });
  }

  res.status(200).json({
    success: true,
    data: location
  });
});

// @desc    Delete vehicle location history
// @route   DELETE /api/vehicle-locations/:vehicleId
// @access  Private (Admin, Fleet Manager)
exports.deleteVehicleLocationHistory = asyncHandler(async (req, res) => {
  const { vehicleId } = req.params;

  // Validate that vehicle exists
  const vehicle = await Vehicle.findById(vehicleId);
  if (!vehicle) {
    return res.status(404).json({
      success: false,
      message: 'Vehicle not found'
    });
  }

  // Delete all location records for this vehicle
  await VehicleLocation.deleteMany({ vehicle: vehicleId });

  res.status(200).json({
    success: true,
    message: 'Vehicle location history deleted successfully'
  });
}); 
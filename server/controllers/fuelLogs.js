const asyncHandler = require('../middleware/async');
const ErrorResponse = require('../utils/errorResponse');
const FuelLog = require('../models/FuelLog');
const Vehicle = require('../models/Vehicle');

// @desc    Get all fuel logs
// @route   GET /api/fuel-logs
// @access  Private (Fleet Manager, Driver)
exports.getFuelLogs = asyncHandler(async (req, res) => {
  let query;

  // If user is a driver, only show their vehicle's fuel logs
  if (req.user.role === 'Driver') {
    const vehicle = await Vehicle.findOne({ assignedDriver: req.user._id });
    if (!vehicle) {
      return res.status(404).json({
        success: false,
        message: 'No vehicle assigned to this driver'
      });
    }
    query = FuelLog.find({ vehicle: vehicle._id });
  } else {
    // For Fleet Manager, show all logs
    query = FuelLog.find();
  }

  // Add pagination
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const startIndex = (page - 1) * limit;
  const endIndex = page * limit;
  const total = await FuelLog.countDocuments(query);

  query = query.skip(startIndex).limit(limit).sort('-date');

  // Execute query
  const fuelLogs = await query.populate({
    path: 'vehicle',
    select: 'brand model licensePlate'
  });

  // Pagination result
  const pagination = {};

  if (endIndex < total) {
    pagination.next = {
      page: page + 1,
      limit
    };
  }

  if (startIndex > 0) {
    pagination.prev = {
      page: page - 1,
      limit
    };
  }

  res.status(200).json({
    success: true,
    count: fuelLogs.length,
    pagination,
    data: fuelLogs
  });
});

// @desc    Get single fuel log
// @route   GET /api/fuel-logs/:id
// @access  Private (Fleet Manager, Driver)
exports.getFuelLog = asyncHandler(async (req, res) => {
  const fuelLog = await FuelLog.findById(req.params.id).populate({
    path: 'vehicle',
    select: 'brand model licensePlate'
  });

  if (!fuelLog) {
    return res.status(404).json({
      success: false,
      message: 'Fuel log not found'
    });
  }

  // Make sure driver can only access their vehicle's fuel logs
  if (req.user.role === 'Driver') {
    const vehicle = await Vehicle.findOne({ assignedDriver: req.user._id });
    if (!vehicle || vehicle._id.toString() !== fuelLog.vehicle._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this fuel log'
      });
    }
  }

  res.status(200).json({
    success: true,
    data: fuelLog
  });
});

// @desc    Create new fuel log
// @route   POST /api/fuel-logs
// @access  Private (Driver)
exports.createFuelLog = asyncHandler(async (req, res) => {
  // Get driver's assigned vehicle
  const vehicle = await Vehicle.findOne({ assignedDriver: req.user._id });
  if (!vehicle) {
    return res.status(404).json({
      success: false,
      message: 'No vehicle assigned to this driver'
    });
  }

  // Add vehicle to request body
  req.body.vehicle = vehicle._id;
  req.body.driver = req.user._id;

  // Validate odometer reading
  if (vehicle.mileage && req.body.odometerReading <= vehicle.mileage) {
    return res.status(400).json({
      success: false,
      message: 'Odometer reading must be greater than the current vehicle mileage'
    });
  }

  // Create fuel log
  const fuelLog = await FuelLog.create(req.body);

  // Update vehicle mileage
  await Vehicle.findByIdAndUpdate(vehicle._id, {
    mileage: req.body.odometerReading
  });

  res.status(201).json({
    success: true,
    data: fuelLog
  });
});

// @desc    Update fuel log
// @route   PUT /api/fuel-logs/:id
// @access  Private (Driver)
exports.updateFuelLog = asyncHandler(async (req, res) => {
  let fuelLog = await FuelLog.findById(req.params.id);

  if (!fuelLog) {
    return res.status(404).json({
      success: false,
      message: 'Fuel log not found'
    });
  }

  // Make sure driver owns the fuel log
  if (fuelLog.driver.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to update this fuel log'
    });
  }

  // Don't allow updating vehicle or driver
  delete req.body.vehicle;
  delete req.body.driver;

  // Update fuel log
  fuelLog = await FuelLog.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true
  });

  res.status(200).json({
    success: true,
    data: fuelLog
  });
});

// @desc    Delete fuel log
// @route   DELETE /api/fuel-logs/:id
// @access  Private (Fleet Manager)
exports.deleteFuelLog = asyncHandler(async (req, res) => {
  const fuelLog = await FuelLog.findById(req.params.id);

  if (!fuelLog) {
    return res.status(404).json({
      success: false,
      message: 'Fuel log not found'
    });
  }

  await fuelLog.deleteOne();

  res.status(200).json({
    success: true,
    data: {}
  });
});

// @desc    Get recent fuel logs for a driver
// @route   GET /api/fuel-logs/recent
// @access  Private (Driver)
exports.getRecentFuelLogs = asyncHandler(async (req, res) => {
  // Get driver's assigned vehicle
  const vehicle = await Vehicle.findOne({ assignedDriver: req.user._id });
  if (!vehicle) {
    return res.status(404).json({
      success: false,
      message: 'No vehicle assigned to this driver'
    });
  }

  // Get recent fuel logs for the vehicle
  const fuelLogs = await FuelLog.find({ vehicle: vehicle._id })
    .sort('-date')
    .limit(5)
    .populate({
      path: 'vehicle',
      select: 'brand model licensePlate'
    });

  res.status(200).json({
    success: true,
    count: fuelLogs.length,
    data: fuelLogs
  });
}); 
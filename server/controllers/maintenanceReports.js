const MaintenanceReport = require('../models/MaintenanceReport');
const Vehicle = require('../models/Vehicle');
const User = require('../models/User');
const asyncHandler = require('../middleware/async');
const ErrorResponse = require('../utils/errorResponse');

// @desc    Get all maintenance reports
// @route   GET /api/maintenance-reports
// @access  Private (Fleet Manager, Driver)
exports.getMaintenanceReports = asyncHandler(async (req, res, next) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const startIndex = (page - 1) * limit;

  let query = {};

  // If user is a driver, only show their reports
  if (req.user.role === 'Driver') {
    query.driver = req.user._id;
  }

  // Add status filter if provided
  if (req.query.status) {
    query.status = req.query.status;
  }

  const reports = await MaintenanceReport.find(query)
    .populate('vehicle', 'brand model licensePlate')
    .populate('driver', 'fullName')
    .skip(startIndex)
    .limit(limit)
    .sort('-createdAt');

  const total = await MaintenanceReport.countDocuments(query);

  res.status(200).json({
    success: true,
    count: reports.length,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    },
    data: reports
  });
});

// @desc    Get single maintenance report
// @route   GET /api/maintenance-reports/:id
// @access  Private (Fleet Manager, Driver)
exports.getMaintenanceReport = asyncHandler(async (req, res, next) => {
  const report = await MaintenanceReport.findById(req.params.id)
    .populate('vehicle', 'brand model licensePlate')
    .populate('driver', 'fullName');

  if (!report) {
    return next(new ErrorResponse('Maintenance report not found', 404));
  }

  // Make sure user has access to this report
  if (req.user.role === 'Driver' && report.driver.toString() !== req.user._id.toString()) {
    return next(new ErrorResponse('Not authorized to access this report', 403));
  }

  res.status(200).json({
    success: true,
    data: report
  });
});

// @desc    Create maintenance report
// @route   POST /api/maintenance-reports
// @access  Private (Driver)
exports.createMaintenanceReport = asyncHandler(async (req, res, next) => {
  // Get driver's assigned vehicle
  const driver = await User.findById(req.user._id).populate('assignedVehicle');
  
  if (!driver.assignedVehicle) {
    return next(new ErrorResponse('No vehicle assigned to this driver', 400));
  }

  const report = await MaintenanceReport.create({
    ...req.body,
    driver: req.user._id,
    vehicle: driver.assignedVehicle._id,
    status: 'pending'
  });

  res.status(201).json({
    success: true,
    data: report
  });
});

// @desc    Update maintenance report
// @route   PUT /api/maintenance-reports/:id
// @access  Private (Fleet Manager)
exports.updateMaintenanceReport = asyncHandler(async (req, res, next) => {
  let report = await MaintenanceReport.findById(req.params.id);

  if (!report) {
    return next(new ErrorResponse('Maintenance report not found', 404));
  }

  // Don't allow changing the driver or vehicle
  delete req.body.driver;
  delete req.body.vehicle;

  report = await MaintenanceReport.findByIdAndUpdate(
    req.params.id,
    req.body,
    {
      new: true,
      runValidators: true
    }
  ).populate('vehicle', 'brand model licensePlate')
   .populate('driver', 'fullName');

  res.status(200).json({
    success: true,
    data: report
  });
});

// @desc    Delete maintenance report
// @route   DELETE /api/maintenance-reports/:id
// @access  Private (Fleet Manager)
exports.deleteMaintenanceReport = asyncHandler(async (req, res, next) => {
  const report = await MaintenanceReport.findById(req.params.id);

  if (!report) {
    return next(new ErrorResponse('Maintenance report not found', 404));
  }

  await report.deleteOne();

  res.status(200).json({
    success: true,
    data: {}
  });
}); 
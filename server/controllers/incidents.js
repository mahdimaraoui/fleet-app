const asyncHandler = require('../middleware/async');
const ErrorResponse = require('../utils/errorResponse');
const Incident = require('../models/Incident');
const Vehicle = require('../models/Vehicle');
const fs = require('fs').promises;
const path = require('path');

// @desc    Get all incidents
// @route   GET /api/incidents
// @access  Private (Fleet Manager, Driver)
exports.getIncidents = asyncHandler(async (req, res) => {
  let query;

  // If user is a driver, only show their vehicle's incidents
  if (req.user.role === 'Driver') {
    const vehicle = await Vehicle.findOne({ assignedDriver: req.user._id });
    if (!vehicle) {
      return res.status(404).json({
        success: false,
        message: 'No vehicle assigned to this driver'
      });
    }
    query = Incident.find({ vehicle: vehicle._id });
  } else {
    // For Fleet Manager, show all incidents
    query = Incident.find();
  }

  // Handle search functionality
  if (req.query.search) {
    const searchTerm = req.query.search;
    // Search in multiple fields with case-insensitive matching
    query = query.find({
      $or: [
        { type: { $regex: searchTerm, $options: 'i' } },
        { location: { $regex: searchTerm, $options: 'i' } },
        { description: { $regex: searchTerm, $options: 'i' } },
        { severity: { $regex: searchTerm, $options: 'i' } },
        { status: { $regex: searchTerm, $options: 'i' } }
      ]
    });
  }

  // Add pagination
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const startIndex = (page - 1) * limit;
  const endIndex = page * limit;
  const total = await Incident.countDocuments(query);

  query = query.skip(startIndex).limit(limit).sort('-date');

  // Execute query
  const incidents = await query.populate([
    {
      path: 'vehicle',
      select: 'brand model licensePlate'
    },
    {
      path: 'driver',
      select: 'fullName'
    }
  ]);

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
    count: incidents.length,
    total: total,
    pagination,
    data: incidents
  });
});

// @desc    Get single incident
// @route   GET /api/incidents/:id
// @access  Private (Fleet Manager, Driver)
exports.getIncident = asyncHandler(async (req, res) => {
  const incident = await Incident.findById(req.params.id).populate([
    {
      path: 'vehicle',
      select: 'brand model licensePlate'
    },
    {
      path: 'driver',
      select: 'fullName'
    }
  ]);

  if (!incident) {
    return res.status(404).json({
      success: false,
      message: 'Incident not found'
    });
  }

  // Make sure driver can only access their vehicle's incidents
  if (req.user.role === 'Driver') {
    const vehicle = await Vehicle.findOne({ assignedDriver: req.user._id });
    if (!vehicle || vehicle._id.toString() !== incident.vehicle._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this incident'
      });
    }
  }

  res.status(200).json({
    success: true,
    data: incident
  });
});

// @desc    Create new incident
// @route   POST /api/incidents
// @access  Private (Driver)
exports.createIncident = asyncHandler(async (req, res) => {
  // Get driver's assigned vehicle
  const vehicle = await Vehicle.findOne({ assignedDriver: req.user._id });
  if (!vehicle) {
    return res.status(404).json({
      success: false,
      message: 'No vehicle assigned to this driver'
    });
  }

  // Add vehicle and driver to request body
  req.body.vehicle = vehicle._id;
  req.body.driver = req.user._id;
  req.body.status = 'pending';

  // Handle photo uploads
  if (req.files && req.files.length > 0) {
    req.body.photos = req.files.map(file => file.filename);
  }

  // Create incident
  const incident = await Incident.create(req.body);

  res.status(201).json({
    success: true,
    data: incident
  });
});

// @desc    Update incident
// @route   PUT /api/incidents/:id
// @access  Private (Driver)
exports.updateIncident = asyncHandler(async (req, res) => {
  let incident = await Incident.findById(req.params.id);

  if (!incident) {
    return res.status(404).json({
      success: false,
      message: 'Incident not found'
    });
  }

  // Make sure driver owns the incident
  if (incident.driver.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to update this incident'
    });
  }

  // Don't allow updating vehicle, driver, or status
  delete req.body.vehicle;
  delete req.body.driver;
  delete req.body.status;

  // Handle photo uploads
  if (req.files && req.files.length > 0) {
    // Delete old photos
    if (incident.photos && incident.photos.length > 0) {
      for (const photo of incident.photos) {
        try {
          await fs.unlink(path.join(__dirname, '../uploads', photo));
        } catch (err) {
          console.error('Error deleting old photo:', err);
        }
      }
    }
    req.body.photos = req.files.map(file => file.filename);
  }

  // Update incident
  incident = await Incident.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true
  });

  res.status(200).json({
    success: true,
    data: incident
  });
});

// @desc    Delete incident
// @route   DELETE /api/incidents/:id
// @access  Private (Fleet Manager)
exports.deleteIncident = asyncHandler(async (req, res) => {
  const incident = await Incident.findById(req.params.id);

  if (!incident) {
    return res.status(404).json({
      success: false,
      message: 'Incident not found'
    });
  }

  // Delete photos if they exist
  if (incident.photos && incident.photos.length > 0) {
    for (const photo of incident.photos) {
      try {
        await fs.unlink(path.join(__dirname, '../uploads', photo));
      } catch (err) {
        console.error('Error deleting photo:', err);
      }
    }
  }

  await incident.deleteOne();

  res.status(200).json({
    success: true,
    data: {}
  });
});

// @desc    Get recent incidents for a driver
// @route   GET /api/incidents/recent
// @access  Private (Driver)
exports.getRecentIncidents = asyncHandler(async (req, res) => {
  // Get driver's assigned vehicle
  const vehicle = await Vehicle.findOne({ assignedDriver: req.user._id });
  if (!vehicle) {
    return res.status(404).json({
      success: false,
      message: 'No vehicle assigned to this driver'
    });
  }

  // Get recent incidents for the vehicle
  const incidents = await Incident.find({ vehicle: vehicle._id })
    .sort('-date')
    .limit(5)
    .populate([
      {
        path: 'vehicle',
        select: 'brand model licensePlate'
      },
      {
        path: 'driver',
        select: 'fullName'
      }
    ]);

  res.status(200).json({
    success: true,
    count: incidents.length,
    data: incidents
  });
});

// @desc    Add resolution to an incident
// @route   PUT /api/incidents/:id/resolve
// @access  Private (Fleet Manager)
exports.addResolution = asyncHandler(async (req, res) => {
  const { resolution } = req.body;

  if (!resolution) {
    return res.status(400).json({
      success: false,
      message: 'Please provide a resolution'
    });
  }

  const incident = await Incident.findById(req.params.id);

  if (!incident) {
    return res.status(404).json({
      success: false,
      message: 'Incident not found'
    });
  }

  incident.resolution = resolution;
  incident.status = 'resolved';
  incident.resolvedAt = Date.now();
  incident.resolvedBy = req.user._id;

  await incident.save();

  res.status(200).json({
    success: true,
    data: incident
  });
}); 
const asyncHandler = require('../middleware/async');
const ErrorResponse = require('../utils/errorResponse');
const MaintenanceContract = require('../models/MaintenanceContract');
const Vehicle = require('../models/Vehicle');
const User = require('../models/User');

// @desc    Get all maintenance contracts
// @route   GET /api/maintenance-contracts
// @access  Private (Admin, Fleet Manager, Technician)
exports.getMaintenanceContracts = asyncHandler(async (req, res, next) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const startIndex = (page - 1) * limit;

  const query = {};
  
  // Add filters if provided
  if (req.query.status) query.status = req.query.status;
  if (req.query.vehicleId) query.vehicle = req.query.vehicleId;
  if (req.query.technicianId) query.technician = req.query.technicianId;

  const contracts = await MaintenanceContract.find(query)
    .populate('vehicle', 'brand model licensePlate')
    .populate('technician', 'fullName')
    .skip(startIndex)
    .limit(limit)
    .sort('-createdAt');

  const total = await MaintenanceContract.countDocuments(query);

  res.status(200).json({
    success: true,
    count: contracts.length,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    },
    data: contracts
  });
});

// @desc    Get single maintenance contract
// @route   GET /api/maintenance-contracts/:id
// @access  Private (Admin, Fleet Manager, Technician)
exports.getMaintenanceContract = asyncHandler(async (req, res, next) => {
  const contract = await MaintenanceContract.findById(req.params.id)
    .populate('vehicle')
    .populate('technician', 'fullName email')
    .populate('workLogs.technician', 'fullName');

  if (!contract) {
    return res.status(404).json({
      success: false,
      error: 'Maintenance contract not found'
    });
  }

  // Transform attachment URLs to include full path
  if (contract.attachments && contract.attachments.length > 0) {
    contract.attachments = contract.attachments.map(attachment => ({
      ...attachment.toObject(),
      url: `${process.env.API_URL}/uploads/${attachment.filename}`
    }));
  }

  res.json({
    success: true,
    data: contract
  });
});

// @desc    Create new maintenance contract
// @route   POST /api/maintenance-contracts
// @access  Private (Admin, Fleet Manager)
exports.createMaintenanceContract = asyncHandler(async (req, res, next) => {
  try {
    // Debug logging
    console.log('Headers:', req.headers);
    console.log('Raw Body:', req.body);
    console.log('Files:', req.files);

    // Ensure req.body exists
    if (!req.body || Object.keys(req.body).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No data received. Make sure the request includes form data.',
        receivedHeaders: req.headers,
        contentType: req.headers['content-type']
      });
    }

    // Extract and validate required fields with detailed error handling
    const formData = {
      vehicle: req.body.vehicle || null,
      technician: req.body.technician || null,
      type: req.body.type || null,
      description: req.body.description || null,
      priority: req.body.priority || null,
      startDate: req.body.startDate || null,
      estimatedCost: req.body.estimatedCost || 0
    };

    // Validate required fields with detailed feedback
    const validationErrors = [];
    
    // Vehicle validation
    if (!formData.vehicle) {
      validationErrors.push({
        field: 'vehicle',
        message: 'Vehicle ID is required'
      });
    } else {
      const vehicle = await Vehicle.findById(formData.vehicle);
      if (!vehicle) {
        validationErrors.push({
          field: 'vehicle',
          message: `Vehicle not found with ID: ${formData.vehicle}`
        });
      }
    }

    // Technician validation
    if (!formData.technician) {
      validationErrors.push({
        field: 'technician',
        message: 'Technician ID is required'
      });
    } else {
      const technician = await User.findById(formData.technician);
      if (!technician) {
        validationErrors.push({
          field: 'technician',
          message: `Technician not found with ID: ${formData.technician}`
        });
      } else if (technician.role !== 'Technician') {
        validationErrors.push({
          field: 'technician',
          message: 'Selected user must have Technician role'
        });
      }
    }

    // Type validation
    const validTypes = ['preventive', 'corrective', 'inspection'];
    if (!formData.type) {
      validationErrors.push({
        field: 'type',
        message: 'Maintenance type is required'
      });
    } else if (!validTypes.includes(formData.type)) {
      validationErrors.push({
        field: 'type',
        message: `Invalid maintenance type. Must be one of: ${validTypes.join(', ')}`
      });
    }

    // Description validation
    if (!formData.description || formData.description.trim() === '') {
      validationErrors.push({
        field: 'description',
        message: 'Description is required'
      });
    }

    // Priority validation
    const validPriorities = ['low', 'medium', 'high', 'urgent'];
    if (!formData.priority) {
      validationErrors.push({
        field: 'priority',
        message: 'Priority is required'
      });
    } else if (!validPriorities.includes(formData.priority)) {
      validationErrors.push({
        field: 'priority',
        message: `Invalid priority. Must be one of: ${validPriorities.join(', ')}`
      });
    }

    // Start date validation
    if (!formData.startDate) {
      validationErrors.push({
        field: 'startDate',
        message: 'Start date is required'
      });
    } else {
      const startDate = new Date(formData.startDate);
      if (isNaN(startDate.getTime())) {
        validationErrors.push({
          field: 'startDate',
          message: 'Invalid start date format'
        });
      }
    }

    // If there are any validation errors, return them
    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: validationErrors,
        receivedData: formData
      });
    }

    // Process attachments if any
    let attachments = [];
    if (req.files && Array.isArray(req.files)) {
      attachments = req.files.map(file => ({
        name: file.originalname,
        url: file.path,
        mimeType: file.mimetype,
        size: file.size,
        uploadedBy: req.user.id,
        uploadDate: Date.now()
      }));
    }

    // Create contract with validated data
    const contract = await MaintenanceContract.create({
      ...formData,
      status: 'pending',
      attachments,
      startDate: new Date(formData.startDate),
      estimatedCost: parseFloat(formData.estimatedCost)
    });

    // Update vehicle status if needed
    if (formData.type === 'corrective' || formData.priority === 'urgent') {
      await Vehicle.findByIdAndUpdate(formData.vehicle, {
        status: 'Under Maintenance'
      });
    }

    // Return populated contract
    const populatedContract = await MaintenanceContract.findById(contract._id)
      .populate('vehicle', 'brand model licensePlate')
      .populate('technician', 'fullName')
      .populate('attachments.uploadedBy', 'fullName');

    res.status(201).json({
      success: true,
      data: populatedContract
    });

  } catch (error) {
    console.error('Contract creation error:', {
      error: error.message,
      stack: error.stack,
      body: req.body,
      headers: req.headers
    });

    // Handle different types of errors
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Validation Error',
        errors: Object.values(error.errors).map(err => ({
          field: err.path,
          message: err.message
        }))
      });
    }

    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid ID format',
        field: error.path,
        value: error.value
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Error creating maintenance contract',
      error: error.message,
      receivedData: req.body
    });
  }
});

// @desc    Update maintenance contract
// @route   PUT /api/maintenance-contracts/:id
// @access  Private (Admin, Fleet Manager, Technician)
exports.updateMaintenanceContract = asyncHandler(async (req, res, next) => {
  let contract = await MaintenanceContract.findById(req.params.id);

  if (!contract) {
    return next(new ErrorResponse(`Maintenance contract not found with id of ${req.params.id}`, 404));
  }

  // Only allow technician to update specific fields
  if (req.user.role === 'Technician') {
    const allowedFields = ['status', 'notes'];
    Object.keys(req.body).forEach(key => {
      if (!allowedFields.includes(key)) {
        delete req.body[key];
      }
    });
  }

  contract = await MaintenanceContract.findByIdAndUpdate(
    req.params.id,
    req.body,
    {
      new: true,
      runValidators: true
    }
  );

  res.status(200).json({
    success: true,
    data: contract
  });
});

// @desc    Add work log to maintenance contract
// @route   POST /api/maintenance-contracts/:id/logs
// @access  Private (Admin, Fleet Manager, Technician)
exports.addWorkLog = asyncHandler(async (req, res, next) => {
  const contract = await MaintenanceContract.findById(req.params.id);

  if (!contract) {
    return next(new ErrorResponse(`Maintenance contract not found with id of ${req.params.id}`, 404));
  }

  // Add technician and timestamp to work log
  req.body.technician = req.user.id;
  req.body.timestamp = Date.now();

  contract.workLogs.push(req.body);
  await contract.save();

  res.status(200).json({
    success: true,
    data: contract
  });
});

// @desc    Get vehicle maintenance history
// @route   GET /api/maintenance-contracts/vehicle/:vehicleId
// @access  Private
exports.getVehicleMaintenanceHistory = asyncHandler(async (req, res, next) => {
  const contracts = await MaintenanceContract.find({ vehicle: req.params.vehicleId })
    .populate('technician', 'fullName')
    .populate('workLogs.technician', 'fullName')
    .sort('-createdAt');

  res.status(200).json({
    success: true,
    count: contracts.length,
    data: contracts
  });
});

// @desc    Get technician tasks
// @route   GET /api/maintenance-contracts/technician/:technicianId
// @access  Private (Admin, Fleet Manager, Technician)
exports.getTechnicianTasks = asyncHandler(async (req, res, next) => {
  // Ensure technicians can only view their own tasks
  if (req.user.role === 'Technician' && req.user.id !== req.params.technicianId) {
    return next(new ErrorResponse('Not authorized to access other technician tasks', 403));
  }

  const contracts = await MaintenanceContract.find({
    technician: req.params.technicianId,
    status: { $in: ['pending', 'in-progress'] }
  })
    .populate('vehicle', 'brand model licensePlate')
    .sort('-createdAt');

  res.status(200).json({
    success: true,
    count: contracts.length,
    data: contracts
  });
});

// @desc    Delete maintenance contract
// @route   DELETE /api/maintenance-contracts/:id
// @access  Private (Admin, Fleet Manager)
exports.deleteMaintenanceContract = asyncHandler(async (req, res, next) => {
  const contract = await MaintenanceContract.findById(req.params.id);

  if (!contract) {
    return next(new ErrorResponse(`Maintenance contract not found with id of ${req.params.id}`, 404));
  }

  // If the contract has a vehicle and it's under maintenance, update its status
  if (contract.vehicle && contract.status === 'In Progress') {
    await Vehicle.findByIdAndUpdate(contract.vehicle, {
      status: 'Available'
    });
  }

  await contract.deleteOne();

  res.status(200).json({
    success: true,
    data: {}
  });
}); 
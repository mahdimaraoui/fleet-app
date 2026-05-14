const MaintenanceContract = require('../models/MaintenanceContract');
const ErrorResponse = require('../utils/errorResponse');
const asyncHandler = require('../middleware/async');
const upload = require('../middleware/upload');

// @desc    Get maintenance contracts assigned to technician
// @route   GET /api/maintenance-contracts/assigned
// @access  Private/Technician
exports.getAssignedContracts = asyncHandler(async (req, res, next) => {
  console.log('Getting assigned contracts for technician:', {
    userId: req.user._id || req.user.id,
    userRole: req.user.role,
    includeCompleted: req.query.includeCompleted === 'true',
    status: req.query.status, // Log the status filter
    page: req.query.page,
    limit: req.query.limit
  });

  try {
    // Parse pagination parameters
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 5;
    const skipAmount = (page - 1) * limit;

    console.log('Pagination parameters:', { page, limit, skip: skipAmount });

    const query = {
      technician: req.user._id || req.user.id,
    };

    // If a specific status filter is provided, use it
    if (req.query.status) {
      // Normalize status to match database format (convert "in progress" to "in_progress")
      let normalizedStatus = req.query.status.toLowerCase();
      if (normalizedStatus === 'in progress') {
        normalizedStatus = 'in_progress';
      }
      query.status = normalizedStatus;
    }
    // Otherwise only include active contracts if includeCompleted is not true
    else if (req.query.includeCompleted !== 'true') {
      query.status = { $in: ['pending', 'in_progress'] };
    }
    
    // Add type filter if provided
    if (req.query.type) {
      query.type = req.query.type;
    }

    console.log('Query:', JSON.stringify(query));
    
    // Get total count for pagination
    const totalCount = await MaintenanceContract.countDocuments(query);
    
    // Then fetch the paginated data
    const contracts = await MaintenanceContract.find(query)
      .populate({
        path: 'vehicle',
        select: 'brand model licensePlate'
      })
      .sort('-createdAt')
      .skip(skipAmount)
      .limit(limit);

    // Log the contracts for debugging
    console.log('Found contracts:', {
      returnedCount: contracts.length,
      totalCount: totalCount,
      page,
      limit,
      skip: skipAmount,
      contracts: contracts.map(c => ({
        id: c._id,
        vehicle: c.vehicle?.licensePlate,
        status: c.status,
        type: c.type
      }))
    });

    res.status(200).json({
      success: true,
      count: totalCount,
      data: contracts
    });
  } catch (error) {
    console.error('Error in getAssignedContracts:', error);
    return next(new ErrorResponse('Error fetching maintenance contracts', 500));
  }
});

// @desc    Update maintenance contract status
// @route   PUT /api/maintenance-contracts/:id/update-status
// @access  Private/Technician
exports.updateContractStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, workDescription } = req.body;

    console.log('Update request body:', req.body);
    console.log('Update request files:', req.files);

    if (!status || !workDescription) {
      return res.status(400).json({
        error: 'Status and work description are required'
      });
    }

    // Validate status value
    const validStatuses = ['pending', 'in_progress', 'completed', 'cancelled'];
    const normalizedStatus = status.toLowerCase().replace(/[\s-]/g, '_'); // Replace spaces and hyphens with underscores
    
    if (!validStatuses.includes(normalizedStatus)) {
      return res.status(400).json({
        error: `Invalid status value. Must be one of: ${validStatuses.join(', ')}`
      });
    }

    // Find the contract
    const contract = await MaintenanceContract.findById(id);
    if (!contract) {
      return res.status(404).json({ error: 'Maintenance contract not found' });
    }

    // Verify technician authorization
    if (contract.technician.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Not authorized to update this contract' });
    }

    // Create work log entry
    const workLog = {
      status: normalizedStatus,
      description: workDescription,
      date: new Date(),
      technician: req.user._id
    };

    // Handle file attachments if any
    if (req.files && req.files.length > 0) {
      console.log('Processing attachments:', req.files.length, 'files');
      workLog.attachments = req.files.map(file => {
        console.log('Processing file:', file.originalname);
        return {
          name: file.originalname,
          url: `/uploads/${file.filename}`,
          mimeType: file.mimetype,
          size: file.size,
          uploadedBy: req.user._id,
          uploadDate: new Date()
        };
      });
    }

    // Update contract with new status and work log
    const updateData = {
      $set: { status: normalizedStatus },
      $push: { 
        workLogs: workLog,
        // Also add attachments to the main contract if present
        ...(workLog.attachments && {
          attachments: workLog.attachments
        })
      }
    };

    // If status is completed, set completion date
    if (normalizedStatus === 'completed') {
      updateData.$set.completionDate = new Date();
    }

    const updatedContract = await MaintenanceContract.findByIdAndUpdate(
      id,
      updateData,
      { new: true }
    ).populate('vehicle', 'brand model licensePlate')
     .populate('technician', 'fullName')
     .populate('workLogs.technician', 'fullName');

    if (!updatedContract) {
      return res.status(500).json({ error: 'Failed to update contract' });
    }

    console.log('Contract updated successfully:', {
      id: updatedContract._id,
      status: updatedContract.status,
      attachmentsCount: updatedContract.attachments?.length || 0
    });

    res.status(200).json({
      success: true,
      data: updatedContract
    });
  } catch (error) {
    console.error('Error updating contract status:', error);
    res.status(500).json({ 
      error: 'Failed to update contract status',
      details: error.message 
    });
  }
};

// @desc    Get technician's completed contracts
// @route   GET /api/maintenance-contracts/completed
// @access  Private/Technician
exports.getCompletedContracts = asyncHandler(async (req, res, next) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const startIndex = (page - 1) * limit;

  const contracts = await MaintenanceContract.find({
    technician: req.user.id,
    status: 'completed'
  })
    .populate('vehicle', 'brand model licensePlate')
    .sort('-completionDate')
    .skip(startIndex)
    .limit(limit);

  const total = await MaintenanceContract.countDocuments({
    technician: req.user.id,
    status: 'completed'
  });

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

// @desc    Get newly assigned maintenance contracts (for notifications)
// @route   GET /api/maintenance-contracts/assigned?newlyAssigned=true
// @access  Private/Technician
exports.getNewlyAssignedContracts = asyncHandler(async (req, res, next) => {
  // Get maintenance contracts assigned to this technician in the last 30 days
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const contracts = await MaintenanceContract.find({
    technician: req.user.id,
    // Only get contracts created or assigned in the last 30 days
    createdAt: { $gte: thirtyDaysAgo },
    // Get contracts that either are new or were assigned to this technician recently
    $or: [
      { status: 'pending' },
      { status: 'in_progress', updatedAt: { $gte: thirtyDaysAgo } }
    ]
  })
  .populate('vehicle', 'licensePlate brand model')
  .sort('-createdAt');

  res.status(200).json({
    success: true,
    count: contracts.length,
    data: contracts
  });
}); 

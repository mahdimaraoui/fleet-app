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
    includeCompleted: req.query.includeCompleted === 'true'
  });

  try {
    const query = {
      technician: req.user._id || req.user.id,
    };

    // Only include active contracts if includeCompleted is not true
    if (req.query.includeCompleted !== 'true') {
      query.status = { $in: ['pending', 'in progress'] };
    }

    console.log('Query:', JSON.stringify(query));

    const contracts = await MaintenanceContract.find(query)
      .populate({
        path: 'vehicle',
        select: 'brand model licensePlate'
      })
      .sort('-createdAt');

    // Log the contracts for debugging
    console.log('Found contracts:', {
      count: contracts.length,
      query: query,
      contracts: contracts.map(c => ({
        id: c._id,
        vehicle: c.vehicle?.licensePlate,
        status: c.status,
        technician: c.technician.toString(),
        statusMatch: ['pending', 'in progress'].includes(c.status.toLowerCase())
      }))
    });

    res.status(200).json({
      success: true,
      count: contracts.length,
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
    const validStatuses = ['pending', 'in progress', 'completed'];
    if (!validStatuses.includes(status.toLowerCase())) {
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
      status: status.toLowerCase(),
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
      $set: { status: status.toLowerCase() },
      $push: { 
        workLogs: workLog,
        // Also add attachments to the main contract if present
        ...(workLog.attachments && {
          attachments: workLog.attachments
        })
      }
    };

    // If status is completed, set completion date
    if (status.toLowerCase() === 'completed') {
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
    status: 'Completed'
  })
    .populate('vehicle', 'brand model licensePlate')
    .sort('-completionDate')
    .skip(startIndex)
    .limit(limit);

  const total = await MaintenanceContract.countDocuments({
    technician: req.user.id,
    status: 'Completed'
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
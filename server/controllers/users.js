const User = require('../models/User');
const upload = require('../middleware/upload');
const asyncHandler = require('../middleware/async');
const { sendLoginCredentials, sendPasswordResetEmail } = require('../utils/emailService');

// @desc    Get all users
// @route   GET /api/users
// @access  Private/FleetManager
exports.getUsers = asyncHandler(async (req, res) => {
  const query = {};
  
  // Add role filter if provided
  if (req.query.role) {
    query.role = req.query.role;
  }

  // Add search functionality
  if (req.query.search) {
    const searchRegex = new RegExp(req.query.search, 'i');
    query.$or = [
      { fullName: searchRegex },
      { email: searchRegex },
      { idCardNumber: searchRegex }
    ];
  }
  
  const users = await User.find(query).select('-password');
  
  res.status(200).json({
    success: true,
    count: users.length,
    data: users
  });
});

// @desc    Get single user
// @route   GET /api/users/:id
// @access  Private/FleetManager
exports.getUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('-password');

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Create user
// @route   POST /api/users
// @access  Private/FleetManager
exports.createUser = asyncHandler(async (req, res) => {
  // Only Fleet Manager can create other users
  if (req.user.role !== 'Fleet Manager') {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to create users'
    });
  }
  
  // Check if the role is valid (only Driver or Technician can be created)
  if (req.body.role === 'Fleet Manager') {
    return res.status(400).json({
      success: false,
      message: 'Cannot create another Fleet Manager'
    });
  }

  console.log('Request body:', req.body); // Log request body
  console.log('Request file:', req.file); // Log file data

  // Create user data object
  const userData = {
    fullName: req.body.fullName,
    email: req.body.email,
    phone: req.body.phone,
    password: req.body.password,
    role: req.body.role,
    idCardNumber: req.body.idCardNumber
  };

  // If there's a profile picture, add it to the user data
  if (req.file) {
    userData.profilePicture = req.file.filename;
  }
  
  console.log('User data to be created:', userData); // Log user data before creation

  // Store the plain text password for the email
  const plainPassword = userData.password;

  try {
    const user = await User.create(userData);
    
    // Send login credentials email
    await sendLoginCredentials({
      email: user.email,
      fullName: user.fullName,
      password: plainPassword
    });

    res.status(201).json({
      success: true,
      data: user
    });
  } catch (err) {
    if (err.code === 11000) {
      const field = Object.keys(err.keyValue)[0];
      let message = '';
      if (field === 'idCardNumber') {
        message = 'This ID card number is already registered in the system. Please use a different ID card number.';
      } else if (field === 'email') {
        message = 'This email is already registered in the system.';
      } else {
        message = `${field} already exists`;
      }
      return res.status(400).json({
        success: false,
        message: message
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
});

// @desc    Update user
// @route   PUT /api/users/:id
// @access  Private/FleetManager
exports.updateUser = asyncHandler(async (req, res) => {
  let user = await User.findById(req.params.id);
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }
  
  // Only Fleet Manager can update other users
  if (req.user.role !== 'Fleet Manager') {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to update users'
    });
  }
  
  // Don't allow changing of roles to Fleet Manager
  if (req.body.role === 'Fleet Manager') {
    return res.status(400).json({
      success: false,
      message: 'Cannot change role to Fleet Manager'
    });
  }

  // Create update data object
  const updateData = {
    fullName: req.body.fullName,
    email: req.body.email,
    phone: req.body.phone,
    role: req.body.role,
    idCardNumber: req.body.idCardNumber
  };

  // Store the original password if provided
  let plainPassword = null;
  
  // Only update password if it's provided
  if (req.body.password) {
    updateData.password = req.body.password;
    plainPassword = req.body.password;
  }

  // If there's a new profile picture, add it to the update data
  if (req.file) {
    updateData.profilePicture = req.file.filename;
  }
  
  user = await User.findByIdAndUpdate(req.params.id, updateData, {
    new: true,
    runValidators: true
  }).select('-password');

  // If password was updated, send password reset email
  if (plainPassword) {
    try {
      console.log('Sending password reset email to user:', user.email);
      
      // Get the app URL from environment variable or use default
      const appUrl = process.env.CLIENT_URL || 'http://localhost:3000';
      
      // Send the email with new credentials
      await sendPasswordResetEmail(
        {
          email: user.email,
          fullName: user.fullName,
          password: plainPassword
        },
        appUrl
      );
      
      console.log(`Password reset email sent to ${user.email}`);
    } catch (error) {
      console.error('Failed to send password reset email:', error);
      // We don't want to fail the user update if the email fails
      // Just log the error and continue
    }
  }

  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Delete user
// @route   DELETE /api/users/:id
// @access  Private/FleetManager
exports.deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Only Fleet Manager can delete users
  if (req.user.role !== 'Fleet Manager') {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to delete users'
    });
  }

  await user.deleteOne();

  res.status(200).json({
    success: true,
    data: {}
  });
});

// @desc    Upload profile picture
// @route   PUT /api/users/:id/photo
// @access  Private/FleetManager
exports.uploadProfilePicture = asyncHandler(async (req, res) => {
  // This function is no longer used - we use the handleUpload middleware instead
  
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'Please upload a file'
    });
  }
  
  const user = await User.findByIdAndUpdate(
    req.params.id,
    { profilePicture: req.file.filename },
    { new: true }
  ).select('-password');
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }
  
  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Get all technicians
// @route   GET /api/users/technicians
// @access  Private (Fleet Manager)
exports.getTechnicians = asyncHandler(async (req, res) => {
  const technicians = await User.find({ role: 'Technician' })
    .select('_id fullName email');

  res.status(200).json({
    success: true,
    data: technicians
  });
}); 
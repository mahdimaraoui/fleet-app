const User = require('../models/User');
const upload = require('../middleware/upload');

// @desc    Get all users
// @route   GET /api/users
// @access  Private/FleetManager
exports.getUsers = async (req, res) => {
  try {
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
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Get single user
// @route   GET /api/users/:id
// @access  Private/FleetManager
exports.getUser = async (req, res) => {
  try {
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
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Create user
// @route   POST /api/users
// @access  Private/FleetManager
exports.createUser = async (req, res) => {
  try {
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

    const user = await User.create(userData);
    
    res.status(201).json({
      success: true,
      data: {
        ...user._doc,
        password: undefined
      }
    });
  } catch (err) {
    console.error('Full error:', err); // Log the full error

    if (err.code === 11000) {
      const field = Object.keys(err.keyValue)[0];
      return res.status(400).json({
        success: false,
        message: `${field} already exists`
      });
    }
    
    return res.status(500).json({
      success: false,
      message: err.message || 'Server Error'
    });
  }
};

// @desc    Update user
// @route   PUT /api/users/:id
// @access  Private/FleetManager
exports.updateUser = async (req, res) => {
  try {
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

    // Only update password if it's provided
    if (req.body.password) {
      updateData.password = req.body.password;
    }

    // If there's a new profile picture, add it to the update data
    if (req.file) {
      updateData.profilePicture = req.file.filename;
    }
    
    user = await User.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true
    }).select('-password');

    res.status(200).json({
      success: true,
      data: user
    });
  } catch (err) {
    if (err.code === 11000) {
      const field = Object.keys(err.keyValue)[0];
      return res.status(400).json({
        success: false,
        message: `${field} already exists`
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Delete user
// @route   DELETE /api/users/:id
// @access  Private/FleetManager
exports.deleteUser = async (req, res) => {
  try {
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
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Upload profile picture
// @route   PUT /api/users/:id/photo
// @access  Private/FleetManager
exports.uploadProfilePicture = async (req, res) => {
  const uploadSingle = upload.single('profilePicture');
  
  uploadSingle(req, res, async (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message
      });
    }
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a file'
      });
    }
    
    try {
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
    } catch (err) {
      res.status(500).json({
        success: false,
        message: 'Server Error'
      });
    }
  });
}; 
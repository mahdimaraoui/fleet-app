const User = require('../models/User');

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
exports.register = async (req, res) => {
  try {
    const { fullName, email, phone, password, idCardNumber } = req.body;
    
    // Check if a Fleet Manager already exists
    const fleetManagerExists = await User.findOne({ role: 'Fleet Manager' });
    
    // Create user with Fleet Manager role if none exists, otherwise throw error
    if (!fleetManagerExists) {
      const user = await User.create({
        fullName,
        email,
        phone,
        password,
        role: 'Fleet Manager',
        idCardNumber
      });
      
      sendTokenResponse(user, 201, res);
    } else {
      return res.status(400).json({
        success: false,
        message: 'Fleet Manager already exists. Only one Fleet Manager allowed'
      });
    }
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

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Validate email & password
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide an email and password'
      });
    }
    
    // Check for user
    const user = await User.findOne({ email }).select('+password');
    
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }
    
    // Check if password matches
    const isMatch = await user.matchPassword(password);
    
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }
    
    sendTokenResponse(user, 200, res);
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Get current logged in user
// @route   GET /api/auth/me
// @access  Private
exports.getMe = async (req, res) => {
  try {
    // Include notifications in the response
    const user = await User.findById(req.user.id);
    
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

// @desc    Logout user / clear cookie
// @route   GET /api/auth/logout
// @access  Private
exports.logout = async (req, res) => {
  res.status(200).json({
    success: true,
    data: {}
  });
};

// @desc    Forgot password
// @route   POST /api/auth/forgot-password
// @access  Public
exports.forgotPassword = async (req, res) => {
  try {
    console.log('Forgot password request received:', req.body);
    const { email } = req.body;
    
    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Please provide an email address'
      });
    }
    
    // Find the user
    const user = await User.findOne({ email });
    console.log('User found:', user ? user.email : 'No user found');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No account found with that email'
      });
    }

    // Create a notification for the Fleet Manager
    const fleetManager = await User.findOne({ role: 'Fleet Manager' });
    console.log('Fleet Manager found:', fleetManager ? fleetManager.email : 'No fleet manager found');
    
    if (!fleetManager) {
      return res.status(500).json({
        success: false,
        message: 'Error processing request, no fleet manager found'
      });
    }
    
    // Add a notification to the Fleet Manager's notifications
    // Creating a notification with a link to the user edit page
    const notification = {
      type: 'passwordReset',
      title: 'Password Reset Request',
      message: `${user.fullName} (${user.email}) has requested a password reset`,
      read: false,
      link: `/users/edit/${user._id}`,
      createdAt: Date.now()
    };
    
    console.log('Adding notification to Fleet Manager:', notification);
    
    await User.updateOne(
      { _id: fleetManager._id },
      { $push: { notifications: notification } }
    );
    
    console.log('Notification added successfully');
    
    res.status(200).json({
      success: true,
      message: 'Password reset request submitted. The Fleet Manager will reset your password.'
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Mark notification as read
// @route   POST /api/auth/mark-notification-read
// @access  Private
exports.markNotificationRead = async (req, res) => {
  try {
    const { notificationId } = req.body;
    
    if (!notificationId) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a notification ID'
      });
    }
    
    // Find the notification in the user's notifications array and mark it as read
    await User.updateOne(
      { 
        role: 'Fleet Manager',
        'notifications._id': notificationId 
      },
      { 
        $set: { 
          'notifications.$.read': true 
        } 
      }
    );
    
    res.status(200).json({
      success: true,
      message: 'Notification marked as read'
    });
  } catch (err) {
    console.error('Mark notification read error:', err);
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Delete notification
// @route   DELETE /api/auth/delete-notification
// @access  Private
exports.deleteNotification = async (req, res) => {
  try {
    const { notificationId } = req.body;
    
    if (!notificationId) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a notification ID'
      });
    }
    
    // Remove the notification from the user's notifications array
    const result = await User.updateOne(
      { role: 'Fleet Manager' },
      { $pull: { notifications: { _id: notificationId } } }
    );
    
    if (result.modifiedCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found'
      });
    }
    
    res.status(200).json({
      success: true,
      message: 'Notification deleted successfully'
    });
  } catch (err) {
    console.error('Delete notification error:', err);
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// Get token from model, create cookie and send response
const sendTokenResponse = (user, statusCode, res) => {
  try {
    // Create token
    const token = user.getSignedJwtToken();
    
    if (!token) {
      throw new Error('Failed to generate authentication token');
    }

    const userData = {
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      idCardNumber: user.idCardNumber,
      profilePicture: user.profilePicture
    };
    
    res.status(statusCode).json({
      success: true,
      token,
      data: userData
    });
  } catch (error) {
    console.error('Token generation error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating authentication token'
    });
  }
}; 
const path = require('path');
const multer = require('multer');
const fs = require('fs');

// Ensure the uploads directory exists
const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure storage
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    // Generate unique filename with timestamp and random number
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  }
});

// Define allowed MIME types for uploads
const allowedMimeTypes = [
  // Images
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  
  // Documents
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  
  // Archives
  'application/zip',
  'application/x-rar-compressed',
  
  // Other common types
  'application/octet-stream'
];

// File filter function
const fileFilter = (req, file, cb) => {
  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`File type not allowed. Accepted types: ${allowedMimeTypes.join(', ')}`), false);
  }
};

// Configure upload middleware
const maintenanceAttachments = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 5 // Max 5 files
  },
  fileFilter: fileFilter
}).array('attachments');

// Add incident photos upload configuration
const incidentPhotos = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 5 // Max 5 files
  },
  fileFilter: (req, file, cb) => {
    // Only allow image files for incident photos
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed for incident photos'), false);
    }
  }
}).array('photos');

// Add vehicle picture upload configuration
const vehiclePicture = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB
  },
  fileFilter: (req, file, cb) => {
    // Only allow image files for vehicle pictures
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed for vehicle pictures'), false);
    }
  }
}).single('vehiclePicture');

// Add profile picture upload configuration
const profilePicture = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB
  },
  fileFilter: (req, file, cb) => {
    // Only allow image files for profile pictures
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed for profile pictures'), false);
    }
  }
}).single('profilePicture');

// Handle file upload with error handling
const handleUpload = (upload) => {
  return (req, res, next) => {
    upload(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            success: false,
            message: 'File size exceeds 5MB limit'
          });
        }
        
        if (err.code === 'LIMIT_FILE_COUNT') {
          return res.status(400).json({
            success: false,
            message: 'Maximum 5 files can be uploaded at once'
          });
        }
        
        return res.status(400).json({
          success: false,
          message: `Upload error: ${err.message}`
        });
      } else if (err) {
        return res.status(400).json({
          success: false,
          message: err.message
        });
      }
      
      // Add server URL to files
      if (req.files) {
        req.files.forEach(file => {
          // Replace backslashes with forward slashes for URL compatibility
          const relativePath = path.relative(
            path.join(__dirname, '..'),
            file.path
          ).replace(/\\/g, '/');
          
          file.url = `/uploads/${path.basename(file.path)}`;
        });
      }
      
      // Add URL to single file upload as well
      if (req.file) {
        req.file.url = `/uploads/${path.basename(req.file.path)}`;
      }
      
      next();
    });
  };
};

module.exports = {
  maintenanceAttachments,
  incidentPhotos,
  vehiclePicture,
  profilePicture,
  handleUpload
}; 
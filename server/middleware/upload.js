const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Ensure uploads directory exists
const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure storage
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, '../uploads'));
  },
  filename: function (req, file, cb) {
    // Create unique file name
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

// File filter
const fileFilter = (req, file, cb) => {
  // Accept images only
  if (!file.originalname.match(/\.(jpg|JPG|jpeg|JPEG|png|PNG|gif|GIF)$/)) {
    req.fileValidationError = 'Only image files are allowed!';
    return cb(new Error('Only image files are allowed!'), false);
  }
  cb(null, true);
};

// Configure upload middleware
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max file size
    files: 5 // Maximum 5 files
  }
});

// Export middleware
module.exports = {
  handleUpload: (uploadType) => {
    return (req, res, next) => {
      uploadType(req, res, function(err) {
        if (err instanceof multer.MulterError) {
          console.error('Multer error:', err);
          return res.status(400).json({
            success: false,
            message: `Upload error: ${err.message}`
          });
        } else if (err) {
          console.error('Upload error:', err);
          return res.status(400).json({
            success: false,
            message: err.message
          });
        }

        // Add file URLs to the request
        if (req.files) {
          req.files = req.files.map(file => ({
            ...file,
            name: file.originalname,
            url: `/uploads/${file.filename}`, // Use /uploads path consistently
            mimeType: file.mimetype,
            size: file.size
          }));
        } else if (req.file) {
          req.file = {
            ...req.file,
            name: req.file.originalname,
            url: `/uploads/${req.file.filename}`, // Use /uploads path consistently
            mimeType: req.file.mimetype,
            size: req.file.size
          };
        }

        next();
      });
    };
  },
  maintenanceAttachments: upload.array('attachments', 5),
  incidentPhotos: upload.array('photos', 5),
  profilePicture: upload.single('profilePicture'),
  vehiclePicture: upload.single('vehiclePicture')
}; 
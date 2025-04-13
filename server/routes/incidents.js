const express = require('express');
const {
  getIncidents,
  getIncident,
  createIncident,
  updateIncident,
  deleteIncident,
  getRecentIncidents,
  addResolution
} = require('../controllers/incidents');

const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

// Protect all routes
router.use(protect);

// Get recent incidents for a driver
router.get('/recent', authorize('Driver'), getRecentIncidents);

// Add resolution to an incident
router.put('/:id/resolve', authorize('Fleet Manager'), addResolution);

// Routes for all authenticated users
router
  .route('/')
  .get(authorize('Fleet Manager', 'Driver'), getIncidents)
  .post(
    authorize('Driver'),
    upload.handleUpload(upload.incidentPhotos),
    createIncident
  );

router
  .route('/:id')
  .get(authorize('Fleet Manager', 'Driver'), getIncident)
  .put(
    authorize('Driver'),
    upload.handleUpload(upload.incidentPhotos),
    updateIncident
  )
  .delete(authorize('Fleet Manager'), deleteIncident);

module.exports = router; 
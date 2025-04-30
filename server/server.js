const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const path = require('path');
const connectDB = require('./config/db');
const fs = require('fs');

// Load environment variables
dotenv.config();

// Connect to database
connectDB();

const app = express();

// CORS configuration
app.use(cors());

// Body parser middleware
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Serve static files from the uploads directory
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Route files
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const vehicleRoutes = require('./routes/vehicles');
const maintenanceRoutes = require('./routes/maintenance');
const maintenanceContractsRoutes = require('./routes/maintenanceContracts');
const maintenanceReportsRoutes = require('./routes/maintenanceReports');
const maintenanceSchedulesRoutes = require('./routes/maintenanceSchedules');
const driverRoutes = require('./routes/drivers');
const fuelLogRoutes = require('./routes/fuelLogs');
const incidentRoutes = require('./routes/incidents');
const vehicleLocationRoutes = require('./routes/vehicleLocations');

// Mount routers
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/maintenance-contracts', maintenanceContractsRoutes);
app.use('/api/maintenance-reports', maintenanceReportsRoutes);
app.use('/api/maintenance-schedules', maintenanceSchedulesRoutes);
app.use('/api/drivers', driverRoutes);
app.use('/api/fuel-logs', fuelLogRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/vehicle-locations', vehicleLocationRoutes);

// Serve static assets in production
if (process.env.NODE_ENV === 'production') {
  // Set static folder
  app.use(express.static(path.join(__dirname, '../client/build')));

  app.get('*', (req, res) => {
    res.sendFile(path.resolve(__dirname, '../client/build', 'index.html'));
  });
}

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  console.log(`Files being served from: ${uploadsDir}`);
}); 
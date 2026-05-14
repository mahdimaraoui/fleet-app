# Fleet Management Application

A comprehensive fleet management system built with the MERN stack (MongoDB, Express, React, Node.js).

## Features

- User Management with role-based access (Fleet Manager, Driver, Technician)
- Vehicle Management
- Maintenance Tracking
- Fuel Log Management
- Image and Document Upload

## User Roles

1. **Fleet Manager** - Can create users, manage vehicles, and access all parts of the system
2. **Driver** - Can report vehicle issues and log fuel usage
3. **Technician** - Can update maintenance records and log repairs

## Installation

### Prerequisites

- Node.js and npm
- MongoDB (local installation or MongoDB Atlas)

### Setting Up the Application

1. Clone the repository:
```
git clone <repository-url>
cd fleet-management-app
```

2. Install dependencies:
```
npm run install-deps
```

3. Configure environment variables:
   - Create a `.env` file in the `server` directory with the following variables:
```
PORT=5000
MONGO_URI=mongodb://localhost:27017/fleet_management
JWT_SECRET=your_jwt_secret_key
JWT_EXPIRE=30d
```

4. Start the development servers:
```
npm run dev
```

This will start both the backend server (on port 5000) and the frontend dev server (on port 3000).

## Initial Setup

1. Register as the Fleet Manager (first registration creates the Fleet Manager account)
2. Login with the Fleet Manager credentials
3. Create Driver and Technician users
4. Add vehicles to the fleet
5. Assign drivers to vehicles

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register user (First registration is Fleet Manager)
- `POST /api/auth/login` - Login user
- `GET /api/auth/me` - Get current user
- `GET /api/auth/logout` - Logout user

### Users
- `GET /api/users` - Get all users (Fleet Manager only)
- `GET /api/users/:id` - Get user by ID (Fleet Manager only)
- `POST /api/users` - Create user (Fleet Manager only)
- `PUT /api/users/:id` - Update user (Fleet Manager only)
- `DELETE /api/users/:id` - Delete user (Fleet Manager only)
- `PUT /api/users/:id/photo` - Upload user profile picture (Fleet Manager only)

### Vehicles
- `GET /api/vehicles` - Get all vehicles
- `GET /api/vehicles/:id` - Get vehicle by ID
- `POST /api/vehicles` - Create vehicle (Fleet Manager only)
- `PUT /api/vehicles/:id` - Update vehicle (Fleet Manager only)
- `DELETE /api/vehicles/:id` - Delete vehicle (Fleet Manager only)
- `PUT /api/vehicles/:id/photo` - Upload vehicle image (Fleet Manager only)
- `PUT /api/vehicles/:id/document` - Upload vehicle registration document (Fleet Manager only)

### Maintenance
- `GET /api/maintenance` - Get all maintenance records
- `GET /api/maintenance/:id` - Get maintenance record by ID
- `POST /api/maintenance` - Create maintenance record
- `PUT /api/maintenance/:id` - Update maintenance record (Technician and Fleet Manager only)
- `DELETE /api/maintenance/:id` - Delete maintenance record (Fleet Manager only)

### Fuel
- `GET /api/fuel` - Get all fuel logs
- `GET /api/fuel/:id` - Get fuel log by ID
- `POST /api/fuel` - Create fuel log (Driver only)
- `PUT /api/fuel/:id` - Update fuel log (Driver and Fleet Manager only)
- `DELETE /api/fuel/:id` - Delete fuel log (Fleet Manager only)

## License

MIT 
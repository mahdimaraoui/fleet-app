/*
  Heroku Setup Instructions

  Follow these steps to deploy your app to Heroku:

  1. Create a new Heroku app:
     heroku create fleet-management-app

  2. Set the required environment variables:
     heroku config:set NODE_ENV=production
     heroku config:set JWT_SECRET=your_jwt_secret_here
     heroku config:set JWT_EXPIRE=30d
     heroku config:set MONGO_URI=your_mongodb_connection_string_here

  3. If you're using a Mongo Atlas database, make sure to:
     - Allow connections from all IP addresses (0.0.0.0/0) in MongoDB Atlas Network Access
     - Set up a database user with appropriate permissions

  4. Deploy the app:
     git push heroku main

  5. Open the deployed app:
     heroku open

  Troubleshooting:
  - Check logs with: heroku logs --tail
  - Run local Heroku test: heroku local web
  - Restart dynos: heroku restart
*/

console.log('Run this script for instructions on deploying to Heroku');
console.log('For more detailed instructions, see the comments in this file'); 
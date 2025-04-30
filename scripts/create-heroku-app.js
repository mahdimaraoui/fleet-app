#!/usr/bin/env node

/**
 * This script helps automate the process of creating a Heroku app 
 * and setting up the necessary environment variables.
 * 
 * Usage: node scripts/create-heroku-app.js [app-name]
 */

const { exec } = require('child_process');
const readline = require('readline');
const fs = require('fs');
const path = require('path');

// Create readline interface for user input
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

// Get app name from command line argument or prompt
const appName = process.argv[2];

// Function to execute a command and return a promise
function execCommand(command) {
  return new Promise((resolve, reject) => {
    console.log(`Executing: ${command}`);
    exec(command, (error, stdout, stderr) => {
      if (error) {
        console.error(`Error executing command: ${error.message}`);
        reject(error);
        return;
      }
      if (stderr) {
        console.warn(`Command produced warnings: ${stderr}`);
      }
      console.log(stdout);
      resolve(stdout);
    });
  });
}

// Main function to run the setup
async function setup() {
  console.log('Fleet Management App - Heroku Setup Script');
  console.log('------------------------------------------');
  
  try {
    // Check if Heroku CLI is installed
    await execCommand('heroku --version');
    
    // Check if user is logged in to Heroku
    await execCommand('heroku auth:whoami');
    
    // Create Heroku app if app name is provided, otherwise prompt
    let finalAppName = appName;
    if (!finalAppName) {
      finalAppName = await new Promise(resolve => {
        rl.question('Enter a name for your Heroku app: ', (answer) => {
          resolve(answer);
        });
      });
    }
    
    // Create Heroku app
    if (finalAppName) {
      console.log(`Creating Heroku app: ${finalAppName}`);
      await execCommand(`heroku create ${finalAppName}`);
    } else {
      console.log('Creating Heroku app with random name');
      await execCommand('heroku create');
    }
    
    // Set environment variables
    console.log('Setting up environment variables...');
    
    // Get JWT_SECRET from user or generate a random one
    const jwtSecret = await new Promise(resolve => {
      rl.question('Enter a JWT secret (or press Enter to generate a random one): ', (answer) => {
        if (answer.trim() === '') {
          // Generate a random string for JWT_SECRET
          const randomString = Math.random().toString(36).substring(2, 15) + 
                              Math.random().toString(36).substring(2, 15);
          console.log(`Generated random JWT secret: ${randomString}`);
          resolve(randomString);
        } else {
          resolve(answer);
        }
      });
    });
    
    await execCommand(`heroku config:set JWT_SECRET=${jwtSecret}`);
    await execCommand('heroku config:set JWT_EXPIRE=30d');
    await execCommand('heroku config:set NODE_ENV=production');
    
    // Get MongoDB URI from user
    const mongoUri = await new Promise(resolve => {
      rl.question('Enter your MongoDB connection string (MONGO_URI): ', (answer) => {
        resolve(answer);
      });
    });
    
    if (mongoUri) {
      await execCommand(`heroku config:set MONGO_URI=${mongoUri}`);
    } else {
      console.log('Warning: No MongoDB URI provided. You will need to set this up later.');
    }
    
    console.log('\nHeroku app setup completed!');
    console.log('\nNext steps:');
    console.log('1. Build your client: npm run build');
    console.log('2. Commit your changes: git add . && git commit -m "Ready for deployment"');
    console.log('3. Deploy to Heroku: git push heroku main');
    console.log('4. Open your app: heroku open');
    
  } catch (error) {
    console.error('An error occurred during setup:', error);
  } finally {
    rl.close();
  }
}

// Start the setup process
setup(); 
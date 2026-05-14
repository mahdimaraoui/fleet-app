const nodemailer = require('nodemailer');

// Create a transporter object for Gmail
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER || 'mahdi.maraoui11@gmail.com',
    pass: process.env.EMAIL_PASS || 'qoek bunc vwhd cmqr' // App password for Gmail
  }
});

/**
 * Send login credentials to a newly created user
 * @param {Object} userData - User data including email and password
 * @param {string} appUrl - The application URL for login
 * @returns {Promise} - Nodemailer send mail promise
 */
const sendLoginCredentials = async (userData, appUrl = 'http://localhost:3000') => {
  try {
    const mailOptions = {
      from: process.env.EMAIL_FROM || 'Fleet Management System <mahdi.maraoui11@gmail.com>',
      to: userData.email,
      subject: 'Your Fleet Management System Account',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e9e9e9; border-radius: 5px;">
          <h2 style="color: #333; border-bottom: 1px solid #eee; padding-bottom: 10px;">Welcome to Fleet Management System</h2>
          
          <p>Hello ${userData.fullName},</p>
          
          <p>Your account has been created on the Fleet Management System. Here are your login credentials:</p>
          
          <div style="background-color: #f9f9f9; padding: 15px; border-radius: 4px; margin: 15px 0;">
            <p style="margin: 5px 0;"><strong>Email:</strong> ${userData.email}</p>
            <p style="margin: 5px 0;"><strong>Password:</strong> ${userData.password}</p>
          </div>
          
          <p>You can access the system using the following link:</p>
          
          <p><a href="${appUrl}" style="display: inline-block; background-color: #4CAF50; color: white; padding: 10px 15px; text-decoration: none; border-radius: 4px;">Log In Now</a></p>
          
          <p>If you have any questions, please contact your Fleet Manager.</p>
          
          <p style="color: #777; font-size: 12px; margin-top: 20px; border-top: 1px solid #eee; padding-top: 10px;">This is an automated message. Please do not reply to this email.</p>
        </div>
      `
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Email sent successfully:', info.messageId);
    return info;
  } catch (error) {
    console.error('Error sending email:', error);
    throw error;
  }
};

/**
 * Send password reset email to a user
 * @param {Object} userData - User data including email and password
 * @param {string} appUrl - The application URL for login
 * @returns {Promise} - Nodemailer send mail promise
 */
const sendPasswordResetEmail = async (userData, appUrl = 'http://localhost:3000') => {
  try {
    const mailOptions = {
      from: process.env.EMAIL_FROM || 'Fleet Management System <mahdi.maraoui11@gmail.com>',
      to: userData.email,
      subject: 'Your Password Has Been Reset',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e9e9e9; border-radius: 5px;">
          <h2 style="color: #333; border-bottom: 1px solid #eee; padding-bottom: 10px;">Fleet Management System Password Reset</h2>
          
          <p>Hello ${userData.fullName},</p>
          
          <p>Your password has been reset by the Fleet Manager. Here are your updated login credentials:</p>
          
          <div style="background-color: #f9f9f9; padding: 15px; border-radius: 4px; margin: 15px 0;">
            <p style="margin: 5px 0;"><strong>Email:</strong> ${userData.email}</p>
            <p style="margin: 5px 0;"><strong>New Password:</strong> ${userData.password}</p>
          </div>
          
          <p>You can access the system using the following link:</p>
          
          <p><a href="${appUrl}" style="display: inline-block; background-color: #4CAF50; color: white; padding: 10px 15px; text-decoration: none; border-radius: 4px;">Log In Now</a></p>
          
          <p>If you have any questions, please contact your Fleet Manager.</p>
          
          <p style="color: #777; font-size: 12px; margin-top: 20px; border-top: 1px solid #eee; padding-top: 10px;">This is an automated message. Please do not reply to this email.</p>
        </div>
      `
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Password reset email sent successfully:', info.messageId);
    return info;
  } catch (error) {
    console.error('Error sending password reset email:', error);
    throw error;
  }
};

module.exports = {
  sendLoginCredentials,
  sendPasswordResetEmail
};
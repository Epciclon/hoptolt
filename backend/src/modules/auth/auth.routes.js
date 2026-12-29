const express = require('express');
const router = express.Router();
const authController = require('./auth.controller');
const { authenticate } = require('../../common/middlewares/auth.middleware');
const { authLimiter, registerLimiter, resendVerificationLimiter } = require('../../common/middlewares/security.middleware');
const { validateResendVerification, validateUpdateProfile } = require('./auth.validator');

router.post('/auth/check-availability', authController.checkAvailability);

router.post('/auth/sync-profile', registerLimiter, authController.syncProfile);

router.post('/auth/login', authLimiter, authController.login);

router.post('/auth/resend-verification', resendVerificationLimiter, validateResendVerification, authController.resendVerification);

router.get('/auth/resolve-email', authLimiter, authController.resolveEmail);

router.get('/auth/me', authenticate, authController.getMe);

router.patch('/auth/active-galpon', authenticate, authController.setActiveGalpon);

router.put('/auth/profile', authenticate, validateUpdateProfile, authController.updateProfile);

router.post('/auth/profile/delete', authenticate, authController.deleteAccount);

module.exports = router;

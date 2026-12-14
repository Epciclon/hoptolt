const express = require('express');
const router = express.Router();
const invitationController = require('./invitation.controller');
const { validateCreateInvitation } = require('./invitation.validator');
const { authenticate } = require('../../common/middlewares/auth.middleware');

router.use('/invitations', authenticate);
router.use('/galpones', authenticate);

router.get('/invitations/me', invitationController.getMyPendingInvitations);

router.get('/galpones/:galponId/invitations', invitationController.getInvitationsByGalpon);

router.post('/galpones/:galponId/invitations', validateCreateInvitation, invitationController.createInvitation);

router.post('/invitations/:token/accept', invitationController.acceptInvitation);

router.delete('/invitations/:token', invitationController.revokeInvitation);

module.exports = router;

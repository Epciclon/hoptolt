const express = require('express');
const router = express.Router();
const notificationController = require('./notification.controller');
const { authenticate } = require('../../common/middlewares/auth.middleware');

router.use(authenticate);

router.post('/', notificationController.createNotification);

router.get('/', notificationController.getMyNotifications);

router.get('/unread-count', notificationController.getUnreadCount);

router.patch('/:id/read', notificationController.markAsRead);

router.patch('/mark-all-read', notificationController.markAllAsRead);

router.delete('/:id', notificationController.deleteNotification);

module.exports = router;

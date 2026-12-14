const cron = require('node-cron');
const notificationService = require('../../modules/notification/notification.service');

const startFeedingCron = () => {
    cron.schedule('*/5 * * * *', async () => {
        try {
            await notificationService.checkAllProfilesFeedingNotifications();
        } catch (error) {
            console.error('Error en el cron de recordatorios de alimentación:', error.message);
        }
    });

    notificationService.checkAllProfilesFeedingNotifications().catch(err => {
        console.error('Error en verificación inicial de recordatorios de alimentación:', err.message);
    });
};

module.exports = startFeedingCron;

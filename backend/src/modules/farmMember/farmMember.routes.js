const express = require('express');
const router = express.Router();
const farmMemberController = require('./farmMember.controller');
const { validateUpdateWorker, validateLogReportAudit } = require('./farmMember.validator');
const { authenticate } = require('../../common/middlewares/auth.middleware');

router.use('/farm-members', authenticate);
router.use('/galpones', authenticate);

router.get('/farm-members/me', farmMemberController.getMembershipsForMe);

router.get('/galpones/:galponId/workers', farmMemberController.getWorkersByGalpon);

router.get('/galpones/:galponId/members', farmMemberController.getAllMembersByGalpon);

router.get('/farm-members/:id', farmMemberController.getWorkerById);

router.put('/farm-members/:id', validateUpdateWorker, farmMemberController.updateWorker);

router.get('/galpones/:galponId/audit-logs', farmMemberController.getAuditLogsByGalpon);

router.post('/galpones/:galponId/reports/audit', validateLogReportAudit, farmMemberController.logReportAudit);

router.delete('/farm-members/:id', farmMemberController.removeWorker);

module.exports = router;

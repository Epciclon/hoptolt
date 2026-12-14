require('../../setup');

jest.mock('../../../src/modules/farmMember/farmMember.repository');
jest.mock('../../../src/modules/galpon/galpon.repository');
jest.mock('../../../src/modules/notification/notification.service', () => ({
  createNotification: jest.fn().mockResolvedValue({ id: 1 }),
}));
jest.mock('../../../src/common/helpers/audit.helper', () => ({
  recordWorkerChange: jest.fn().mockResolvedValue(undefined),
}));

const farmMemberRepository = require('../../../src/modules/farmMember/farmMember.repository');
const galponRepository = require('../../../src/modules/galpon/galpon.repository');
const farmMemberService = require('../../../src/modules/farmMember/farmMember.service');
const notificationService = require('../../../src/modules/notification/notification.service');
const { recordWorkerChange } = require('../../../src/common/helpers/audit.helper');
const { Op } = require('sequelize');
const { Profile, Cage, Assignment, Notification, WorkerPermission, AuditLog } = require('../../../src/domain/models');

describe('FarmMemberService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getWorkersByGalpon', () => {
    it('returns workers for galpon', async () => {
      farmMemberRepository.findByGalponId.mockResolvedValue([{ id: 1, role: 'worker' }, { id: 2, role: 'owner' }]);
      farmMemberRepository.findMembership.mockResolvedValue({ id: 1, role: 'owner', status: 'active' });

      const result = await farmMemberService.getWorkersByGalpon(1, 'p1');
      expect(result).toHaveLength(1);
      expect(result[0].role).toBe('worker');
    });

    it('throws when not owner', async () => {
      farmMemberRepository.findMembership.mockResolvedValue({ id: 1, role: 'worker', status: 'active' });
      await expect(farmMemberService.getWorkersByGalpon(1, 'p1')).rejects.toMatchObject({ statusCode: 403 });
    });
  });

  describe('createWorkerMembership', () => {
    it('creates worker membership', async () => {
      farmMemberRepository.findMembership.mockResolvedValue(null);
      farmMemberRepository.create.mockResolvedValue({ id: 1, profileId: 'p1', galponId: 1, role: 'worker', status: 'active' });

      const result = await farmMemberService.createWorkerMembership('p1', 1);
      expect(result.role).toBe('worker');
    });

    it('throws when already active member', async () => {
      farmMemberRepository.findMembership.mockResolvedValue({ id: 1, status: 'active' });
      await expect(farmMemberService.createWorkerMembership('p1', 1)).rejects.toMatchObject({ statusCode: 400 });
    });

    it('reactivates existing inactive membership', async () => {
      farmMemberRepository.findMembership.mockResolvedValue({ id: 1, status: 'inactive' });
      farmMemberRepository.update = jest.fn().mockResolvedValue({ id: 1, status: 'active', role: 'worker' });

      await farmMemberService.createWorkerMembership('p1', 1);
      expect(farmMemberRepository.update).toHaveBeenCalled();
    });
  });

  describe('updateWorker', () => {
    beforeEach(() => {
      farmMemberRepository.findMembership.mockResolvedValue({ id: 2, role: 'owner', status: 'active' });
      Profile.findByPk.mockResolvedValue({ id: 'p1', fullName: 'Owner Name', username: 'owner' });
      galponRepository.findById.mockResolvedValue({ id: 1, name: 'Galpon 1' });
      Notification.findAll = jest.fn().mockResolvedValue([]);
      Notification.destroy = jest.fn().mockResolvedValue(0);
      WorkerPermission.findAll = jest.fn().mockResolvedValue([]);
    });

    it('updates worker permissions, cages, and sends contract notification for sensitive modules', async () => {
      farmMemberRepository.findById.mockResolvedValue({
        id: 1, role: 'worker', galponId: 1, profileId: 'w1',
        permissions: [{ moduleName: 'cleaning', canCreate: true }],
        assignedCages: [{ cage: { number: 3 } }],
      });
      farmMemberRepository.replacePermissions = jest.fn().mockResolvedValue(undefined);
      farmMemberRepository.replaceWorkerCages = jest.fn().mockResolvedValue(undefined);
      Cage.findOne = jest.fn().mockResolvedValue({ id: 10, number: 12, galponId: 1 });
      Assignment.count = jest.fn().mockResolvedValue(2);
      Cage.findAll = jest.fn().mockResolvedValue([{ id: 10, number: 12 }]);
      WorkerPermission.findAll = jest.fn().mockResolvedValue([
        { moduleName: 'cages', canRead: true },
        { moduleName: 'rabbits', canCreate: true }
      ]);
      Notification.findAll = jest.fn().mockResolvedValue([{ id: 99 }]);

      const result = await farmMemberService.updateWorker(
        1,
        {
          permissions: [
            { moduleName: 'feeding', canCreate: true, canRead: true },
            { moduleName: 'cages', canRead: true }
          ],
          cageIds: [10]
        },
        'p1'
      );
      expect(result).toBeDefined();
      expect(Notification.destroy).toHaveBeenCalled();
      expect(notificationService.createNotification).toHaveBeenCalled();
    });

    it('throws 400 when assigning unoccupied cage or cage outside galpon', async () => {
      farmMemberRepository.findById.mockResolvedValue({
        id: 1, role: 'worker', galponId: 1, profileId: 'w1',
        permissions: [], assignedCages: [],
      });
      Cage.findOne = jest.fn().mockResolvedValue({ id: 10, number: 12, galponId: 1 });
      Assignment.count = jest.fn().mockResolvedValue(0);

      await expect(farmMemberService.updateWorker(1, { cageIds: [10] }, 'p1')).rejects.toMatchObject({ statusCode: 400 });

      Cage.findOne = jest.fn().mockResolvedValue(null);
      await expect(farmMemberService.updateWorker(1, { cageIds: [99] }, 'p1')).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws when member not found', async () => {
      farmMemberRepository.findById.mockResolvedValue(null);
      await expect(farmMemberService.updateWorker(999, {}, 'p1')).rejects.toMatchObject({ statusCode: 404 });
    });

    it('throws when trying to edit owner', async () => {
      farmMemberRepository.findById.mockResolvedValue({ id: 1, role: 'owner', galponId: 1 });
      await expect(farmMemberService.updateWorker(1, {}, 'p1')).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('removeWorker', () => {
    beforeEach(() => {
      farmMemberRepository.findById.mockResolvedValue({ id: 1, role: 'worker', galponId: 1, profileId: 'w1' });
      farmMemberRepository.findMembership.mockResolvedValue({ id: 2, role: 'owner', status: 'active' });
      farmMemberRepository.findByProfileId.mockResolvedValue([]);
      galponRepository.findById.mockResolvedValue({ id: 1, name: 'Galpon 1' });
      Profile.findByPk.mockResolvedValue({ id: 'p1', username: 'owner', activeGalponId: 1, update: jest.fn().mockResolvedValue({}) });
      Notification.destroy = jest.fn().mockResolvedValue(1);
    });

    it('deactivates worker, clears activeGalponId, and sends removal notification', async () => {
      farmMemberRepository.deactivate = jest.fn().mockResolvedValue(true);
      await farmMemberService.removeWorker(1, 'p1');
      expect(farmMemberRepository.deactivate).toHaveBeenCalled();
      expect(Notification.destroy).toHaveBeenCalled();
      expect(notificationService.createNotification).toHaveBeenCalledWith(
        'w1',
        expect.objectContaining({
          type: 'error',
          title: 'Has sido eliminado del galpón',
        })
      );
    });

    it('clears only removed galpon notifications when worker has another active galpon', async () => {
      farmMemberRepository.deactivate = jest.fn().mockResolvedValue(true);
      farmMemberRepository.findByProfileId.mockResolvedValue([
        { id: 1, galponId: 1, status: 'active' },
        { id: 3, galponId: 2, status: 'active' },
      ]);
      await farmMemberService.removeWorker(1, 'p1');
      expect(Notification.destroy).toHaveBeenCalled();
      expect(notificationService.createNotification).toHaveBeenCalledTimes(1);
    });

    it('throws when trying to remove owner', async () => {
      farmMemberRepository.findById.mockResolvedValue({ id: 1, role: 'owner', galponId: 1 });
      await expect(farmMemberService.removeWorker(1, 'p1')).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('audit logs and report logging', () => {
    it('_stripAndExtractLegacyCages and _extractShiftLogMeta parse legacy summaries', () => {
      const parsed = farmMemberService._stripAndExtractLegacyCages('Turno tarde pendiente [Jaulas: 3, 1, 7]');
      expect(parsed.cleanSummary).toBe('Turno tarde pendiente');
      expect(parsed.bracketCages).toEqual([3, 1, 7]);

      const meta = farmMemberService._extractShiftLogMeta({
        createdAt: new Date('2026-11-10T10:00:00Z'),
        details: { summary: 'Cierre con 2 jaulas [Jaulas: 8, 2]', itemName: 'Turno de la mañana' }
      });
      expect(meta.cages).toEqual([2, 8]);
      expect(meta.shiftKey).toBe('mañana');
      expect(meta.unfedCount).toBe(2);
    });

    it('getAuditLogsByGalpon returns deduplicated system logs and worker logs with filters', async () => {
      farmMemberRepository.findMembership.mockResolvedValue({ id: 2, role: 'owner', status: 'active' });
      const saveMock = jest.fn().mockResolvedValue({});
      AuditLog.findAll = jest.fn().mockResolvedValue([
        {
          id: 1,
          createdAt: new Date('2026-11-10T10:00:00Z'),
          details: { summary: 'Turno [Jaulas: 1]', unfedCount: 1, shift: 'mañana', date: '2026-11-10' },
          changed: jest.fn(),
          save: saveMock
        },
        {
          id: 2,
          createdAt: new Date('2026-11-10T10:05:00Z'),
          details: { summary: 'Turno [Jaulas: 1, 2]', unfedCount: 2, shift: 'mañana', date: '2026-11-10' },
          changed: jest.fn(),
          save: saveMock
        }
      ]);
      AuditLog.destroy = jest.fn().mockResolvedValue(1);
      AuditLog.findAndCountAll = jest.fn().mockResolvedValue({ count: 1, rows: [{ id: 2 }] });

      const sysRes = await farmMemberService.getAuditLogsByGalpon(
        1,
        'p1',
        { isSystem: true, entity: 'feeding', action: 'Turno cerrado con pendientes', startDate: '2026-11-01', endDate: '2026-11-30' },
        1,
        10
      );
      expect(AuditLog.destroy).toHaveBeenCalledWith({ where: { id: { [Op.in]: [1] } } });
      expect(sysRes.total).toBe(1);

      const workerRes = await farmMemberService.getAuditLogsByGalpon(1, 'p1', { profileId: 'w1' }, 1, 15);
      expect(workerRes.logs).toHaveLength(1);
    });

    it('logReportAudit updates existing recent log or creates new audit record', async () => {
      const saveMock = jest.fn().mockResolvedValue({});
      AuditLog.findOne = jest.fn().mockResolvedValueOnce({
        action: 'consultar',
        details: { after: { moduleLabel: 'Conejos' } },
        changed: jest.fn(),
        save: saveMock
      }).mockResolvedValueOnce(null);

      const updatedRes = await farmMemberService.logReportAudit(1, 'w1', { moduleName: 'rabbits', format: 'pdf' });
      expect(saveMock).toHaveBeenCalled();
      expect(updatedRes.updated).toBe(true);

      const createdRes = await farmMemberService.logReportAudit(1, 'w1', { moduleName: 'rabbits', moduleLabel: 'Conejos', format: 'preview' });
      expect(recordWorkerChange).toHaveBeenCalledWith(expect.objectContaining({ action: 'consultar', entity: 'reports' }));
      expect(createdRes.success).toBe(true);
    });
  });

  describe('getWorkerById', () => {
    it('returns worker when owner', async () => {
      farmMemberRepository.findById.mockResolvedValue({ id: 1, role: 'worker', galponId: 1 });
      farmMemberRepository.findMembership.mockResolvedValue({ id: 2, role: 'owner', status: 'active' });

      const result = await farmMemberService.getWorkerById(1, 'p1');
      expect(result.id).toBe(1);
    });

    it('throws when not found', async () => {
      farmMemberRepository.findById.mockResolvedValue(null);
      await expect(farmMemberService.getWorkerById(999, 'p1')).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('getAllMembersByGalpon', () => {
    it('returns all members', async () => {
      farmMemberRepository.findByGalponId.mockResolvedValue([{ id: 1, role: 'owner' }, { id: 2, role: 'worker' }]);
      const result = await farmMemberService.getAllMembersByGalpon(1);
      expect(result).toHaveLength(2);
    });
  });

  describe('getMembershipsForUser', () => {
    it('returns memberships for profile', async () => {
      farmMemberRepository.findByProfileId.mockResolvedValue([{ id: 1, galponId: 1, role: 'owner' }]);
      const result = await farmMemberService.getMembershipsForUser('p1');
      expect(result).toHaveLength(1);
    });
  });

  describe('createOwnerMembership', () => {
    it('creates owner membership', async () => {
      farmMemberRepository.findMembership.mockResolvedValue(null);
      farmMemberRepository.create.mockResolvedValue({ id: 1, role: 'owner', status: 'active' });

      const result = await farmMemberService.createOwnerMembership('p1', 1);
      expect(result.role).toBe('owner');
    });

    it('reactivates existing membership as owner', async () => {
      farmMemberRepository.findMembership.mockResolvedValue({ id: 1, status: 'inactive' });
      farmMemberRepository.update = jest.fn().mockResolvedValue({ id: 1, status: 'active', role: 'owner' });

      const result = await farmMemberService.createOwnerMembership('p1', 1);
      expect(result.role).toBe('owner');
    });
  });
});

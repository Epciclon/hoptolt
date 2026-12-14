require('../../setup');

jest.mock('../../../src/modules/notification/notification.repository');
jest.mock('../../../src/modules/growth/growth.service', () => ({
  processDailyGrowth: jest.fn().mockResolvedValue(undefined),
}));

const notificationRepository = require('../../../src/modules/notification/notification.repository');
const notificationService = require('../../../src/modules/notification/notification.service');
const growthService = require('../../../src/modules/growth/growth.service');
const { Notification, FarmMember, Galpon, Reproduction, Rabbit, Cage, Cleaning, WorkerCage, WorkerPermission, Assignment } = require('../../../src/domain/models');

describe('NotificationService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createNotification', () => {
    it('creates a notification and returns DTO', async () => {
      notificationRepository.create.mockResolvedValue({ id: 1, type: 'info', title: 'Test', message: 'Hello', data: null, read: false, createdAt: '2024-01-01' });

      const result = await notificationService.createNotification('p1', { type: 'info', title: 'Test', message: 'Hello', data: null });
      expect(result.id).toBe(1);
      expect(result.title).toBe('Test');
    });
  });

  describe('createRabbitAssignmentNotification', () => {
    beforeEach(() => {
      Cage.findByPk = jest.fn().mockResolvedValue({ id: 1, number: 5 });
      WorkerCage.findAll = jest.fn().mockResolvedValue([{ farmMemberId: 1 }]);
      FarmMember.findAll = jest.fn().mockResolvedValue([{ id: 1, role: 'worker', status: 'active', profileId: 'w1' }]);
      Notification.bulkCreate = jest.fn().mockResolvedValue([{ id: 1 }]);
    });

    it('notifies workers about rabbit assignment', async () => {
      await notificationService.createRabbitAssignmentNotification(1, 'R001', true);
      expect(Notification.bulkCreate).toHaveBeenCalled();
    });

    it('does nothing when cage not found', async () => {
      Cage.findByPk = jest.fn().mockResolvedValue(null);
      await expect(notificationService.createRabbitAssignmentNotification(1, 'R001', true)).resolves.not.toThrow();
    });
  });

  describe('getNotificationsByProfile', () => {
    beforeEach(() => {
      FarmMember.findAll = jest.fn().mockResolvedValue([]);
      Galpon.findAll = jest.fn().mockResolvedValue([]);
      Assignment.findAll = jest.fn().mockResolvedValue([]);
      Notification.findAll = jest.fn().mockResolvedValue([]);
      notificationRepository.findByProfileId.mockResolvedValue([{ id: 1, type: 'info', title: 'Test', message: 'Hello', data: null, read: false, createdAt: '2024-01-01' }]);
    });

    it('returns notifications with auto-checks', async () => {
      notificationRepository.countByProfileId = jest.fn().mockResolvedValue(1);
      const result = await notificationService.getNotificationsByProfile('p1');
      expect(result.data).toHaveLength(1);
      expect(growthService.processDailyGrowth).toHaveBeenCalledWith('p1');
    });
  });

  describe('getUnreadCount', () => {
    beforeEach(() => {
      FarmMember.findAll = jest.fn().mockResolvedValue([]);
      Galpon.findAll = jest.fn().mockResolvedValue([]);
      Assignment.findAll = jest.fn().mockResolvedValue([]);
      Notification.findAll = jest.fn().mockResolvedValue([]);
      notificationRepository.countUnread.mockResolvedValue(3);
    });

    it('returns unread count', async () => {
      const result = await notificationService.getUnreadCount('p1');
      expect(result).toBe(3);
    });
  });

  describe('markAsRead', () => {
    it('marks notification as read', async () => {
      notificationRepository.markAsRead.mockResolvedValue({ id: 1, read: true, type: 'info', title: 'Test', message: '', data: null, createdAt: '2024-01-01' });

      const result = await notificationService.markAsRead(1);
      expect(result.read).toBe(true);
    });

    it('returns null when not found', async () => {
      notificationRepository.markAsRead.mockResolvedValue(null);
      const result = await notificationService.markAsRead(999);
      expect(result).toBeNull();
    });
  });

  describe('markAllAsRead', () => {
    it('marks all notifications as read', async () => {
      notificationRepository.markAllAsRead.mockResolvedValue(undefined);
      const result = await notificationService.markAllAsRead('p1');
      expect(result.success).toBe(true);
    });
  });

  describe('deleteNotification', () => {
    it('deletes notification', async () => {
      notificationRepository.delete = jest.fn().mockResolvedValue(true);
      const result = await notificationService.deleteNotification(1);
      expect(notificationRepository.delete).toHaveBeenCalledWith(1);
    });
  });

  describe('checkAndCreateBirthNotifications', () => {
    beforeEach(() => {
      FarmMember.findAll = jest.fn().mockResolvedValue([]);
      Galpon.findAll = jest.fn().mockResolvedValue([{ id: 1 }]);
    });

    it('checks and creates birth notifications for upcoming births and cleans stale alerts', async () => {
      const todayStr = new Date().toLocaleDateString('sv', { timeZone: 'America/Guayaquil' });
      Reproduction.findAll = jest.fn().mockResolvedValue([
        {
          id: 10,
          galponId: 1,
          femaleId: 5,
          estimatedBirthDate: todayStr,
          female: { code: 'F005', name: 'Perla', assignments: [{ cageNumber: 4 }] }
        }
      ]);
      Notification.findAll = jest.fn().mockResolvedValue([
        { id: 88, data: JSON.stringify({ type: 'birth_warning', reproductionId: 999 }) }
      ]);
      Notification.bulkCreate = jest.fn().mockResolvedValue([]);
      Notification.destroy = jest.fn().mockResolvedValue(1);

      await notificationService.checkAndCreateBirthNotifications('p1');
      expect(Notification.bulkCreate).toHaveBeenCalled();
      expect(Notification.destroy).toHaveBeenCalled();
    });
  });

  describe('checkAndCreateWeaningNotifications', () => {
    beforeEach(() => {
      FarmMember.findAll = jest.fn().mockResolvedValue([]);
      Galpon.findAll = jest.fn().mockResolvedValue([{ id: 1 }]);
    });

    it('checks and creates weaning notifications when lactation >= 30 days', async () => {
      Reproduction.findAll = jest.fn().mockResolvedValue([
        {
          id: 20,
          galponId: 1,
          femaleId: 6,
          estimatedBirthDate: '2024-01-01',
          female: { code: 'F006', name: 'Nube', assignments: [{ cageNumber: 2 }] }
        }
      ]);
      Notification.findAll = jest.fn().mockResolvedValue([]);
      Notification.create = jest.fn().mockResolvedValue({ id: 1 });
      Notification.destroy = jest.fn().mockResolvedValue(0);

      await notificationService.checkAndCreateWeaningNotifications('p1');
      expect(Notification.create).toHaveBeenCalled();
    });
  });

  describe('checkAndCreateCleaningNotifications', () => {
    beforeEach(() => {
      Assignment.findAll = jest.fn().mockResolvedValue([{ cageId: 1 }]);
      FarmMember.findAll = jest.fn().mockResolvedValue([]);
      Galpon.findAll = jest.fn().mockResolvedValue([{ id: 1 }]);
    });

    it('checks and creates cleaning notifications', async () => {
      Cage.findAll = jest.fn().mockResolvedValue([{ id: 1, number: 5 }]);
      Cleaning.findAll = jest.fn().mockResolvedValue([{ cageId: 1, cleaningDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000) }]);
      Assignment.findAll = jest.fn().mockResolvedValue([{ cageId: 1 }]);
      Notification.findAll = jest.fn().mockResolvedValue([]);
      Notification.bulkCreate = jest.fn().mockResolvedValue([]);

      await expect(notificationService.checkAndCreateCleaningNotifications('p1')).resolves.not.toThrow();
    });

    it('does nothing when no assigned cages', async () => {
      Assignment.findAll = jest.fn().mockResolvedValue([]);
      await expect(notificationService.checkAndCreateCleaningNotifications('p1')).resolves.not.toThrow();
    });
  });

  describe('checkAndCreateFeedingNotifications', () => {
    beforeEach(() => {
      FarmMember.findAll = jest.fn().mockResolvedValue([]);
      Galpon.findAll = jest.fn().mockResolvedValue([]);
      Notification.findAll = jest.fn().mockResolvedValue([]);
      Notification.bulkCreate = jest.fn().mockResolvedValue([]);
      Notification.destroy = jest.fn().mockResolvedValue(1);
    });

    it('checks and handles feeding notifications without throwing', async () => {
      await expect(notificationService.checkAndCreateFeedingNotifications('p1')).resolves.not.toThrow();
    });

    it('checkAllProfilesFeedingNotifications checks unique owned and worker profiles', async () => {
      Galpon.findAll = jest.fn().mockResolvedValue([{ profileId: 'p1' }, { profileId: 'p2' }]);
      FarmMember.findAll = jest.fn().mockResolvedValue([{ profileId: 'p2' }, { profileId: 'w1' }]);
      const spy = jest.spyOn(notificationService, 'checkAndCreateFeedingNotifications').mockResolvedValue(undefined);

      await notificationService.checkAllProfilesFeedingNotifications();
      expect(spy).toHaveBeenCalledTimes(3);
      spy.mockRestore();
    });
  });

  describe('cleaning intervals and assignment content helpers', () => {
    it('_findDirtyCages merges overlapping occupation intervals and flags cages >= 3 days', () => {
      const now = Date.now();
      const fiveDaysAgo = new Date(now - 5 * 24 * 60 * 60 * 1000).toISOString();
      const cages = [{ id: 1, number: 12, galponId: 1 }];
      const cleanings = [{ cageId: 1, cleaningDate: fiveDaysAgo }];
      const assignments = [
        { cageId: 1, status: 'asignado', assignedAt: fiveDaysAgo },
        { cageId: 1, status: 'liberado', assignedAt: fiveDaysAgo, updatedAt: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString() }
      ];

      const dirty = notificationService._findDirtyCages(cages, cleanings, assignments, now);
      expect(dirty).toHaveLength(1);
      expect(dirty[0].daysWithoutCleaning).toBeGreaterThanOrEqual(5);
    });

    it('_syncCleaningNotification updates existing grouped notification or creates new one', async () => {
      const updateMock = jest.fn().mockResolvedValue({});
      Notification.destroy = jest.fn().mockResolvedValue(1);
      Notification.create = jest.fn().mockResolvedValue({ id: 2 });

      await notificationService._syncCleaningNotification(
        'p1',
        [{ cageId: 1, cageNumber: 4, daysWithoutCleaning: 4 }],
        [{ id: 10, title: 'Old', message: 'Old', data: { pendingCages: [], cagesCount: 0 }, update: updateMock }]
      );
      expect(updateMock).toHaveBeenCalled();

      await notificationService._syncCleaningNotification(
        'p1',
        [{ cageId: 1, cageNumber: 4, daysWithoutCleaning: 4 }, { cageId: 2, cageNumber: 5, daysWithoutCleaning: 3 }],
        [{ id: 11, title: 'Legacy', message: 'Legacy', data: {} }]
      );
      expect(Notification.destroy).toHaveBeenCalledWith({ where: { id: [11] } });
      expect(Notification.create).toHaveBeenCalled();
    });

    it('_buildAssignmentNotificationContent handles single female and multi-rabbit removal', () => {
      const single = notificationService._normalizeRabbitIdentifiers([{ name: 'Estrella', code: 'R1', sex: 'hembra' }]);
      const singleText = notificationService._buildAssignmentNotificationContent(7, single, true);
      expect(singleText.title).toBe('Nueva Asignación de Coneja');

      const multi = notificationService._normalizeRabbitIdentifiers(['R1', 'R2']);
      const removedText = notificationService._buildAssignmentNotificationContent(7, multi, false);
      expect(removedText.title).toBe('Conejos Removidos');
    });
  });
});


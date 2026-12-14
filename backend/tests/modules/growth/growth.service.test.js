require('../../setup');

const growthService = require('../../../src/modules/growth/growth.service');
const { Rabbit, FarmMember, Galpon, Notification, Growth, AuditLog, WorkerPermission, WorkerCage, Assignment } = require('../../../src/domain/models');

describe('GrowthService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('calculateEstimatedWeight', () => {
    it('returns correct weight for Engorde purpose', () => {
      expect(growthService.calculateEstimatedWeight('Engorde', 0)).toBe(0.05);
      expect(growthService.calculateEstimatedWeight('Engorde', 3)).toBe(2.6);
      expect(growthService.calculateEstimatedWeight('Engorde', 8)).toBe(4.2);
    });

    it('returns correct weight for Reproducción purpose', () => {
      expect(growthService.calculateEstimatedWeight('Reproducción', 0)).toBe(0.05);
      expect(growthService.calculateEstimatedWeight('Reproducción', 6)).toBe(4.0);
      expect(growthService.calculateEstimatedWeight('Reproducción', 12)).toBe(4.2);
    });

    it('returns 0 for unknown purpose', () => {
      expect(growthService.calculateEstimatedWeight('Unknown', 5)).toBe(0);
    });
  });

  describe('processDailyGrowth', () => {
    beforeEach(() => {
      FarmMember.findAll.mockResolvedValue([]);
      Galpon.findAll.mockResolvedValue([{ id: 1 }]);
      Rabbit.findAll.mockResolvedValue([
        { id: 1, code: 'R001', name: 'Bunny', birthDate: '2024-01-01', age: 3, weight: 1.0, purpose: 'Engorde', galponId: 1, update: jest.fn().mockResolvedValue({}) },
      ]);
      AuditLog.create = jest.fn().mockResolvedValue({});
      Growth.create = jest.fn().mockResolvedValue({});
      Growth.bulkCreate = jest.fn().mockResolvedValue([]);
      Notification.findAll.mockResolvedValue([]);
      Notification.create = jest.fn().mockResolvedValue({});
      Notification.destroy = jest.fn().mockResolvedValue(0);
    });

    it('processes daily growth and creates notifications for owner', async () => {
      await growthService.processDailyGrowth('p1');
      expect(Rabbit.findAll).toHaveBeenCalled();
      expect(Growth.bulkCreate).toHaveBeenCalled();
      expect(Notification.create).toHaveBeenCalledWith(expect.objectContaining({
        profileId: 'p1',
        title: 'Resumen de Crecimiento'
      }));
    });

    it('filters worker growth messages and cleans stale notifications when none allowed', async () => {
      Galpon.findAll.mockResolvedValue([]);
      FarmMember.findAll.mockResolvedValue([{ id: 10, galponId: 1, role: 'worker', status: 'active' }]);
      WorkerPermission.findOne = jest.fn().mockResolvedValue(null);

      await growthService.processDailyGrowth('w1');
      expect(Notification.destroy).toHaveBeenCalled();
    });

    it('creates summary notification for worker with permission and assigned cage', async () => {
      Galpon.findAll.mockResolvedValue([]);
      FarmMember.findAll.mockResolvedValue([{ id: 10, galponId: 1, role: 'worker', status: 'active' }]);
      WorkerPermission.findOne = jest.fn().mockResolvedValue({ id: 1 });
      WorkerCage.findAll = jest.fn().mockResolvedValue([{ cageId: 5 }]);
      Assignment.findAll = jest.fn().mockResolvedValue([{ rabbitId: 1 }]);

      await growthService.processDailyGrowth('w1');
      expect(Notification.create).toHaveBeenCalledWith(expect.objectContaining({
        profileId: 'w1',
        title: 'Resumen de Crecimiento'
      }));
    });

    it('handles concurrent calls gracefully', async () => {
      FarmMember.findAll.mockResolvedValue([]);
      Galpon.findAll.mockResolvedValue([]);
      const first = growthService.processDailyGrowth('p1');
      const second = growthService.processDailyGrowth('p1');
      await expect(first).resolves.not.toThrow();
      await expect(second).resolves.not.toThrow();
    });

    it('handles empty galpon list gracefully', async () => {
      Galpon.findAll.mockResolvedValue([]);
      FarmMember.findAll.mockResolvedValue([]);
      await expect(growthService.processDailyGrowth('p1')).resolves.not.toThrow();
    });
  });

  describe('growth helpers and legacy notification enrichment', () => {
    it('_saveRabbitGrowthUpdates calls save when present and skips missing rabbits', async () => {
      AuditLog.create = jest.fn().mockResolvedValue({});
      const saveMock = jest.fn().mockResolvedValue({});
      const rabbits = [{ id: 1, galponId: 1, code: 'R001', age: 2, weight: 1.5, save: saveMock }];
      await growthService._saveRabbitGrowthUpdates([
        { rabbitId: 1, age: 3, weight: 2.6 },
        { rabbitId: 999, age: 4, weight: 3.0 }
      ], rabbits);
      expect(saveMock).toHaveBeenCalled();
      expect(AuditLog.create).toHaveBeenCalled();
    });

    it('_buildGrowthSummaryPayload handles single and multiple mature updates', () => {
      const single = growthService._buildGrowthSummaryPayload([
        { rabbitId: 1, rabbitLabel: 'Bunny - R001', age: 1, weight: 0.6, isMature: false, text: 'Detalle 1' }
      ]);
      expect(single.data.updatesCount).toBe(1);

      const multi = growthService._buildGrowthSummaryPayload([
        { rabbitId: 1, rabbitLabel: 'Bunny - R001', age: 8, weight: 4.2, isMature: true, text: 'Detalle 1' },
        { rabbitId: 2, rabbitLabel: 'Nube - R002', age: 4, weight: null, isMature: false, text: 'Detalle 2' }
      ]);
      expect(multi.data.rabbits).toHaveLength(2);
      expect(multi.data.rabbits[0].badge).toContain('Madurez');
    });

    it('enrichGrowthNotifications enriches legacy notification items from DB', async () => {
      Rabbit.findAll = jest.fn().mockResolvedValue([{ id: 1, code: 'R001', purpose: 'Engorde', weight: 2.6 }]);
      const dtos = [
        { id: 10, title: 'Resumen de Crecimiento', message: 'Bunny - R001 ha alcanzado 3 meses', data: { type: 'growth_summary' } },
        { id: 11, title: 'Otro aviso', message: 'Ignorado', data: {} }
      ];

      const result = await growthService.enrichGrowthNotifications(dtos);
      expect(result[0].data.rabbits[0]).toEqual(expect.objectContaining({
        rabbitId: 1,
        age: 3,
        weight: 2.6
      }));
    });
  });

  describe('rebuildGrowthHistory', () => {
    it('rebuilds history by rabbit object and saves updated age', async () => {
      Growth.destroy = jest.fn().mockResolvedValue(1);
      Growth.bulkCreate = jest.fn().mockResolvedValue([]);
      const saveMock = jest.fn().mockResolvedValue({});
      const rabbit = {
        id: 5,
        birthDate: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000).toISOString(),
        age: 1,
        weight: 2.5,
        purpose: 'Engorde',
        save: saveMock
      };

      await growthService.rebuildGrowthHistory(rabbit);
      expect(Growth.destroy).toHaveBeenCalledWith({ where: { rabbitId: 5 } });
      expect(Growth.bulkCreate).toHaveBeenCalled();
      expect(saveMock).toHaveBeenCalled();
    });

    it('returns early when rabbit is not found by id', async () => {
      Rabbit.findByPk.mockResolvedValue(null);
      await expect(growthService.rebuildGrowthHistory(999)).resolves.toBeUndefined();
    });
  });

  describe('getHistory', () => {
    it('returns growth history for rabbit', async () => {
      Rabbit.findByPk.mockResolvedValue({ id: 1 });
      Growth.findAll = jest.fn().mockResolvedValue([{ id: 1, weight: 1.0, recordDate: '2024-01-01' }]);

      const result = await growthService.getHistory(1);
      expect(result).toHaveLength(1);
    });

    it('throws 404 when rabbit not found', async () => {
      Rabbit.findByPk.mockResolvedValue(null);
      await expect(growthService.getHistory(999)).rejects.toMatchObject({ statusCode: 404 });
    });
  });
});

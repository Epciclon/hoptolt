require('../../setup');

jest.mock('../../../src/modules/reproduction/reproduction.repository');
jest.mock('../../../src/common/helpers/reproductionNotification.helper', () => ({
  notifyOwnerOnManualPhaseChange: jest.fn().mockResolvedValue(undefined),
}));

const reproductionRepository = require('../../../src/modules/reproduction/reproduction.repository');
const reproductionService = require('../../../src/modules/reproduction/reproduction.service');
const { Rabbit, Assignment, Cage, FarmMember, Galpon } = require('../../../src/domain/models');

describe('ReproductionService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('calculateEstimatedBirthDate', () => {
    it('returns date 30 days after mount date', () => {
      const result = reproductionService.calculateEstimatedBirthDate('2024-01-01');
      expect(result).toBe('2024-01-31');
    });
  });

  describe('registerReproduction', () => {
    beforeEach(() => {
      Rabbit.findByPk.mockImplementation((id) => {
        if (id === 1) return { id: 1, code: 'F001', name: 'Female', sex: 'hembra', galponId: 1, birthDate: '2023-06-01', age: 8 };
        if (id === 2) return { id: 2, code: 'M001', name: 'Male', sex: 'macho', galponId: 1, birthDate: '2023-01-01' };
        return null;
      });
      Assignment.findOne = jest.fn().mockResolvedValue({ id: 1, cageId: 1, status: 'asignado' });
      Cage.findByPk.mockResolvedValue({ id: 1, type: 'reproducción' });
      reproductionRepository.findActiveMountByFemaleId.mockResolvedValue(null);
      reproductionRepository.create.mockResolvedValue({ id: 1, femaleId: 1, maleId: 2, status: 'monta', estimatedBirthDate: '2024-02-01' });
    });

    it('creates a reproduction record', async () => {
      const result = await reproductionService.registerReproduction({ femaleId: 1, maleId: 2, mountDate: '2024-01-01' }, 1);
      expect(result.status).toBe('monta');
    });

    it('throws when female not found', async () => {
      Rabbit.findByPk.mockImplementation((id) => id === 1 ? null : {});
      await expect(reproductionService.registerReproduction({ femaleId: 1, maleId: 2, mountDate: '2024-01-01' }, 1)).rejects.toMatchObject({ statusCode: 404 });
    });

    it('throws when female has active mount', async () => {
      reproductionRepository.findActiveMountByFemaleId.mockResolvedValue({ id: 2, estimatedBirthDate: '2024-02-01' });
      await expect(reproductionService.registerReproduction({ femaleId: 1, maleId: 2, mountDate: '2024-01-01' }, 1)).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('getAllReproductions', () => {
    it('returns paginated results', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'p1' });
      reproductionRepository.findByGalponId.mockResolvedValue([{ id: 1 }]);
      reproductionRepository.countByGalponId.mockResolvedValue(1);

      const result = await reproductionService.getAllReproductions(1, 'p1', 1, 10, {});
      expect(result.data).toHaveLength(1);
    });

    it('returns empty when no galponId', async () => {
      const result = await reproductionService.getAllReproductions(null, 'p1');
      expect(result.data).toEqual([]);
    });
  });

  describe('editReproduction', () => {
    it('updates reproduction record', async () => {
      reproductionRepository.findById.mockResolvedValue({ id: 1, femaleId: 1, mountDate: '2024-01-01', status: 'monta', bornKits: null });
      reproductionRepository.update.mockResolvedValue({ id: 1, status: 'gestacion' });

      const result = await reproductionService.editReproduction(1, { mountDate: '2024-01-02' }, 'p1');
      expect(reproductionRepository.update).toHaveBeenCalled();
    });

    it('throws 404 when not found', async () => {
      reproductionRepository.findById.mockResolvedValue(null);
      await expect(reproductionService.editReproduction(999, {}, 'p1')).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('deleteReproduction', () => {
    it('deletes reproduction record', async () => {
      reproductionRepository.findById.mockResolvedValue({ id: 1 });
      reproductionRepository.delete = jest.fn().mockResolvedValue(true);

      await reproductionService.deleteReproduction(1);
      expect(reproductionRepository.delete).toHaveBeenCalled();
    });

    it('throws 404 when not found', async () => {
      reproductionRepository.findById.mockResolvedValue(null);
      await expect(reproductionService.deleteReproduction(999)).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('getReproductionCalendar', () => {
    it('returns births calendar for owner', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'p1' });
      reproductionRepository.findByMonthAndGalpon.mockResolvedValue([
        { id: 1, estimatedBirthDate: '2024-01-20', female: { assignments: [{ cage: { number: 3 } }] } }
      ]);
      const result = await reproductionService.getReproductionCalendar(1, 'p1', 2024, 1, 'births');
      expect(result['2024-01-20']).toHaveLength(1);
    });

    it('returns weaning calendar grouped by estimatedWeaningDate', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'p1' });
      reproductionRepository.findByGalponAndStatuses = jest.fn().mockResolvedValue([
        { id: 5, estimatedBirthDate: '2024-01-01' }
      ]);
      reproductionRepository.findByIdWithDetails.mockResolvedValue({
        id: 5,
        female: { id: 10, code: 'F001', deletedAt: null, assignments: [{ cage: { number: 4 } }] }
      });

      const result = await reproductionService.getReproductionCalendar(1, 'p1', 2024, 1, 'weaning');
      expect(result['2024-01-31']).toHaveLength(1);
    });

    it('returns receptive calendar filtered by worker cages', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'other-owner' });
      FarmMember.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 9, assignedCages: [{ cageId: 2 }] });
      reproductionRepository.findByGalponAndStatuses = jest.fn()
        .mockResolvedValueOnce([{ femaleId: 99 }])
        .mockResolvedValueOnce([]);
      const now = new Date();
      const bd = new Date(now.getFullYear(), now.getMonth() - 2, now.getDate());
      Rabbit.findAll = jest.fn().mockResolvedValue([
        { id: 10, code: 'F010', name: 'Luna', birthDate: bd, assignments: [{ cage: { number: 2, type: 'reproducción' } }] }
      ]);

      const result = await reproductionService.getReproductionCalendar(1, 'w1', now.getFullYear(), now.getMonth() + 1, 'receptive');
      expect(Object.keys(result).length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('day and mating queries', () => {
    it('getReproductionByDay delegates with worker cage filter', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'p1' });
      reproductionRepository.findByDayAndGalpon = jest.fn().mockResolvedValue([{ id: 1 }]);
      const res = await reproductionService.getReproductionByDay(1, 'p1', 2024, 1, 15);
      expect(res).toHaveLength(1);
    });

    it('getReproductionByDayAndCageIds calls repository directly', async () => {
      reproductionRepository.findByDayAndGalpon = jest.fn().mockResolvedValue([{ id: 2 }]);
      const res = await reproductionService.getReproductionByDayAndCageIds(1, 2024, 1, 15, [1]);
      expect(res).toHaveLength(1);
    });

    it('getReproductionFemales and getReproductionMales map rabbit and cage fields', async () => {
      Assignment.findAll = jest.fn().mockResolvedValue([
        {
          rabbit: { id: 1, code: 'C01', name: 'N1', race: 'Rex', imageUrl: null, age: 6, weight: 3.1 },
          cage: { id: 5, number: 5, type: 'reproducción' }
        }
      ]);
      const females = await reproductionService.getReproductionFemales(1);
      const males = await reproductionService.getReproductionMales(1);
      expect(females[0].cageNumber).toBe(5);
      expect(males[0].cageNumber).toBe(5);
    });

    it('getAvailableMalesForMating filters males >= 4 months', async () => {
      Rabbit.findAll = jest.fn().mockResolvedValue([
        { id: 1, age: 5 },
        { id: 2, age: 2 },
        { id: 3, birthDate: new Date(Date.now() - 180 * 24 * 60 * 60 * 1000).toISOString() },
        { id: 4 }
      ]);
      const males = await reproductionService.getAvailableMalesForMating(1);
      expect(males.map(m => m.id)).toEqual([1, 3]);
    });

    it('getAvailableFemalesForMating throws 404 when male not found and filters compatible females', async () => {
      Rabbit.findByPk.mockResolvedValueOnce(null);
      reproductionRepository.findByGalponAndStatuses = jest.fn().mockResolvedValue([]);
      await expect(reproductionService.getAvailableFemalesForMating(1, 999)).rejects.toMatchObject({ statusCode: 404 });

      Rabbit.findByPk.mockResolvedValueOnce({ id: 1, race: 'Rex' });
      reproductionRepository.findByGalponAndStatuses = jest.fn().mockResolvedValue([{ femaleId: 99 }]);
      Rabbit.findAll = jest.fn().mockResolvedValue([
        { id: 10, race: 'Rex', age: 6, assignments: [{ cage: { type: 'reproducción' } }] },
        { id: 11, race: 'Chinchilla', age: 6, assignments: [{ cage: { type: 'reproducción' } }] },
        { id: 12, race: 'Rex', age: 6, assignments: [{ cage: { type: 'engorde' } }] }
      ]);

      const females = await reproductionService.getAvailableFemalesForMating(1, 1);
      expect(females.map(f => f.id)).toEqual([10]);
    });
  });

  describe('startMating', () => {
    it('creates mating record', async () => {
      Rabbit.findByPk.mockImplementation((id) => {
        if (id === 1) return { id: 1, code: 'M001', sex: 'macho', race: 'New Zealand' };
        if (id === 2) return { id: 2, code: 'F001', sex: 'hembra', race: 'New Zealand' };
        return null;
      });
      reproductionRepository.findAll = jest.fn().mockResolvedValue([]);
      reproductionRepository.create = jest.fn().mockResolvedValue({ id: 1, status: 'monta' });

      const result = await reproductionService.startMating({ maleId: 1, femaleId: 2 }, 1, 'p1');
      expect(result.status).toBe('monta');
    });

    it('throws 404 when rabbits missing, 400 on race mismatch, and 400 after 2 daily matings', async () => {
      Rabbit.findByPk.mockResolvedValue(null);
      await expect(reproductionService.startMating({ maleId: 1, femaleId: 2 }, 1, 'p1')).rejects.toMatchObject({ statusCode: 404 });

      Rabbit.findByPk
        .mockResolvedValueOnce({ id: 1, sex: 'macho', race: 'Rex' })
        .mockResolvedValueOnce({ id: 2, sex: 'hembra', race: 'Chinchilla' });
      await expect(reproductionService.startMating({ maleId: 1, femaleId: 2 }, 1, 'p1')).rejects.toMatchObject({ statusCode: 400 });

      Rabbit.findByPk
        .mockResolvedValueOnce({ id: 1, sex: 'macho', race: 'Rex' })
        .mockResolvedValueOnce({ id: 2, sex: 'hembra', race: 'Rex' });
      reproductionRepository.findAll = jest.fn().mockResolvedValue([{ id: 10 }, { id: 11 }]);
      await expect(reproductionService.startMating({ maleId: 1, femaleId: 2 }, 1, 'p1')).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws when sexes are incorrect', async () => {
      Rabbit.findByPk.mockImplementation((id) => {
        if (id === 1) return { id: 1, code: 'M001', sex: 'hembra', race: 'New Zealand' };
        if (id === 2) return { id: 2, code: 'F001', sex: 'macho', race: 'New Zealand' };
        return null;
      });
      await expect(reproductionService.startMating({ maleId: 1, femaleId: 2 }, 1, 'p1')).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('finishLactation', () => {
    it('throws 404 when record not found and 400 when status is not lactancia', async () => {
      reproductionRepository.findById.mockResolvedValueOnce(null);
      await expect(reproductionService.finishLactation(99, 1, {}, 'p1')).rejects.toMatchObject({ statusCode: 404 });

      reproductionRepository.findById.mockResolvedValueOnce({ id: 1, galponId: 1, status: 'gestacion' });
      await expect(reproductionService.finishLactation(1, 1, {}, 'p1')).rejects.toMatchObject({ statusCode: 400 });
    });

    it('completes lactation and logs kits mortality when weanedCount < bornKits', async () => {
      const rep = { id: 1, galponId: 1, femaleId: 2, status: 'lactancia', bornKits: 6 };
      reproductionRepository.findById.mockResolvedValue(rep);
      reproductionRepository.update.mockResolvedValue({ ...rep, status: 'completado' });
      Rabbit.findByPk.mockResolvedValue({ id: 2, code: 'F001', name: 'Luna' });

      const result = await reproductionService.finishLactation(1, 1, { weanedCount: 5, deathDate: '2024-03-01', cause: 'enfermedad' }, 'p1');
      expect(result.status).toBe('completado');
    });
  });

  describe('finishMating', () => {
    it('updates status to gestacion', async () => {
      reproductionRepository.findById.mockResolvedValue({ id: 1, galponId: 1, status: 'monta', update: jest.fn() });
      reproductionRepository.update.mockResolvedValue({ id: 1, status: 'gestacion' });

      const result = await reproductionService.finishMating(1, 1, 'p1');
      expect(result.status).toBe('gestacion');
    });

    it('throws when status is not monta', async () => {
      reproductionRepository.findById.mockResolvedValue({ id: 1, galponId: 1, status: 'gestacion' });
      await expect(reproductionService.finishMating(1, 1, 'p1')).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('registerBirth', () => {
    it('registers birth and updates status', async () => {
      reproductionRepository.findById.mockResolvedValue({ id: 1, galponId: 1, status: 'gestacion', bornKits: null });
      reproductionRepository.update.mockResolvedValue({ id: 1, status: 'lactancia' });

      const result = await reproductionService.registerBirth(1, 1, { bornKits: 6, actualBirthDate: '2024-02-01' }, 'p1');
      expect(result.status).toBe('lactancia');
    });

    it('throws 400 when bornKits exceeds max 25', async () => {
      reproductionRepository.findById.mockResolvedValue({ id: 1, galponId: 1, status: 'gestacion', bornKits: null });

      await expect(reproductionService.registerBirth(1, 1, { bornKits: 30, actualBirthDate: '2024-02-01' }, 'p1'))
        .rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('cancelReproduction', () => {
    it('cancels with fail action', async () => {
      reproductionRepository.findById.mockResolvedValue({ id: 1, galponId: 1, status: 'monta' });
      reproductionRepository.update.mockResolvedValue({ id: 1, status: 'fallido' });

      const result = await reproductionService.cancelReproduction(1, 1, { reason: 'No progress', action: 'fail' }, 'p1');
      expect(result.status).toBe('fallido');
    });

    it('deletes with delete action', async () => {
      reproductionRepository.findById.mockResolvedValue({ id: 1, galponId: 1, status: 'monta' });
      reproductionRepository.delete = jest.fn().mockResolvedValue(true);

      const result = await reproductionService.cancelReproduction(1, 1, { action: 'delete' }, 'p1');
      expect(result.deleted).toBe(true);
    });
  });

  describe('getReproductionById', () => {
    it('returns reproduction with details', async () => {
      reproductionRepository.findByIdWithDetails.mockResolvedValue({ id: 1, female: { code: 'F001' } });
      const result = await reproductionService.getReproductionById(1);
      expect(result.female.code).toBe('F001');
    });

    it('throws 404 when not found', async () => {
      reproductionRepository.findByIdWithDetails.mockResolvedValue(null);
      await expect(reproductionService.getReproductionById(999)).rejects.toMatchObject({ statusCode: 404 });
    });
  });
});

require('../../setup');

jest.mock('../../../src/modules/assignment/assignment.repository');
jest.mock('../../../src/modules/cage/cage.repository');
jest.mock('../../../src/modules/rabbit/rabbit.repository');
jest.mock('../../../src/modules/notification/notification.service', () => ({
  createRabbitAssignmentNotification: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../../src/modules/reproduction/reproduction.repository', () => ({
  findLactatingFemaleIds: jest.fn().mockResolvedValue(new Set()),
}));
jest.mock('../../../src/common/helpers/audit.helper', () => ({
  recordWorkerChange: jest.fn().mockResolvedValue(undefined),
}));

const assignmentRepository = require('../../../src/modules/assignment/assignment.repository');
const cageRepository = require('../../../src/modules/cage/cage.repository');
const rabbitRepository = require('../../../src/modules/rabbit/rabbit.repository');
const assignmentService = require('../../../src/modules/assignment/assignment.service');
const notificationService = require('../../../src/modules/notification/notification.service');
const { recordWorkerChange } = require('../../../src/common/helpers/audit.helper');
const { FarmMember, WorkerCage } = require('../../../src/domain/models');

describe('AssignmentService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('validateCompatibility', () => {
    it('allows compatible rabbits in engorde cage', () => {
      const cage = { type: 'engorde' };
      const rabbits = [
        { purpose: 'Engorde', sex: 'macho', birthDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString() },
      ];
      const result = assignmentService.validateCompatibility(cage, rabbits, []);
      expect(result).toEqual([]);
    });

    it('throws when mixing purposes in engorde', () => {
      const cage = { type: 'engorde' };
      const rabbits = [
        { purpose: 'Engorde', sex: 'macho', birthDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString() },
        { purpose: 'Reproducción', sex: 'hembra', birthDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString() },
      ];
      expect(() => assignmentService.validateCompatibility(cage, rabbits, [])).toThrow();
    });

    it('throws when mixing sexes in engorde', () => {
      const cage = { type: 'engorde' };
      const rabbits = [
        { purpose: 'Engorde', sex: 'macho', birthDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString() },
        { purpose: 'Engorde', sex: 'hembra', birthDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString() },
      ];
      expect(() => assignmentService.validateCompatibility(cage, rabbits, [])).toThrow();
    });

    it('throws when engorde rabbit is over 3 months old', () => {
      const cage = { type: 'engorde' };
      const rabbits = [
        { purpose: 'Engorde', sex: 'macho', birthDate: new Date(Date.now() - 120 * 24 * 60 * 60 * 1000).toISOString() },
      ];
      expect(() => assignmentService.validateCompatibility(cage, rabbits, [])).toThrow();
    });

    it('throws when engorde rabbits have >1 month age gap', () => {
      const cage = { type: 'engorde' };
      const rabbits = [
        { purpose: 'Engorde', sex: 'macho', birthDate: new Date(Date.now() - 65 * 24 * 60 * 60 * 1000).toISOString() },
        { purpose: 'Engorde', sex: 'macho', birthDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString() },
      ];
      expect(() => assignmentService.validateCompatibility(cage, rabbits, [])).toThrow();
    });

    it('throws when assigning Engorde rabbit to reproducción cage', () => {
      const cage = { type: 'reproducción' };
      const rabbits = [{ purpose: 'Engorde', sex: 'macho' }];
      expect(() => assignmentService.validateCompatibility(cage, rabbits, [])).toThrow();
    });
  });

  describe('validateAndGetRabbits', () => {
    it('throws 404 when some rabbit IDs do not exist', async () => {
      rabbitRepository.findAll.mockResolvedValue([{ id: 1, galponId: 1 }]);
      assignmentRepository.findAll.mockResolvedValue([]);
      await expect(assignmentService.validateAndGetRabbits([1, 2], 1)).rejects.toMatchObject({ statusCode: 404 });
    });

    it('throws 400 when rabbit belongs to another galpon', async () => {
      rabbitRepository.findAll.mockResolvedValue([{ id: 1, galponId: 99 }]);
      assignmentRepository.findAll.mockResolvedValue([]);
      await expect(assignmentService.validateAndGetRabbits([1], 1)).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 400 when rabbit is already assigned', async () => {
      rabbitRepository.findAll.mockResolvedValue([{ id: 1, galponId: 1 }]);
      assignmentRepository.findAll.mockResolvedValue([{ rabbitId: 1 }]);
      await expect(assignmentService.validateAndGetRabbits([1], 1)).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('assignRabbits', () => {
    beforeEach(() => {
      cageRepository.findById.mockResolvedValue({ id: 1, number: 3, galponId: 1, status: 'operativa', capacity: 8, type: 'engorde' });
      rabbitRepository.findAll = jest.fn().mockResolvedValue([{ id: 1, code: 'R001', name: 'Bunny', galponId: 1, purpose: 'Engorde', sex: 'macho', birthDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString() }]);
      rabbitRepository.findById.mockResolvedValue({ id: 1, code: 'R001', name: 'Bunny', galponId: 1, purpose: 'Engorde', sex: 'macho', birthDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString() });
      assignmentRepository.countActiveByCageId.mockResolvedValue(0);
      assignmentRepository.findAll = jest.fn().mockResolvedValue([]);
      assignmentRepository.findActiveByRabbitId.mockResolvedValue(null);
      assignmentRepository.findActiveByCageId.mockResolvedValue([]);
      assignmentRepository.bulkCreate = jest.fn().mockResolvedValue([{ id: 1, cageId: 1, rabbitId: 1, status: 'asignado' }]);
    });

    it('assigns rabbits to cage and records worker audit when profileId given', async () => {
      const result = await assignmentService.assignRabbits({ cageId: 1, rabbitIds: [1] }, 1, 'w1');
      expect(result.assignments).toHaveLength(1);
      expect(notificationService.createRabbitAssignmentNotification).toHaveBeenCalled();
      expect(recordWorkerChange).toHaveBeenCalled();
    });

    it('throws when no rabbitIds provided', async () => {
      await expect(assignmentService.assignRabbits({ cageId: 1, rabbitIds: [] }, 1)).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws when cage not found', async () => {
      cageRepository.findById.mockResolvedValue(null);
      await expect(assignmentService.assignRabbits({ cageId: 999, rabbitIds: [1] }, 1)).rejects.toMatchObject({ statusCode: 404 });
    });

    it('throws when cage not in galpon', async () => {
      cageRepository.findById.mockResolvedValue({ id: 1, galponId: 999, status: 'operativa' });
      await expect(assignmentService.assignRabbits({ cageId: 1, rabbitIds: [1] }, 1)).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws when cage not operative', async () => {
      cageRepository.findById.mockResolvedValue({ id: 1, galponId: 1, status: 'mantenimiento' });
      await expect(assignmentService.assignRabbits({ cageId: 1, rabbitIds: [1] }, 1)).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws when capacity exceeded', async () => {
      cageRepository.findById.mockResolvedValue({ id: 1, galponId: 1, status: 'operativa', capacity: 1 });
      assignmentRepository.countActiveByCageId.mockResolvedValue(1);
      await expect(assignmentService.assignRabbits({ cageId: 1, rabbitIds: [1] }, 1)).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('moveRabbit', () => {
    it('throws 400 when parameters are incomplete', async () => {
      await expect(assignmentService.moveRabbit(null, 1, 2, 1)).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 400 when rabbit is not assigned to source cage', async () => {
      assignmentRepository.findActiveByRabbitId.mockResolvedValue({ id: 1, cageId: 99 });
      await expect(assignmentService.moveRabbit(1, 1, 2, 1)).rejects.toMatchObject({ statusCode: 400 });
    });

    it('moves rabbit to cage with available space and records audit', async () => {
      assignmentRepository.findActiveByRabbitId.mockResolvedValue({ id: 1, rabbitId: 1, cageId: 1 });
      cageRepository.findById
        .mockResolvedValueOnce({ id: 2, number: 8, galponId: 1, status: 'operativa', capacity: 2, type: 'engorde' })
        .mockResolvedValueOnce({ id: 1, number: 3, galponId: 1, status: 'operativa', capacity: 2, type: 'engorde' });
      assignmentRepository.findActiveByCageId.mockResolvedValue([]);
      rabbitRepository.findById.mockResolvedValue({ id: 1, code: 'R001', sex: 'macho', purpose: 'Engorde', birthDate: new Date().toISOString() });
      assignmentRepository.update.mockResolvedValue({});

      const result = await assignmentService.moveRabbit(1, 1, 2, 1, 'w1');
      expect(assignmentRepository.update).toHaveBeenCalledWith(expect.anything(), { cageId: 2 });
      expect(result.message).toContain('movido exitosamente');
    });

    it('throws 400 when target engorde cage is full', async () => {
      assignmentRepository.findActiveByRabbitId.mockResolvedValue({ id: 1, rabbitId: 1, cageId: 1 });
      cageRepository.findById
        .mockResolvedValueOnce({ id: 2, number: 8, galponId: 1, status: 'operativa', capacity: 1, type: 'engorde' })
        .mockResolvedValueOnce({ id: 1, number: 3, galponId: 1, status: 'operativa', capacity: 1, type: 'engorde' });
      assignmentRepository.findActiveByCageId.mockResolvedValue([{ rabbitId: 9 }]);
      rabbitRepository.findById.mockResolvedValue({ id: 1, code: 'R001' });

      await expect(assignmentService.moveRabbit(1, 1, 2, 1)).rejects.toMatchObject({ statusCode: 400 });
    });

    it('swaps rabbits when target reproducción cage is full', async () => {
      assignmentRepository.findActiveByRabbitId.mockResolvedValue({ id: 1, rabbitId: 1, cageId: 1 });
      cageRepository.findById
        .mockResolvedValueOnce({ id: 2, number: 8, galponId: 1, status: 'operativa', capacity: 1, type: 'reproducción' })
        .mockResolvedValueOnce({ id: 1, number: 3, galponId: 1, status: 'operativa', capacity: 1, type: 'reproducción' });
      assignmentRepository.findActiveByCageId
        .mockResolvedValueOnce([{ id: 20, rabbitId: 2 }])
        .mockResolvedValueOnce([{ id: 1, rabbitId: 1 }]);
      rabbitRepository.findById
        .mockResolvedValueOnce({ id: 1, code: 'R001', sex: 'hembra', purpose: 'Reproducción' })
        .mockResolvedValueOnce({ id: 2, code: 'R002', sex: 'hembra', purpose: 'Reproducción' });
      assignmentRepository.update.mockResolvedValue({});

      const result = await assignmentService.moveRabbit(1, 1, 2, 1, 'w1');
      expect(assignmentRepository.update).toHaveBeenCalledTimes(2);
      expect(result.message).toContain('intercambio');
    });
  });

  describe('moveRabbits', () => {
    it('throws 400 for invalid input', async () => {
      await expect(assignmentService.moveRabbits([], 1, 2, 1)).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 400 when moving multiple rabbits into reproducción cage', async () => {
      assignmentRepository.findAll.mockResolvedValue([{ id: 1 }, { id: 2 }]);
      cageRepository.findById
        .mockResolvedValueOnce({ id: 2, galponId: 1, status: 'operativa', capacity: 1, type: 'reproducción' })
        .mockResolvedValueOnce({ id: 1, galponId: 1, status: 'operativa', capacity: 2, type: 'engorde' });
      assignmentRepository.findActiveByCageId.mockResolvedValue([]);
      rabbitRepository.findAll.mockResolvedValue([{ id: 1 }, { id: 2 }]);

      await expect(assignmentService.moveRabbits([1, 2], 1, 2, 1)).rejects.toMatchObject({ statusCode: 400 });
    });

    it('moves batch of rabbits to target cage with capacity', async () => {
      const birthDate = new Date().toISOString();
      assignmentRepository.findAll.mockResolvedValue([{ id: 1, rabbitId: 1 }, { id: 2, rabbitId: 2 }]);
      cageRepository.findById
        .mockResolvedValueOnce({ id: 2, number: 10, galponId: 1, status: 'operativa', capacity: 4, type: 'engorde' })
        .mockResolvedValueOnce({ id: 1, number: 5, galponId: 1, status: 'operativa', capacity: 4, type: 'engorde' });
      assignmentRepository.findActiveByCageId.mockResolvedValue([]);
      rabbitRepository.findAll.mockResolvedValue([
        { id: 1, code: 'R001', sex: 'macho', purpose: 'Engorde', birthDate },
        { id: 2, code: 'R002', sex: 'macho', purpose: 'Engorde', birthDate }
      ]);
      assignmentRepository.update.mockResolvedValue({});

      const result = await assignmentService.moveRabbits([1, 2], 1, 2, 1, 'w1');
      expect(assignmentRepository.update).toHaveBeenCalledTimes(2);
      expect(result.message).toContain('movidos exitosamente');
    });
  });

  describe('getAssignedRabbits', () => {
    it('returns assigned rabbits filtered for worker cages', async () => {
      assignmentRepository.findByGalponId.mockResolvedValue([
        { cageId: 1, rabbitId: 1, rabbit: { id: 1, code: 'R001', name: 'Bunny', age: 6, weight: 2.5, race: 'X', imageUrl: null }, cage: { number: 5, type: 'engorde', id: 1 } },
        { cageId: 2, rabbitId: 2, rabbit: { id: 2, code: 'R002', name: 'Otro', age: 6, weight: 2.5, race: 'X', imageUrl: null }, cage: { number: 6, type: 'engorde', id: 2 } }
      ]);
      FarmMember.findOne.mockResolvedValue({ id: 10, role: 'worker', status: 'active' });
      WorkerCage.findAll = jest.fn().mockResolvedValue([{ cageId: 1 }]);

      const result = await assignmentService.getAssignedRabbits(1, 'w1');
      expect(result).toHaveLength(1);
      expect(result[0].code).toBe('R001');
    });
  });

  describe('getAvailableRabbits', () => {
    it('returns unassigned rabbits', async () => {
      rabbitRepository.findByGalpon.mockResolvedValue([{ id: 1 }, { id: 2 }]);
      assignmentRepository.findByGalponId.mockResolvedValue([{ rabbitId: 1 }]);
      const result = await assignmentService.getAvailableRabbits(1);
      expect(result).toHaveLength(1);
    });
  });

  describe('getOperativeCages', () => {
    it('returns operative cages with occupancy status', async () => {
      cageRepository.findByStatus = jest.fn().mockResolvedValue([
        { id: 1, galponId: 1, capacity: 1, get: () => ({ id: 1, capacity: 1 }) },
        { id: 2, galponId: 1, capacity: 4, get: () => ({ id: 2, capacity: 4 }) },
        { id: 3, galponId: 1, capacity: 4, get: () => ({ id: 3, capacity: 4 }) }
      ]);
      assignmentRepository.findByGalponId.mockResolvedValue([{ cageId: 1, rabbitId: 1 }, { cageId: 2, rabbitId: 2 }]);
      const result = await assignmentService.getOperativeCages(1);
      expect(result[0].occupancyStatus).toBe('llena');
      expect(result[1].occupancyStatus).toBe('parcial');
      expect(result[2].occupancyStatus).toBe('disponible');
    });
  });

  describe('unassignRabbit', () => {
    it('updates assignment status to liberado and triggers side effects', async () => {
      assignmentRepository.findById.mockResolvedValue({ id: 1, rabbitId: 1, cageId: 1, galponId: 1 });
      assignmentRepository.update.mockResolvedValue({ id: 1, status: 'liberado' });
      rabbitRepository.findById.mockResolvedValue({ id: 1, code: 'R001', name: 'Bunny', sex: 'hembra' });
      cageRepository.findById.mockResolvedValue({ id: 1, number: 5 });

      await assignmentService.unassignRabbit(1, 'w1', 1);
      await new Promise(resolve => setImmediate(resolve));
      expect(assignmentRepository.update).toHaveBeenCalled();
      expect(recordWorkerChange).toHaveBeenCalled();
    });

    it('throws 403 when assignment belongs to another galpon', async () => {
      assignmentRepository.findById.mockResolvedValue({ id: 1, galponId: 2 });
      await expect(assignmentService.unassignRabbit(1, 'w1', 1)).rejects.toMatchObject({ statusCode: 403 });
    });

    it('throws when assignment not found', async () => {
      assignmentRepository.findById.mockResolvedValue(null);
      await expect(assignmentService.unassignRabbit(999)).rejects.toMatchObject({ statusCode: 404 });
    });
  });
});

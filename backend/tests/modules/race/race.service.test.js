require('../../setup');

jest.mock('../../../src/modules/race/race.repository');

const raceRepository = require('../../../src/modules/race/race.repository');
const raceService = require('../../../src/modules/race/race.service');
const { Rabbit, Galpon } = require('../../../src/domain/models');

describe('RaceService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('registerRace', () => {
    it('creates a new race', async () => {
      raceRepository.findByNameAndProfile.mockResolvedValue(null);
      raceRepository.create.mockResolvedValue({ id: 1, name: 'New Zealand', description: 'Great breed', profileId: 'p1' });

      const result = await raceService.registerRace({ name: 'New Zealand', description: 'Great breed', imageUrl: null }, 'p1');
      expect(result.name).toBe('New Zealand');
    });

    it('throws when name is already in use', async () => {
      raceRepository.findByNameAndProfile.mockResolvedValue({ id: 1 });
      await expect(raceService.registerRace({ name: 'New Zealand', description: 'Great breed' }, 'p1')).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('getRaceById', () => {
    it('returns race when found', async () => {
      raceRepository.findById.mockResolvedValue({ id: 1, name: 'New Zealand' });
      const result = await raceService.getRaceById(1);
      expect(result.id).toBe(1);
    });

    it('throws 404 when not found', async () => {
      raceRepository.findById.mockResolvedValue(null);
      await expect(raceService.getRaceById(999)).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('getAllRaces', () => {
    it('returns paginated results', async () => {
      raceRepository.findByProfile.mockResolvedValue([{ id: 1, name: 'New Zealand' }]);
      raceRepository.countByProfile.mockResolvedValue(1);

      const result = await raceService.getAllRaces('p1', {}, 1, 10);
      expect(result.data).toHaveLength(1);
    });

    it('returns empty when no profileId', async () => {
      const result = await raceService.getAllRaces(null);
      expect(result.data).toEqual([]);
    });
  });

  describe('editRaceDescription', () => {
    it('updates race', async () => {
      raceRepository.findById.mockResolvedValue({ id: 1, name: 'New Zealand' });
      raceRepository.update.mockResolvedValue({ id: 1, description: 'Updated description' });

      const result = await raceService.editRaceDescription(1, { description: 'Updated description' });
      expect(raceRepository.update).toHaveBeenCalled();
    });

    it('throws 404 when race not found', async () => {
      raceRepository.findById.mockResolvedValue(null);
      await expect(raceService.editRaceDescription(999, { description: 'test' })).rejects.toMatchObject({ statusCode: 404 });
    });

    it('rejects renaming when target race name already exists for owner', async () => {
      raceRepository.findById.mockResolvedValue({ id: 1, name: 'Nueva Zelanda', profileId: 'p1', galponId: 5 });
      raceRepository.findByNameAndProfile.mockResolvedValue({ id: 2, name: 'Rex' });

      await expect(raceService.editRaceDescription(1, { name: 'Rex', description: 'Otra desc' }, 'p1', 5))
        .rejects.toMatchObject({ statusCode: 400 });
    });

    it('renames race and updates rabbits without colliding with existing prefixes or codes', async () => {
      const raceUpdate = jest.fn().mockResolvedValue({ id: 1, name: 'Nueva Zelanda', description: 'Actualizada', imageUrl: null });
      raceRepository.findById.mockResolvedValue({ id: 1, name: 'Vieja', profileId: 'p1', galponId: 5, update: raceUpdate });
      raceRepository.findByNameAndProfile.mockResolvedValue(null);
      Galpon.findAll = jest.fn().mockResolvedValue([{ id: 5 }]);

      const r1Update = jest.fn().mockResolvedValue(true);
      const r2Update = jest.fn().mockResolvedValue(true);
      Rabbit.findAll
        .mockResolvedValueOnce([
          { id: 10, galponId: 5, code: 'NZ001', update: r1Update },
          { id: 11, galponId: 5, code: 'V001', update: r2Update }
        ])
        .mockResolvedValueOnce([
          { id: 99, code: 'NZ001' }
        ]);

      await raceService.editRaceDescription(1, { name: 'Nueva Zelanda', description: 'Actualizada' }, 'p1', 5);

      expect(raceUpdate).toHaveBeenCalled();
      expect(r1Update).toHaveBeenCalledWith(expect.objectContaining({ race: 'Nueva Zelanda' }), expect.any(Object));
      expect(r2Update).toHaveBeenCalledWith(expect.objectContaining({ race: 'Nueva Zelanda' }), expect.any(Object));
      const r1Final = r1Update.mock.calls[r1Update.mock.calls.length - 1][0].code;
      const r2Final = r2Update.mock.calls[r2Update.mock.calls.length - 1][0].code;
      expect(r1Final.startsWith('NUZ')).toBe(true);
      expect(r2Final.startsWith('NUZ')).toBe(true);
      expect(r1Final).not.toBe(r2Final);
    });

    it('computes unique suffix when all name prefixes are taken and avoids batch code collisions', async () => {
      const raceServiceInstance = raceService;
      const taken = new Set(['R', 'RE', 'REX']);
      expect(raceServiceInstance._computeUniquePrefix('Rex', taken)).toBe('REXA');

      const codes = new Set(['REXA001']);
      const generated = raceServiceInstance._buildUniqueCode('REXA', '001', codes);
      expect(generated).not.toBe('REXA001');
      expect(generated.startsWith('REXA')).toBe(true);

      const raceUpdate = jest.fn().mockResolvedValue({ id: 1, name: 'Rex', description: 'Desc', imageUrl: null });
      raceRepository.findById.mockResolvedValue({ id: 1, name: 'Old', profileId: 'p1', galponId: 5, update: raceUpdate });
      raceRepository.findByNameAndProfile.mockResolvedValue(null);
      Galpon.findAll = jest.fn().mockResolvedValue([{ id: 5 }]);

      const batchAUpdate = jest.fn().mockResolvedValue(true);
      const batchBUpdate = jest.fn().mockResolvedValue(true);
      Rabbit.findAll
        .mockResolvedValueOnce([
          { id: 1, galponId: 5, code: 'R002', update: batchAUpdate },
          { id: 2, galponId: 5, code: 'R001', update: batchBUpdate }
        ])
        .mockResolvedValueOnce([]);

      await raceService.editRaceDescription(1, { name: 'Rex', description: 'Desc' }, 'p1', 5);
      expect(batchAUpdate).toHaveBeenCalled();
      expect(batchBUpdate).toHaveBeenCalled();
    });
  });

  describe('deleteRace', () => {
    it('deletes race', async () => {
      raceRepository.findById.mockResolvedValue({ id: 1, name: 'New Zealand' });
      Rabbit.count = jest.fn().mockResolvedValue(0);
      raceRepository.delete = jest.fn().mockResolvedValue(true);

      await raceService.deleteRace(1);
      expect(raceRepository.delete).toHaveBeenCalled();
    });

    it('prevents deletion when rabbits are associated', async () => {
      raceRepository.findById.mockResolvedValue({ id: 1, name: 'New Zealand' });
      Rabbit.count = jest.fn().mockResolvedValue(3);

      await expect(raceService.deleteRace(1)).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 404 when race not found', async () => {
      raceRepository.findById.mockResolvedValue(null);
      await expect(raceService.deleteRace(999)).rejects.toMatchObject({ statusCode: 404 });
    });
  });
});

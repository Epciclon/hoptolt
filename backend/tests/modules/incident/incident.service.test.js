require('../../setup');

jest.mock('../../../src/modules/incident/incident.repository');
const incidentRepository = require('../../../src/modules/incident/incident.repository');
const incidentService = require('../../../src/modules/incident/incident.service');
const { Galpon, FarmMember, Cage } = require('../../../src/domain/models');

describe('IncidentService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getUserRole', () => {
    it('returns owner when user owns the galpon', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      const res = await incidentService.getUserRole('owner1', 1);
      expect(res.role).toBe('owner');
    });

    it('returns worker when user is a farm member', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      FarmMember.findOne.mockResolvedValue({ id: 5, profileId: 'worker1', galponId: 1, role: 'worker' });
      const res = await incidentService.getUserRole('worker1', 1);
      expect(res.role).toBe('worker');
    });

    it('throws 404 when galpon does not exist', async () => {
      Galpon.findByPk.mockResolvedValue(null);
      await expect(incidentService.getUserRole('u1', 999)).rejects.toMatchObject({ statusCode: 404 });
    });

    it('throws 403 when user has no membership', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      FarmMember.findOne.mockResolvedValue(null);
      await expect(incidentService.getUserRole('stranger', 1)).rejects.toMatchObject({ statusCode: 403 });
    });
  });

  describe('createIncident', () => {
    beforeEach(() => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      FarmMember.findOne.mockResolvedValue({ id: 5, profileId: 'worker1', galponId: 1, role: 'worker' });
      Cage.findAll = jest.fn().mockResolvedValue([{ id: 2, number: 14, type: 'engorde' }]);
      incidentRepository.create.mockResolvedValue({ id: 100 });
      incidentRepository.findById.mockResolvedValue({ id: 100, title: 'Falta agua', cages: [{ id: 2, number: 14, type: 'engorde' }] });
    });

    it('creates an incident with selected cages', async () => {
      const result = await incidentService.createIncident(
        { id: 'worker1' },
        1,
        { module: 'alimentacion', cageIds: [2], title: 'Falta agua', description: 'Bebedero obstruido' }
      );
      expect(incidentRepository.create).toHaveBeenCalledWith(expect.objectContaining({
        galponId: 1,
        profileId: 'worker1',
        module: 'alimentacion',
        title: 'Falta agua'
      }));
      expect(result.id).toBe(100);
    });

    it('creates an incident with single cageId and rabbitId', async () => {
      await incidentService.createIncident(
        { id: 'worker1' },
        1,
        { cageId: 2, rabbitId: 8, title: 'Herida', description: 'Pata lastimada' }
      );
      expect(incidentRepository.create).toHaveBeenCalledWith(expect.objectContaining({
        cageId: 2,
        rabbitId: 8,
        module: null
      }));
    });

    it('creates an incident without cages when neither cageIds nor cageId provided', async () => {
      await incidentService.createIncident(
        { id: 'worker1' },
        1,
        { title: 'General', description: 'Observación general' }
      );
      expect(Cage.findAll).not.toHaveBeenCalled();
      expect(incidentRepository.create).toHaveBeenCalledWith(expect.objectContaining({
        cageId: null,
        cages: []
      }));
    });

    it('throws 400 when title is empty', async () => {
      await expect(
        incidentService.createIncident({ id: 'worker1' }, 1, { title: '  ', description: 'Detalle' })
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it('throws 400 when description is empty', async () => {
      await expect(
        incidentService.createIncident({ id: 'worker1' }, 1, { title: 'Motivo', description: '' })
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('getIncidents', () => {
    it('returns filtered paginated incidents for owner', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      incidentRepository.findAndCountAll.mockResolvedValue({ count: 1, rows: [{ id: 10 }] });

      const result = await incidentService.getIncidents(
        { id: 'owner1' },
        1,
        { page: '2', limit: '5', status: 'reviewed', category: 'Salud', module: 'rabbits', search: 'agua' }
      );

      expect(incidentRepository.findAndCountAll).toHaveBeenCalledWith(expect.objectContaining({
        limit: 5,
        offset: 5
      }));
      expect(result.userRole).toBe('owner');
      expect(result.pagination.totalPages).toBe(1);
    });

    it('filters by user profileId and pending status for worker', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      FarmMember.findOne.mockResolvedValue({ id: 5, profileId: 'worker1', galponId: 1, role: 'worker' });
      incidentRepository.findAndCountAll.mockResolvedValue({ count: 0, rows: [] });

      const result = await incidentService.getIncidents(
        { id: 'worker1' },
        1,
        { status: 'pending' }
      );

      expect(incidentRepository.findAndCountAll).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ galponId: 1, profileId: 'worker1', status: 'pending' })
      }));
      expect(result.pagination.totalPages).toBe(1);
    });
  });

  describe('getCounts', () => {
    it('returns owner counts across galpon', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      incidentRepository.count.mockResolvedValueOnce(10).mockResolvedValueOnce(4).mockResolvedValueOnce(6).mockResolvedValueOnce(2);

      const res = await incidentService.getCounts({ id: 'owner1' }, 1);
      expect(res).toEqual({ role: 'owner', total: 10, pending: 4, reviewed: 6, unread: 2 });
    });

    it('returns worker counts scoped to profileId', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      FarmMember.findOne.mockResolvedValue({ id: 5, profileId: 'worker1', galponId: 1, role: 'worker' });
      incidentRepository.count.mockResolvedValueOnce(3).mockResolvedValueOnce(1).mockResolvedValueOnce(2).mockResolvedValueOnce(1);

      const res = await incidentService.getCounts({ id: 'worker1' }, 1);
      expect(res).toEqual({ role: 'worker', total: 3, pending: 1, reviewed: 2, unread: 1 });
    });
  });

  describe('getById', () => {
    it('throws 404 when incident does not exist', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      incidentRepository.findById.mockResolvedValue(null);
      await expect(incidentService.getById({ id: 'owner1' }, 1, 99)).rejects.toMatchObject({ statusCode: 404 });
    });

    it('throws 403 when worker accesses another worker incident', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      FarmMember.findOne.mockResolvedValue({ id: 5, profileId: 'worker1', galponId: 1, role: 'worker' });
      incidentRepository.findById.mockResolvedValue({ id: 9, profileId: 'worker2' });
      await expect(incidentService.getById({ id: 'worker1' }, 1, 9)).rejects.toMatchObject({ statusCode: 403 });
    });

    it('returns incident when owner or creator accesses it', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      incidentRepository.findById.mockResolvedValue({ id: 9, profileId: 'worker1' });
      const res = await incidentService.getById({ id: 'owner1' }, 1, 9);
      expect(res.id).toBe(9);
    });
  });

  describe('respondToIncident', () => {
    it('throws 403 when non-owner responds', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      FarmMember.findOne.mockResolvedValue({ id: 5, profileId: 'worker1', galponId: 1, role: 'worker' });
      await expect(
        incidentService.respondToIncident({ id: 'worker1' }, 1, 1, { ownerResponse: 'Ok' })
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    it('throws 404 when incident not found', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      incidentRepository.findById.mockResolvedValue(null);
      await expect(
        incidentService.respondToIncident({ id: 'owner1' }, 1, 99, { ownerResponse: 'Ok' })
      ).rejects.toMatchObject({ statusCode: 404 });
    });

    it('resets incident to pending when status is pending', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      incidentRepository.findById
        .mockResolvedValueOnce({ id: 9, status: 'reviewed' })
        .mockResolvedValueOnce({ id: 9, status: 'pending' });
      incidentRepository.update.mockResolvedValue({});

      const res = await incidentService.respondToIncident({ id: 'owner1' }, 1, 9, { status: 'pending' });
      expect(incidentRepository.update).toHaveBeenCalledWith(9, 1, expect.objectContaining({
        status: 'pending',
        ownerResponse: null
      }));
      expect(res.status).toBe('pending');
    });

    it('throws 400 when ownerResponse is empty', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      incidentRepository.findById.mockResolvedValue({ id: 9, status: 'pending' });
      await expect(
        incidentService.respondToIncident({ id: 'owner1' }, 1, 9, { ownerResponse: '   ' })
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it('marks incident reviewed with ownerResponse', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      incidentRepository.findById
        .mockResolvedValueOnce({ id: 9, status: 'pending' })
        .mockResolvedValueOnce({ id: 9, status: 'reviewed', ownerResponse: 'Solucionado' });
      incidentRepository.update.mockResolvedValue({});

      const res = await incidentService.respondToIncident({ id: 'owner1' }, 1, 9, { ownerResponse: ' Solucionado ' });
      expect(incidentRepository.update).toHaveBeenCalledWith(9, 1, expect.objectContaining({
        ownerResponse: 'Solucionado',
        status: 'reviewed',
        reviewedBy: 'owner1',
        workerRead: false
      }));
      expect(res.status).toBe('reviewed');
    });
  });

  describe('markAsRead', () => {
    it('marks all incidents as read for owner and worker', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      await incidentService.markAsRead({ id: 'owner1' }, 1, 'all');
      expect(incidentRepository.markAllAsReadForOwner).toHaveBeenCalledWith(1);

      FarmMember.findOne.mockResolvedValue({ id: 5, profileId: 'worker1', galponId: 1, role: 'worker' });
      await incidentService.markAsRead({ id: 'worker1' }, 1, 'all');
      expect(incidentRepository.markAllAsReadForWorker).toHaveBeenCalledWith('worker1', 1);
    });

    it('throws 404 when specific incident does not exist', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      incidentRepository.findById.mockResolvedValue(null);
      await expect(incidentService.markAsRead({ id: 'owner1' }, 1, 99)).rejects.toMatchObject({ statusCode: 404 });
    });

    it('marks single incident as read for owner and creator worker', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      incidentRepository.findById.mockResolvedValue({ id: 7, profileId: 'worker1' });
      await incidentService.markAsRead({ id: 'owner1' }, 1, 7);
      expect(incidentRepository.update).toHaveBeenCalledWith(7, 1, { ownerRead: true });

      FarmMember.findOne.mockResolvedValue({ id: 5, profileId: 'worker1', galponId: 1, role: 'worker' });
      await incidentService.markAsRead({ id: 'worker1' }, 1, 7);
      expect(incidentRepository.update).toHaveBeenCalledWith(7, 1, { workerRead: true });
    });
  });

  describe('deleteIncident', () => {
    it('throws 404 when incident does not exist', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      incidentRepository.findById.mockResolvedValue(null);
      await expect(incidentService.deleteIncident({ id: 'owner1' }, 1, 99)).rejects.toMatchObject({ statusCode: 404 });
    });

    it('throws 403 when owner tries to delete incident', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      incidentRepository.findById.mockResolvedValue({ id: 7, profileId: 'worker1', status: 'pending' });
      await expect(incidentService.deleteIncident({ id: 'owner1' }, 1, 7)).rejects.toMatchObject({ statusCode: 403 });
    });

    it('throws 403 when worker tries to delete another worker incident', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      FarmMember.findOne.mockResolvedValue({ id: 5, profileId: 'worker1', galponId: 1, role: 'worker' });
      incidentRepository.findById.mockResolvedValue({ id: 7, profileId: 'worker2', status: 'pending' });
      await expect(incidentService.deleteIncident({ id: 'worker1' }, 1, 7)).rejects.toMatchObject({ statusCode: 403 });
    });

    it('throws 400 when incident is no longer pending', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      FarmMember.findOne.mockResolvedValue({ id: 5, profileId: 'worker1', galponId: 1, role: 'worker' });
      incidentRepository.findById.mockResolvedValue({ id: 7, profileId: 'worker1', status: 'reviewed' });
      await expect(incidentService.deleteIncident({ id: 'worker1' }, 1, 7)).rejects.toMatchObject({ statusCode: 400 });
    });

    it('deletes pending incident owned by worker', async () => {
      Galpon.findByPk.mockResolvedValue({ id: 1, profileId: 'owner1' });
      FarmMember.findOne.mockResolvedValue({ id: 5, profileId: 'worker1', galponId: 1, role: 'worker' });
      incidentRepository.findById.mockResolvedValue({ id: 7, profileId: 'worker1', status: 'pending' });
      const res = await incidentService.deleteIncident({ id: 'worker1' }, 1, 7);
      expect(incidentRepository.delete).toHaveBeenCalledWith(7, 1);
      expect(res).toEqual({ success: true });
    });
  });
});

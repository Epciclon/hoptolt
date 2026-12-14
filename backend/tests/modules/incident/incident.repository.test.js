require('../../setup');

const incidentRepository = require('../../../src/modules/incident/incident.repository');
const { Incident } = require('../../../src/domain/models');

describe('IncidentRepository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('create calls Incident.create', async () => {
    Incident.create.mockResolvedValue({ id: 1, title: 'Fuga' });
    const result = await incidentRepository.create({ title: 'Fuga' });
    expect(Incident.create).toHaveBeenCalledWith({ title: 'Fuga' });
    expect(result.id).toBe(1);
  });

  it('findAndCountAll calls Incident.findAndCountAll with defaults and includes', async () => {
    Incident.findAndCountAll = jest.fn().mockResolvedValue({ count: 1, rows: [{ id: 1 }] });
    const result = await incidentRepository.findAndCountAll({ where: { galponId: 1 } });
    expect(Incident.findAndCountAll).toHaveBeenCalledWith(expect.objectContaining({
      where: { galponId: 1 },
      limit: 12,
      offset: 0,
      distinct: true,
      subQuery: false
    }));
    expect(result.count).toBe(1);
  });

  it('findById calls Incident.findOne with id, galponId, and includes', async () => {
    Incident.findOne.mockResolvedValue({ id: 5, galponId: 1 });
    const result = await incidentRepository.findById(5, 1);
    expect(Incident.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 5, galponId: 1 }
    }));
    expect(result.id).toBe(5);
  });

  it('update returns null when incident does not exist', async () => {
    Incident.findOne.mockResolvedValue(null);
    const result = await incidentRepository.update(99, 1, { status: 'reviewed' });
    expect(result).toBeNull();
  });

  it('update updates incident when found', async () => {
    const updateMock = jest.fn().mockResolvedValue({ id: 5, status: 'reviewed' });
    Incident.findOne.mockResolvedValue({ id: 5, update: updateMock });
    const result = await incidentRepository.update(5, 1, { status: 'reviewed' });
    expect(updateMock).toHaveBeenCalledWith({ status: 'reviewed' });
    expect(result.status).toBe('reviewed');
  });

  it('count calls Incident.count', async () => {
    Incident.count.mockResolvedValue(4);
    const result = await incidentRepository.count({ galponId: 1 });
    expect(Incident.count).toHaveBeenCalledWith({ where: { galponId: 1 } });
    expect(result).toBe(4);
  });

  it('markAllAsReadForOwner updates unread owner incidents', async () => {
    Incident.update.mockResolvedValue([2]);
    await incidentRepository.markAllAsReadForOwner(1);
    expect(Incident.update).toHaveBeenCalledWith(
      { ownerRead: true },
      { where: { galponId: 1, ownerRead: false } }
    );
  });

  it('markAllAsReadForWorker updates unread worker incidents', async () => {
    Incident.update.mockResolvedValue([1]);
    await incidentRepository.markAllAsReadForWorker('w1', 1);
    expect(Incident.update).toHaveBeenCalledWith(
      { workerRead: true },
      { where: { profileId: 'w1', galponId: 1, workerRead: false } }
    );
  });

  it('delete destroys incident by id and galponId', async () => {
    Incident.destroy.mockResolvedValue(1);
    const result = await incidentRepository.delete(5, 1);
    expect(Incident.destroy).toHaveBeenCalledWith({ where: { id: 5, galponId: 1 } });
    expect(result).toBe(1);
  });
});

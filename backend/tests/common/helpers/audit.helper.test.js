require('../../setup');

const { AuditLog, FarmMember, Profile, Notification } = require('../../../src/domain/models');
const { recordWorkerChange, recordSystemChange } = require('../../../src/common/helpers/audit.helper');

describe('audit.helper', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('recordWorkerChange', () => {
    it('returns early when galponId or profileId is missing', async () => {
      await recordWorkerChange({ galponId: null, profileId: 'w1', action: 'crear', entity: 'cages' });
      expect(FarmMember.findOne).not.toHaveBeenCalled();
    });

    it('records audit log when user is an active worker without owner notification', async () => {
      FarmMember.findOne = jest.fn()
        .mockResolvedValueOnce({ id: 1, role: 'worker', status: 'active' })
        .mockResolvedValueOnce(null);
      Profile.findByPk.mockResolvedValue({ id: 'w1', fullName: 'Juan', username: 'juan' });
      AuditLog.create = jest.fn().mockResolvedValue({ id: 10 });

      await recordWorkerChange({
        galponId: 1,
        profileId: 'w1',
        action: 'crear',
        entity: 'feeding',
        entityId: 5,
        itemName: 'Jaula 1',
        summary: 'Alimentó la jaula 1'
      });

      expect(AuditLog.create).toHaveBeenCalledWith(expect.objectContaining({
        action: 'crear',
        entity: 'feeding',
        profileId: 'w1'
      }));
      expect(Notification.create).not.toHaveBeenCalled();
    });

    it('creates owner notification for first worker change in the day', async () => {
      FarmMember.findOne = jest.fn()
        .mockResolvedValueOnce({ id: 1, role: 'worker', status: 'active' })
        .mockResolvedValueOnce({ id: 2, profileId: 'owner1', role: 'owner', status: 'active' });
      Profile.findByPk.mockResolvedValue({ id: 'w1', fullName: 'Juan Pérez', username: 'juan' });
      AuditLog.create = jest.fn().mockResolvedValue({ id: 10 });
      AuditLog.findAll = jest.fn().mockResolvedValue([{ id: 10, entity: 'rabbits' }]);
      Notification.findOne = jest.fn().mockResolvedValue(null);
      Notification.create = jest.fn().mockResolvedValue({ id: 99 });

      await recordWorkerChange({
        galponId: 1,
        profileId: 'w1',
        action: 'crear',
        entity: 'rabbits',
        entityId: 5,
        itemName: 'R001',
        summary: 'Creó conejo R001'
      });

      expect(Notification.create).toHaveBeenCalledWith(expect.objectContaining({
        profileId: 'owner1',
        title: 'Control de Cambios',
        message: '**Juan Pérez** agregó **R001** en **Conejos**'
      }));
    });

    it('updates existing owner notification when worker already made changes today', async () => {
      const existingNotif = {
        id: 50,
        data: { changeCount: 1 },
        changed: jest.fn(),
        update: jest.fn().mockResolvedValue({})
      };
      FarmMember.findOne = jest.fn()
        .mockResolvedValueOnce({ id: 1, role: 'worker', status: 'active' })
        .mockResolvedValueOnce({ id: 2, profileId: 'owner1', role: 'owner', status: 'active' });
      Profile.findByPk.mockResolvedValue({ id: 'w1', username: 'juan' });
      AuditLog.create = jest.fn().mockResolvedValue({ id: 11 });
      AuditLog.findAll = jest.fn().mockResolvedValue([
        { id: 10, entity: 'rabbits' },
        { id: 11, entity: 'reports' }
      ]);
      Notification.findOne = jest.fn().mockResolvedValue(existingNotif);

      await recordWorkerChange({
        galponId: 1,
        profileId: 'w1',
        action: 'descargar',
        entity: 'reports',
        itemName: 'Reporte de Conejos'
      });

      expect(existingNotif.changed).toHaveBeenCalledWith('data', true);
      expect(existingNotif.update).toHaveBeenCalledWith(expect.objectContaining({
        message: '**juan** realizó 2 cambios hoy',
        read: false
      }));
    });

    it('handles single report consultation and empty itemName modification messages', async () => {
      FarmMember.findOne = jest.fn()
        .mockResolvedValueOnce({ id: 1, role: 'worker', status: 'active' })
        .mockResolvedValueOnce({ id: 2, profileId: 'owner1', role: 'owner', status: 'active' });
      Profile.findByPk.mockResolvedValue(null);
      AuditLog.create = jest.fn().mockResolvedValue({ id: 12 });
      AuditLog.findAll = jest.fn().mockResolvedValue([{ id: 12, entity: 'reports' }]);
      Notification.findOne = jest.fn().mockResolvedValue(null);
      Notification.create = jest.fn().mockResolvedValue({});

      await recordWorkerChange({
        galponId: 1,
        profileId: 'w1',
        action: 'consultar',
        entity: 'reports'
      });

      expect(Notification.create).toHaveBeenCalledWith(expect.objectContaining({
        message: '**Trabajador** consultó la vista previa de **Reportes**'
      }));
    });

    it('handles database error without throwing in recordWorkerChange', async () => {
      const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
      FarmMember.findOne = jest.fn().mockRejectedValue(new Error('DB down'));

      await expect(recordWorkerChange({
        galponId: 1,
        profileId: 'w1',
        action: 'crear',
        entity: 'cages'
      })).resolves.toBeUndefined();

      expect(spy).toHaveBeenCalled();
      spy.mockRestore();
    });

    it('skips audit log when user is owner', async () => {
      FarmMember.findOne = jest.fn().mockResolvedValue({ id: 1, role: 'owner', status: 'active' });
      AuditLog.create = jest.fn();

      await recordWorkerChange({
        galponId: 1,
        profileId: 'owner1',
        action: 'crear',
        entity: 'feeding'
      });

      expect(AuditLog.create).not.toHaveBeenCalled();
    });
  });

  describe('recordSystemChange', () => {
    it('records system audit log with extra details such as cages, shift, and date', async () => {
      AuditLog.create = jest.fn().mockResolvedValue({ id: 20 });

      const result = await recordSystemChange({
        galponId: 1,
        action: 'Turno cerrado con pendientes',
        entity: 'feeding',
        entityId: 1,
        itemName: 'Turno de la tarde',
        summary: 'HopTolt registró el cierre del turno de la tarde con 2 jaulas sin alimentar y sin reporte de novedad',
        cages: [1, 14],
        unfedCount: 2,
        shift: 'tarde',
        date: '2026-11-08'
      });

      expect(AuditLog.create).toHaveBeenCalledWith(expect.objectContaining({
        action: 'Turno cerrado con pendientes',
        entity: 'feeding',
        profileId: null,
        details: expect.objectContaining({
          galponId: 1,
          isSystem: true,
          systemActor: 'HopTolt',
          cages: [1, 14],
          unfedCount: 2,
          shift: 'tarde',
          date: '2026-11-08'
        })
      }));
      expect(result).toEqual({ id: 20 });
    });

    it('returns null when galponId is missing', async () => {
      const result = await recordSystemChange({ action: 'test', entity: 'feeding' });
      expect(result).toBeNull();
    });

    it('returns null when AuditLog.create rejects', async () => {
      const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
      AuditLog.create = jest.fn().mockRejectedValue(new Error('Write error'));

      const result = await recordSystemChange({ galponId: 1, action: 'test', entity: 'feeding' });
      expect(result).toBeNull();
      spy.mockRestore();
    });
  });
});

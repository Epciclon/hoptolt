const { FarmMember, Profile, Galpon, WorkerPermission, WorkerCage, Cage } = require('../../domain/models');

class FarmMemberRepository {
    async findByGalponId(galponId, includeInactive = false) {
        const where = { galponId };
        if (!includeInactive) {
            where.status = 'active';
        }
        return FarmMember.findAll({
            where,
            include: [
                { model: Profile, as: 'profile' },
                { model: WorkerPermission, as: 'permissions' },
                {
                    model: WorkerCage, as: 'assignedCages',
                    include: [{ model: Cage, as: 'cage' }]
                }
            ]
        });
    }

    async findByProfileId(profileId) {
        return FarmMember.findAll({
            where: { profileId, status: 'active' },
            include: [
                { model: Galpon, as: 'galpon' },
                { model: WorkerPermission, as: 'permissions' },
                {
                    model: WorkerCage, as: 'assignedCages',
                    include: [{ model: Cage, as: 'cage' }]
                }
            ]
        });
    }

    async findById(id) {
        return FarmMember.findByPk(id, {
            include: [
                { model: Profile, as: 'profile' },
                { model: Galpon, as: 'galpon' },
                { model: WorkerPermission, as: 'permissions' },
                {
                    model: WorkerCage, as: 'assignedCages',
                    include: [{ model: Cage, as: 'cage' }]
                }
            ]
        });
    }

    async findMembership(profileId, galponId) {
        return FarmMember.findOne({ where: { profileId, galponId } });
    }

    async create(data) {
        return FarmMember.create(data);
    }

    async update(member, data) {
        return member.update(data);
    }

    async deactivate(member) {
        await WorkerPermission.destroy({ where: { farmMemberId: member.id } });
        await WorkerCage.destroy({ where: { farmMemberId: member.id } });
        return member.update({ status: 'inactive' });
    }

    async replacePermissions(farmMemberId, permissions) {
        await WorkerPermission.destroy({ where: { farmMemberId } });
        if (permissions && permissions.length > 0) {
            const rows = permissions.map(p => ({ ...p, farmMemberId }));
            return WorkerPermission.bulkCreate(rows);
        }
        return [];
    }

    async replaceWorkerCages(farmMemberId, cageIds) {
        await WorkerCage.destroy({ where: { farmMemberId } });
        if (cageIds && cageIds.length > 0) {
            const rows = cageIds.map(cageId => ({ farmMemberId, cageId }));
            return WorkerCage.bulkCreate(rows);
        }
        return [];
    }
}

module.exports = new FarmMemberRepository();

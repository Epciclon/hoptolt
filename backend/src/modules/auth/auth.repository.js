const { Profile, FarmMember, WorkerPermission, WorkerCage } = require('../../domain/models');

class AuthRepository {
    async findById(id) {
        const profile = await Profile.findByPk(id);

        if (!profile) return null;

        let role = null;
        let permissions = [];
        let assignedCages = [];

        if (profile.activeGalponId) {
            const membership = await FarmMember.findOne({
                where: { profileId: id, galponId: profile.activeGalponId, status: 'active' },
                include: [
                    { model: WorkerPermission, as: 'permissions' },
                    { model: WorkerCage, as: 'assignedCages', attributes: ['cageId'] }
                ]
            });

            if (membership) {
                role = membership.role;
                permissions = membership.permissions || [];
                assignedCages = (membership.assignedCages || []).map(wc => Number(wc.cageId));
            }
        }

        return {
            ...profile.toJSON(),
            role,
            permissions: permissions.map(p => p.toJSON()),
            assignedCages
        };
    }

    async findByEmail(email) {
        return Profile.findOne({ where: { email } });
    }

    async findByUsername(username) {
        return Profile.findOne({ where: { username } });
    }

    async upsert(data) {
        const { id, email, fullName, username } = data;
        const [profile] = await Profile.upsert(
            { id, email, fullName, username },
            { returning: true }
        );
        return profile;
    }

    async updateActiveGalpon(profileId, galponId) {
        const profile = await Profile.findByPk(profileId);
        if (!profile) return null;
        return profile.update({ activeGalponId: galponId });
    }
}

module.exports = new AuthRepository();

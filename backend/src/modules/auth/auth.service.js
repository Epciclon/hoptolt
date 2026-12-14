const { Op } = require('sequelize');
const sequelize = require('../../infrastructure/database/connection');
const { Cage, Rabbit, Race, Assignment, Galpon, Genealogy, Feeding, Vaccination, Deworming, Growth, Cleaning, Mortality, Reproduction, Profile, FarmMember, WorkerPermission, WorkerCage, Invitation, Notification, AuditLog } = require('../../domain/models');
const { supabase, clearCache } = require('../../common/middlewares/auth.middleware');
const authRepository = require('./auth.repository');
const AppError = require('../../errors/AppError');

class AuthService {
    async syncProfile(data) {
        const { id, email, fullName, username } = data;

        if (!id || !email) {
            throw new AppError('Se requiere id y email para sincronizar el perfil.', 400);
        }

        if (username) {
            const existing = await authRepository.findByUsername(username.toLowerCase());
            if (existing && existing.id !== id) {
                throw new AppError('El nombre de usuario ya está en uso.', 400);
            }
        }

        const profile = await authRepository.upsert({
            id,
            email: email.toLowerCase(),
            fullName: (fullName || '').trim(),
            username: username ? username.toLowerCase() : email.split('@')[0]
        });

        clearCache(id);
        return profile;
    }

    async getMe(profileId) {
        const profile = await authRepository.findById(profileId);
        if (!profile) throw new AppError('Usuario no encontrado.', 404);
        return profile;
    }

    async setActiveGalpon(profileId, galponId) {
        const profile = await authRepository.updateActiveGalpon(profileId, galponId);
        if (!profile) throw new AppError('Usuario no encontrado.', 404);
        clearCache(profileId);
        return profile;
    }

    async resolveEmail(identifier) {
        if (identifier.includes('@')) {
            const profile = await authRepository.findByEmail(identifier.toLowerCase());
            if (!profile) throw new AppError('Usuario no encontrado.', 404);
            return profile.email;
        }
        const profile = await authRepository.findByUsername(identifier.toLowerCase());
        if (!profile) throw new AppError('Usuario no encontrado.', 404);
        return profile.email;
    }

    async updateProfile(profileId, { fullName, username }) {
        if (!fullName || !username) {
            throw new AppError('El nombre completo y nombre de usuario son obligatorios.', 400);
        }

        const usernameClean = username.trim().toLowerCase();

        const [existing, profile] = await Promise.all([
            authRepository.findByUsername(usernameClean),
            Profile.findByPk(profileId)
        ]);

        if (existing && existing.id !== profileId) {
            throw new AppError('El nombre de usuario ya está en uso.', 400);
        }

        if (!profile) throw new AppError('Usuario no encontrado.', 404);

        await profile.update({
            fullName: fullName.trim(),
            username: usernameClean
        });

        clearCache(profileId);
        return profile;
    }

    async deleteAccount(profileId, currentPassword) {
        const profile = await Profile.findByPk(profileId);
        if (!profile) throw new AppError('Usuario no encontrado.', 404);

        if (!supabase) {
            throw new AppError('Configuración de Supabase no encontrada en el servidor.', 500);
        }
        const { error: signInError } = await supabase.auth.signInWithPassword({
            email: profile.email,
            password: currentPassword
        });
        if (signInError) {
            throw new AppError('La contraseña actual es incorrecta.', 401);
        }

        const t = await sequelize.transaction();
        try {
            await this._performCascadeDelete(profileId, t);

            await Profile.destroy({ where: { id: profileId }, transaction: t });

            await sequelize.query('DELETE FROM auth.users WHERE id = :profileId', {
                replacements: { profileId },
                transaction: t
            });

            await t.commit();
            clearCache(profileId);
        } catch (error) {
            await t.rollback();
            throw error;
        }
    }

    async _performCascadeDelete(profileId, t) {
        const ownedGalpones = await Galpon.findAll({
            where: { profileId },
            transaction: t
        });
        const ownedGalponIds = ownedGalpones.map(g => g.id);

        let ownedCageIds = [];
        let ownedRabbitIds = [];
        if (ownedGalponIds.length > 0) {
            const [cages, rabbits] = await Promise.all([
                Cage.findAll({
                    where: { galponId: { [Op.in]: ownedGalponIds } },
                    transaction: t
                }),
                Rabbit.findAll({
                    where: { galponId: { [Op.in]: ownedGalponIds } },
                    transaction: t
                })
            ]);
            ownedCageIds = cages.map(c => c.id);
            ownedRabbitIds = rabbits.map(r => r.id);
        }

        if (ownedCageIds.length > 0) {
            await Feeding.destroy({ where: { cageId: { [Op.in]: ownedCageIds } }, transaction: t });
        }
        if (ownedRabbitIds.length > 0) {
            await Vaccination.destroy({ where: { rabbitId: { [Op.in]: ownedRabbitIds } }, transaction: t });
            await Deworming.destroy({ where: { rabbitId: { [Op.in]: ownedRabbitIds } }, transaction: t });
            await Growth.destroy({ where: { rabbitId: { [Op.in]: ownedRabbitIds } }, transaction: t });
        }

        await Mortality.destroy({
            where: {
                [Op.or]: [
                    { profileId },
                    ownedRabbitIds.length > 0 ? { rabbitId: { [Op.in]: ownedRabbitIds } } : null
                ].filter(Boolean)
            },
            transaction: t
        });

        await Cleaning.destroy({
            where: {
                [Op.or]: [
                    { profileId },
                    ownedCageIds.length > 0 ? { cageId: { [Op.in]: ownedCageIds } } : null
                ].filter(Boolean)
            },
            transaction: t
        });

        if (ownedRabbitIds.length > 0) {
            await Genealogy.destroy({
                where: {
                    [Op.or]: [
                        { rabbitId: { [Op.in]: ownedRabbitIds } },
                        { fatherId: { [Op.in]: ownedRabbitIds } },
                        { motherId: { [Op.in]: ownedRabbitIds } }
                    ]
                },
                transaction: t
            });
            await Reproduction.destroy({
                where: {
                    [Op.or]: [
                        { femaleId: { [Op.in]: ownedRabbitIds } },
                        { maleId: { [Op.in]: ownedRabbitIds } }
                    ]
                },
                transaction: t
            });
            await Assignment.destroy({
                where: {
                    [Op.or]: [
                        { rabbitId: { [Op.in]: ownedRabbitIds } }
                    ]
                },
                transaction: t
            });
        }
        if (ownedCageIds.length > 0) {
            await Assignment.destroy({
                where: {
                    [Op.or]: [
                        { cageId: { [Op.in]: ownedCageIds } }
                    ]
                },
                transaction: t
            });
        }

        if (ownedRabbitIds.length > 0) {
            await Rabbit.destroy({ where: { id: { [Op.in]: ownedRabbitIds } }, transaction: t });
        }
        if (ownedCageIds.length > 0) {
            await Cage.destroy({ where: { id: { [Op.in]: ownedCageIds } }, transaction: t });
        }

        await Race.destroy({
            where: {
                [Op.or]: [
                    { profileId },
                    ownedGalponIds.length > 0 ? { galponId: { [Op.in]: ownedGalponIds } } : null
                ].filter(Boolean)
            },
            transaction: t
        });

        const memberships = await FarmMember.findAll({
            where: {
                [Op.or]: [
                    { profileId },
                    ownedGalponIds.length > 0 ? { galponId: { [Op.in]: ownedGalponIds } } : null
                ].filter(Boolean)
            },
            transaction: t
        });
        const membershipIds = memberships.map(m => m.id);

        if (membershipIds.length > 0) {
            await WorkerPermission.destroy({ where: { farmMemberId: { [Op.in]: membershipIds } }, transaction: t });
            await WorkerCage.destroy({ where: { farmMemberId: { [Op.in]: membershipIds } }, transaction: t });
            await FarmMember.destroy({ where: { id: { [Op.in]: membershipIds } }, transaction: t });
        }

        await Invitation.destroy({
            where: {
                [Op.or]: [
                    { invitedBy: profileId },
                    ownedGalponIds.length > 0 ? { galponId: { [Op.in]: ownedGalponIds } } : null
                ].filter(Boolean)
            },
            transaction: t
        });
        await Notification.destroy({ where: { profileId }, transaction: t });
        await AuditLog.destroy({ where: { profileId }, transaction: t });

        if (ownedGalponIds.length > 0) {
            await Galpon.destroy({ where: { id: { [Op.in]: ownedGalponIds } }, transaction: t });
        }
    }
}

module.exports = new AuthService();

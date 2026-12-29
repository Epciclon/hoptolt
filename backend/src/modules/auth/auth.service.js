const { Op } = require('sequelize');
const sequelize = require('../../infrastructure/database/connection');
const { Cage, Rabbit, Race, Assignment, Galpon, Genealogy, Feeding, Vaccination, Deworming, Growth, Cleaning, Mortality, Reproduction, Profile, FarmMember, WorkerPermission, WorkerCage, Invitation, Notification, AuditLog, Incident } = require('../../domain/models');
const { supabase, clearCache } = require('../../common/middlewares/auth.middleware');
const authRepository = require('./auth.repository');
const AppError = require('../../errors/AppError');

class AuthService {
    async _assertUsernameAvailable(usernameClean, currentProfileId) {
        const existing = await authRepository.findByUsername(usernameClean);
        if (existing && existing.id !== currentProfileId) {
            throw new AppError('El nombre de usuario ya está en uso.', 400);
        }
        if (usernameClean.includes('@')) {
            const existingEmail = await authRepository.findByEmail(usernameClean);
            if (existingEmail && existingEmail.id !== currentProfileId) {
                throw new AppError('El nombre de usuario ya está en uso.', 400);
            }
        }
    }

    async _findProfileByIdentifier(cleanIdentifier) {
        if (cleanIdentifier.includes('@')) {
            const byEmail = await authRepository.findByEmail(cleanIdentifier);
            if (byEmail) return byEmail;
        }
        return authRepository.findByUsername(cleanIdentifier);
    }

    async checkAvailability(email, username) {
        const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
        const cleanUsername = typeof username === 'string' ? username.trim().toLowerCase() : '';

        if (cleanEmail) {
            const existingEmail = await authRepository.findByEmail(cleanEmail);
            if (existingEmail) {
                throw new AppError('Ya existe una cuenta registrada con este correo electrónico.', 400);
            }
        }

        if (cleanUsername) {
            await this._assertUsernameAvailable(cleanUsername, null);
        }

        return { available: true };
    }

    async syncProfile(data) {
        const { id, email, fullName, username } = data;

        if (!id || !email) {
            throw new AppError('Se requiere id y email para sincronizar el perfil.', 400);
        }

        const normalizedUsername = username ? username.trim().toLowerCase() : email.split('@')[0];
        if (username) {
            await this._assertUsernameAvailable(normalizedUsername, id);
        }

        const profile = await authRepository.upsert({
            id,
            email: email.toLowerCase(),
            fullName: (fullName || '').trim(),
            username: normalizedUsername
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
        const cleanIdentifier = typeof identifier === 'string' ? identifier.trim().toLowerCase() : '';
        const profile = await this._findProfileByIdentifier(cleanIdentifier);
        if (!profile) throw new AppError('Usuario no encontrado.', 404);
        return profile.email;
    }

    _resolveVerificationRedirectUrl() {
        const rawUrl = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
        if (!rawUrl) return undefined;
        const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
        return `${normalizedUrl}/login`;
    }

    _mapResendVerificationError(error) {
        const message = (error?.message || '').toLowerCase();
        const secondsMatch = /after (\d+) seconds?/i.exec(message);
        if (secondsMatch) {
            return new AppError(`Por motivos de seguridad, debes esperar ${secondsMatch[1]} segundos antes de reenviar el correo.`, 429);
        }
        if (
            message.includes('rate limit') ||
            message.includes('too many requests') ||
            message.includes('over_email_send_rate_limit')
        ) {
            return new AppError('Has superado el límite de reenvíos. Espera unos minutos e intenta nuevamente.', 429);
        }
        if (
            message.includes('fetch failed') ||
            message.includes('network') ||
            message.includes('timeout') ||
            message.includes('econnrefused') ||
            message.includes('enotfound')
        ) {
            return new AppError('El servicio de autenticación no responde en este momento. Intenta nuevamente en unos segundos.', 503);
        }
        return new AppError('No se pudo reenviar el correo de verificación. Intenta nuevamente.', 400);
    }

    async resendVerification(identifier) {
        const cleanIdentifier = typeof identifier === 'string' ? identifier.trim().toLowerCase() : '';
        if (!cleanIdentifier) {
            throw new AppError('El correo electrónico o usuario es obligatorio.', 400);
        }
        if (!supabase) {
            throw new AppError('Configuración de Supabase no encontrada en el servidor.', 500);
        }

        const profile = await this._findProfileByIdentifier(cleanIdentifier);

        if (!profile) {
            throw new AppError('No se encontró una cuenta registrada con ese correo o usuario.', 404);
        }

        const emailRedirectTo = this._resolveVerificationRedirectUrl();
        const resendPayload = {
            type: 'signup',
            email: profile.email,
            ...(emailRedirectTo ? { options: { emailRedirectTo } } : {})
        };

        const { error } = await supabase.auth.resend(resendPayload);
        if (error) {
            throw this._mapResendVerificationError(error);
        }

        return { email: profile.email };
    }

    _withAttemptInfo(message, rateLimitInfo) {
        const used = rateLimitInfo?.used;
        const limit = rateLimitInfo?.limit;
        if (typeof used === 'number' && typeof limit === 'number' && used > 0 && limit > 0) {
            return `${message} Intento ${Math.min(used, limit)} de ${limit}.`;
        }
        return message;
    }

    _mapLoginAuthError(error, rateLimitInfo) {
        const message = (error?.message || '').toLowerCase();
        if (message.includes('email not confirmed')) {
            return new AppError('Tu cuenta aún no ha sido confirmada. Revisa tu correo electrónico para verificarla.', 403);
        }
        if (message.includes('rate limit') || message.includes('too many requests')) {
            return new AppError('Has superado el límite de intentos. Por favor espera unos momentos antes de volver a intentarlo.', 429);
        }
        if (
            message.includes('fetch failed') ||
            message.includes('network') ||
            message.includes('timeout') ||
            message.includes('econnrefused') ||
            message.includes('enotfound')
        ) {
            return new AppError('El servicio de autenticación no responde en este momento. Intenta nuevamente en unos segundos.', 503);
        }
        return new AppError(this._withAttemptInfo('Credenciales incorrectas. Verifica tu usuario y contraseña.', rateLimitInfo), 401);
    }

    async _ensureProfileExists(authUser, fallbackEmail) {
        if (!authUser?.id) return;
        try {
            const existing = await authRepository.findById(authUser.id);
            if (existing) return;
            const resolvedEmail = (authUser.email || fallbackEmail).toLowerCase();
            const metadata = authUser.user_metadata || {};
            const rawUsername = metadata.username || resolvedEmail.split('@')[0];
            await authRepository.upsert({
                id: authUser.id,
                email: resolvedEmail,
                fullName: (metadata.fullName || '').trim(),
                username: String(rawUsername).toLowerCase().trim()
            });
            clearCache(authUser.id);
        } catch (syncError) {
            console.error('Error ensuring profile exists on login:', syncError?.message || syncError);
        }
    }

    _shouldRetryWithUsernameAlias(error) {
        const message = (error?.message || '').toLowerCase();
        return !(
            message.includes('email not confirmed') ||
            message.includes('rate limit') ||
            message.includes('too many requests') ||
            message.includes('fetch failed') ||
            message.includes('network') ||
            message.includes('timeout') ||
            message.includes('econnrefused') ||
            message.includes('enotfound')
        );
    }

    async login(identifier, password, rateLimitInfo = null) {
        const cleanIdentifier = typeof identifier === 'string' ? identifier.trim() : '';
        if (!cleanIdentifier || !password) {
            throw new AppError('Debe ingresar usuario o correo electrónico y contraseña.', 400);
        }

        if (!supabase) {
            throw new AppError('Configuración de Supabase no encontrada en el servidor.', 500);
        }

        const normalizedIdentifier = cleanIdentifier.toLowerCase();
        let email = normalizedIdentifier;
        if (!email.includes('@')) {
            const profile = await authRepository.findByUsername(email);
            if (!profile) {
                throw new AppError(this._withAttemptInfo('Credenciales incorrectas. Verifica tu usuario y contraseña.', rateLimitInfo), 401);
            }
            email = profile.email;
        }

        let { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });

        if (error && normalizedIdentifier.includes('@') && this._shouldRetryWithUsernameAlias(error)) {
            const profileByUsername = await authRepository.findByUsername(normalizedIdentifier);
            if (profileByUsername && profileByUsername.email !== email) {
                email = profileByUsername.email;
                const retryResult = await supabase.auth.signInWithPassword({ email, password });
                data = retryResult.data;
                error = retryResult.error;
            }
        }

        if (error) {
            throw this._mapLoginAuthError(error, rateLimitInfo);
        }

        if (!data?.session?.access_token || !data?.session?.refresh_token) {
            throw new AppError('No se pudo iniciar sesión.', 401);
        }

        await this._ensureProfileExists(data.user, email);

        return {
            session: {
                access_token: data.session.access_token,
                refresh_token: data.session.refresh_token
            },
            user: data.user
        };
    }

    async updateProfile(profileId, { fullName, username }) {
        if (!fullName || !username) {
            throw new AppError('El nombre completo y nombre de usuario son obligatorios.', 400);
        }

        const usernameClean = username.trim().toLowerCase();

        await this._assertUsernameAvailable(usernameClean, profileId);
        const profile = await Profile.findByPk(profileId);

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
                    paranoid: false,
                    transaction: t
                })
            ]);
            ownedCageIds = cages.map(c => c.id);
            ownedRabbitIds = rabbits.map(r => r.id);
        }

        const profileClearWhere = ownedGalponIds.length > 0
            ? { [Op.or]: [{ id: profileId }, { activeGalponId: { [Op.in]: ownedGalponIds } }] }
            : { id: profileId };
        await Profile.update({ activeGalponId: null }, { where: profileClearWhere, transaction: t });

        await Incident.update({ reviewedBy: null }, { where: { reviewedBy: profileId }, transaction: t });
        await Incident.destroy({
            where: {
                [Op.or]: [
                    { profileId },
                    ownedGalponIds.length > 0 ? { galponId: { [Op.in]: ownedGalponIds } } : null,
                    ownedCageIds.length > 0 ? { cageId: { [Op.in]: ownedCageIds } } : null,
                    ownedRabbitIds.length > 0 ? { rabbitId: { [Op.in]: ownedRabbitIds } } : null
                ].filter(Boolean)
            },
            transaction: t
        });

        await this._destroyOwnedOperationalRecords(profileId, ownedGalponIds, ownedCageIds, ownedRabbitIds, t);
        await this._nullifyForeignProfileReferences(profileId, t);

        if (ownedRabbitIds.length > 0) {
            await Rabbit.destroy({ where: { id: { [Op.in]: ownedRabbitIds } }, force: true, transaction: t });
        }
        if (ownedCageIds.length > 0) {
            await WorkerCage.destroy({ where: { cageId: { [Op.in]: ownedCageIds } }, transaction: t });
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

    async _destroyOwnedOperationalRecords(profileId, ownedGalponIds, ownedCageIds, ownedRabbitIds, t) {
        if (ownedCageIds.length > 0 || ownedGalponIds.length > 0) {
            await Feeding.destroy({
                where: {
                    [Op.or]: [
                        ownedCageIds.length > 0 ? { cageId: { [Op.in]: ownedCageIds } } : null,
                        ownedGalponIds.length > 0 ? { galponId: { [Op.in]: ownedGalponIds } } : null
                    ].filter(Boolean)
                },
                transaction: t
            });
        }
        if (ownedRabbitIds.length > 0 || ownedGalponIds.length > 0) {
            const rabbitOrGalpon = [
                ownedRabbitIds.length > 0 ? { rabbitId: { [Op.in]: ownedRabbitIds } } : null,
                ownedGalponIds.length > 0 ? { galponId: { [Op.in]: ownedGalponIds } } : null
            ].filter(Boolean);
            await Vaccination.destroy({ where: { [Op.or]: rabbitOrGalpon }, transaction: t });
            await Deworming.destroy({ where: { [Op.or]: rabbitOrGalpon }, transaction: t });
            await Growth.destroy({ where: { [Op.or]: rabbitOrGalpon }, transaction: t });
        }

        await Mortality.destroy({
            where: {
                [Op.or]: [
                    { profileId },
                    ownedRabbitIds.length > 0 ? { rabbitId: { [Op.in]: ownedRabbitIds } } : null,
                    ownedGalponIds.length > 0 ? { galponId: { [Op.in]: ownedGalponIds } } : null
                ].filter(Boolean)
            },
            transaction: t
        });

        await Cleaning.destroy({
            where: {
                [Op.or]: [
                    { profileId },
                    ownedCageIds.length > 0 ? { cageId: { [Op.in]: ownedCageIds } } : null,
                    ownedGalponIds.length > 0 ? { galponId: { [Op.in]: ownedGalponIds } } : null
                ].filter(Boolean)
            },
            transaction: t
        });

        if (ownedRabbitIds.length > 0 || ownedGalponIds.length > 0) {
            await Genealogy.destroy({
                where: {
                    [Op.or]: [
                        ownedRabbitIds.length > 0 ? { rabbitId: { [Op.in]: ownedRabbitIds } } : null,
                        ownedRabbitIds.length > 0 ? { fatherId: { [Op.in]: ownedRabbitIds } } : null,
                        ownedRabbitIds.length > 0 ? { motherId: { [Op.in]: ownedRabbitIds } } : null,
                        ownedGalponIds.length > 0 ? { galponId: { [Op.in]: ownedGalponIds } } : null
                    ].filter(Boolean)
                },
                transaction: t
            });
            await Reproduction.destroy({
                where: {
                    [Op.or]: [
                        ownedRabbitIds.length > 0 ? { femaleId: { [Op.in]: ownedRabbitIds } } : null,
                        ownedRabbitIds.length > 0 ? { maleId: { [Op.in]: ownedRabbitIds } } : null,
                        ownedGalponIds.length > 0 ? { galponId: { [Op.in]: ownedGalponIds } } : null
                    ].filter(Boolean)
                },
                transaction: t
            });
        }

        if (ownedRabbitIds.length > 0 || ownedCageIds.length > 0 || ownedGalponIds.length > 0) {
            await Assignment.destroy({
                where: {
                    [Op.or]: [
                        ownedRabbitIds.length > 0 ? { rabbitId: { [Op.in]: ownedRabbitIds } } : null,
                        ownedCageIds.length > 0 ? { cageId: { [Op.in]: ownedCageIds } } : null,
                        ownedGalponIds.length > 0 ? { galponId: { [Op.in]: ownedGalponIds } } : null
                    ].filter(Boolean)
                },
                transaction: t
            });
        }
    }

    async _nullifyForeignProfileReferences(profileId, t) {
        const safeUpdate = (model, options = {}) => {
            if (typeof model?.update === 'function') {
                return model.update({ profileId: null }, { where: { profileId }, transaction: t, ...options });
            }
            return Promise.resolve();
        };
        await Promise.all([
            safeUpdate(Feeding),
            safeUpdate(Vaccination),
            safeUpdate(Deworming),
            safeUpdate(Growth),
            safeUpdate(Genealogy),
            safeUpdate(Reproduction),
            safeUpdate(Cage),
            safeUpdate(Rabbit, { paranoid: false })
        ]);
    }
}

module.exports = new AuthService();

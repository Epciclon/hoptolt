const raceRepository = require('./race.repository');
const { Rabbit, Galpon } = require('../../domain/models');
const sequelize = require('../../infrastructure/database/connection');
const { Op } = require('sequelize');
const crypto = require('node:crypto');
const AppError = require('../../errors/AppError');
const { getPaginationParams, createPaginatedResponse } = require('../../common/helpers/pagination.helper');
const { recordWorkerChange } = require('../../common/helpers/audit.helper');

class RaceService {
    _stripTrailingDigits(code) {
        const str = String(code || '');
        let i = str.length - 1;
        while (i >= 0 && str[i] >= '0' && str[i] <= '9') i--;
        return str.substring(0, i + 1);
    }

    _extractTrailingDigits(code) {
        const str = String(code || '');
        let i = str.length - 1;
        while (i >= 0 && str[i] >= '0' && str[i] <= '9') i--;
        return str.substring(i + 1);
    }

    _computeUniquePrefix(raceName, takenPrefixes) {
        const trimmed = raceName.trim();
        const words = trimmed.split(/\s+/);
        let prefix = '';

        if (words.length > 1) {
            const initialPrefix = words.map(w => w.charAt(0)).join('').toUpperCase();
            prefix = initialPrefix;
            let extraLen = 1;
            while (takenPrefixes.has(prefix) && extraLen < words[0].length) {
                prefix = (words[0].substring(0, extraLen + 1) + words.slice(1).map(w => w.charAt(0)).join('')).toUpperCase();
                extraLen++;
            }
        } else {
            let extraLen = 1;
            prefix = trimmed.substring(0, extraLen).toUpperCase();
            while (takenPrefixes.has(prefix) && extraLen < trimmed.length) {
                extraLen++;
                prefix = trimmed.substring(0, extraLen).toUpperCase();
            }
        }

        if (!takenPrefixes.has(prefix)) return prefix;

        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        for (const ch of letters) {
            const candidate = `${prefix}${ch}`;
            if (!takenPrefixes.has(candidate)) return candidate;
        }
        return `${prefix}X${crypto.randomInt(10, 99)}`;
    }

    _buildUniqueCode(prefix, preferredDigits, takenCodes) {
        const digits = preferredDigits && preferredDigits.length > 0
            ? preferredDigits
            : crypto.randomInt(1000).toString().padStart(3, '0');
        let candidate = `${prefix}${digits}`.toUpperCase();
        while (takenCodes.has(candidate)) {
            const randomNum = crypto.randomInt(1000).toString().padStart(3, '0');
            candidate = `${prefix}${randomNum}`.toUpperCase();
        }
        takenCodes.add(candidate);
        return candidate;
    }

    async _syncRabbitsForRenamedRace(oldName, newName, raceProfileId, raceGalponId, transaction) {
        const galponIdSet = new Set();
        if (raceGalponId) galponIdSet.add(raceGalponId);

        if (raceProfileId && typeof Galpon?.findAll === 'function') {
            const ownedGalpones = await Galpon.findAll({
                where: { profileId: raceProfileId },
                attributes: ['id'],
                transaction
            });
            for (const g of ownedGalpones || []) {
                if (g?.id) galponIdSet.add(g.id);
            }
        }

        const rabbitWhere = { race: oldName };
        if (galponIdSet.size > 0) {
            rabbitWhere.galponId = { [Op.in]: Array.from(galponIdSet) };
        }

        const rabbitsToUpdate = await Rabbit.findAll({
            where: rabbitWhere,
            paranoid: false,
            transaction
        });
        if (!rabbitsToUpdate || rabbitsToUpdate.length === 0) return;

        const byGalpon = new Map();
        for (const rabbit of rabbitsToUpdate) {
            const list = byGalpon.get(rabbit.galponId) || [];
            list.push(rabbit);
            byGalpon.set(rabbit.galponId, list);
        }

        for (const [gId, galponRabbits] of byGalpon.entries()) {
            const otherRabbits = await Rabbit.findAll({
                where: { galponId: gId, race: { [Op.ne]: oldName } },
                attributes: ['id', 'code'],
                paranoid: false,
                transaction
            });
            const takenPrefixes = new Set(
                (otherRabbits || []).map(r => this._stripTrailingDigits(r.code).toUpperCase()).filter(Boolean)
            );
            const takenCodes = new Set(
                (otherRabbits || []).map(r => String(r.code || '').toUpperCase()).filter(Boolean)
            );
            const newPrefix = this._computeUniquePrefix(newName, takenPrefixes);
            const currentBatchCodes = new Set(galponRabbits.map(r => String(r.code || '').toUpperCase()));

            const assignments = galponRabbits.map((rabbit) => {
                const digits = this._extractTrailingDigits(rabbit.code);
                const finalCode = this._buildUniqueCode(newPrefix, digits, takenCodes);
                return { rabbit, finalCode };
            });

            const needsTempRename = assignments.some(
                a => currentBatchCodes.has(a.finalCode) && a.finalCode !== String(a.rabbit.code || '').toUpperCase()
            );

            if (needsTempRename) {
                const stamp = Date.now();
                for (const { rabbit } of assignments) {
                    await rabbit.update({ code: `__R${rabbit.id}_${stamp}` }, { transaction, paranoid: false });
                }
            }

            for (const { rabbit, finalCode } of assignments) {
                await rabbit.update({ race: newName, code: finalCode }, { transaction, paranoid: false });
            }
        }
    }

    async registerRace(data, profileId, galponId = null, workerProfileId = null) {
        const existing = await raceRepository.findByNameAndProfile(data.name.trim(), profileId);
        if (existing) throw new AppError('El nombre de la raza ya está en uso.', 400);
        const created = await raceRepository.create({
            name: data.name.trim(),
            description: data.description.trim(),
            imageUrl: data.imageUrl || null,
            profileId,
            galponId
        });

        if (galponId) {
            recordWorkerChange({
                galponId,
                profileId: workerProfileId || profileId,
                action: 'crear',
                entity: 'races',
                entityId: created.id,
                itemName: `Raza ${created.name}`,
                summary: `Registró la nueva raza ${created.name}`,
                after: { name: created.name, description: created.description, imageUrl: created.imageUrl || null }
            }).catch(err => console.error('Error recording worker change on registerRace:', err));
        }

        return created;
    }

    async getRaceById(id) {
        const race = await raceRepository.findById(id);
        if (!race) throw new AppError('Raza no encontrada.', 404);
        return race;
    }

    async getAllRaces(profileId, filters = {}, page = 1, limit = 10) {
        if (!profileId) return createPaginatedResponse([], page, limit, 0);

        const { limit: limitValue, offset, page: pageValue } = getPaginationParams(page, limit);

        const where = {};

        if (filters.search) {
            where.name = { [Op.iLike]: `%${filters.search}%` };
        }

        const options = {
            limit: limitValue,
            offset,
            where,
            order: [['createdAt', 'DESC']]
        };

        const [races, total] = await Promise.all([
            raceRepository.findByProfile(profileId, options),
            raceRepository.countByProfile(profileId, { where })
        ]);

        return createPaginatedResponse(races, pageValue, limitValue, total);
    }

    async editRaceDescription(id, data, profileId = null, galponId = null) {
        const race = await raceRepository.findById(id);
        if (!race) throw new AppError('Raza no encontrada.', 404);

        const oldName = race.name;
        const trimmedName = data.name !== undefined ? data.name.trim() : oldName;
        const isRenaming = trimmedName !== oldName;

        if (isRenaming) {
            const ownerProfileId = race.profileId || profileId;
            const duplicate = await raceRepository.findByNameAndProfile(trimmedName, ownerProfileId);
            if (duplicate && duplicate.id !== race.id) {
                throw new AppError('El nombre de la raza ya está en uso.', 400);
            }
        }

        const updatePayload = {
            ...data,
            name: trimmedName,
            description: data.description !== undefined ? data.description.trim() : race.description
        };
        const before = { name: race.name, description: race.description, imageUrl: race.imageUrl || null };

        let updated;
        if (isRenaming && typeof sequelize?.transaction === 'function') {
            const t = await sequelize.transaction();
            try {
                updated = await race.update(updatePayload, { transaction: t });
                await this._syncRabbitsForRenamedRace(oldName, trimmedName, race.profileId || profileId, race.galponId || galponId, t);
                await t.commit();
            } catch (err) {
                await t.rollback();
                throw err;
            }
        } else {
            updated = await raceRepository.update(race, updatePayload);
        }

        if (galponId && profileId) {
            const summary = isRenaming
                ? `Renombró la raza ${oldName} a ${trimmedName} y actualizó sus conejos`
                : `Modificó la información de la raza ${updated.name}`;
            recordWorkerChange({
                galponId,
                profileId,
                action: 'modificar',
                entity: 'races',
                entityId: race.id,
                itemName: `Raza ${updated.name}`,
                summary,
                before,
                after: { name: updated.name, description: updated.description, imageUrl: updated.imageUrl || null }
            }).catch(err => console.error('Error recording worker change on editRace:', err));
        }

        return updated;
    }

    async deleteRace(id, profileId = null, galponId = null) {
        const race = await raceRepository.findById(id);
        if (!race) throw new AppError('Raza no encontrada.', 404);

        const rabbitCount = await Rabbit.count({ where: { race: race.name } });
        if (rabbitCount > 0) {
            throw new AppError('No se puede eliminar la raza porque tiene conejos asociados. Primero debe reasignar o eliminar los conejos de esa raza.', 400);
        }

        const before = { name: race.name, description: race.description, imageUrl: race.imageUrl || null };
        await raceRepository.delete(race);

        if (galponId && profileId) {
            recordWorkerChange({
                galponId,
                profileId,
                action: 'eliminar',
                entity: 'races',
                entityId: race.id,
                itemName: `Raza ${race.name}`,
                summary: `Eliminó la raza ${race.name} del catálogo`,
                before
            }).catch(err => console.error('Error recording worker change on deleteRace:', err));
        }
    }
}

module.exports = new RaceService();

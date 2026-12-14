const { AuditLog, FarmMember, Profile, Notification } = require('../../domain/models');

function buildAuditSingleChangeMessage(workerName, entity, action, itemName, entityLabel) {
    if (entity === 'reports') {
        return action === 'descargar'
            ? `**${workerName}** descargó el **${itemName || 'Reporte'}** en PDF`
            : `**${workerName}** consultó la vista previa de **${itemName || 'Reportes'}**`;
    }
    const actionVerbs = {
        crear: 'agregó',
        eliminar: 'eliminó'
    };
    const verb = actionVerbs[action] || 'modificó';
    return itemName
        ? `**${workerName}** ${verb} **${itemName}** en **${entityLabel}**`
        : `**${workerName}** ${verb} un registro en **${entityLabel}**`;
}

function buildAuditWorkerMessage(workerName, totalChangesToday, entity, action, itemName, entityLabel) {
    if (totalChangesToday === 1) {
        return buildAuditSingleChangeMessage(workerName, entity, action, itemName, entityLabel);
    }
    return `**${workerName}** realizó ${totalChangesToday} cambios hoy`;
}

async function updateOrCreateAuditNotification({
    existingNotification,
    ownerProfileId,
    message,
    totalChangesToday,
    distinctEntities,
    modulesBreakdown,
    action,
    entity,
    entityLabel,
    itemName,
    createdLogId,
    galponId,
    workerName,
    workerProfileId,
    todayDateStr
}) {
    if (existingNotification) {
        const updatedData = {
            ...existingNotification.data,
            changeCount: totalChangesToday,
            modulesCount: distinctEntities.length,
            modules: distinctEntities,
            modulesBreakdown,
            lastAction: action,
            lastModule: entity,
            lastModuleLabel: entityLabel,
            lastItemName: itemName || '',
            lastLogId: createdLogId
        };

        existingNotification.changed('data', true);
        await existingNotification.update({
            message,
            data: updatedData,
            read: false,
            updatedAt: new Date()
        });
        return;
    }

    await Notification.create({
        profileId: ownerProfileId,
        type: 'info',
        title: 'Control de Cambios',
        message,
        data: {
            type: 'worker_sensitive_action',
            module: entity,
            moduleLabel: entityLabel,
            galponId: Number(galponId),
            action,
            logId: createdLogId,
            lastLogId: createdLogId,
            workerName,
            workerProfileId,
            changeCount: totalChangesToday,
            modulesCount: distinctEntities.length,
            modules: distinctEntities,
            modulesBreakdown,
            lastItemName: itemName || '',
            date: todayDateStr
        }
    });
}

async function recordWorkerChange({
    galponId,
    profileId,
    action,
    entity,
    entityId,
    itemName,
    summary,
    before,
    after
}) {
    try {
        if (!galponId || !profileId) return;

        const membership = await FarmMember.findOne({
            where: { galponId, profileId, status: 'active' }
        });

        if (!membership || membership.role !== 'worker') {
            return;
        }

        const [profile, ownerMember] = await Promise.all([
            Profile.findByPk(profileId),
            FarmMember.findOne({
                where: { galponId, role: 'owner', status: 'active' }
            })
        ]);
        const workerName = profile?.fullName?.trim() || profile?.username?.trim() || 'Trabajador';

        const createdLog = await AuditLog.create({
            action,
            entity,
            entityId: Number(entityId) || 0,
            profileId,
            details: {
                galponId: Number(galponId),
                workerName,
                workerUsername: profile?.username || '',
                itemName: itemName || '',
                summary: summary || '',
                before: before || null,
                after: after || null
            }
        });

        if (ownerMember?.profileId) {
            const ENTITY_LABELS = {
                cages: 'Jaulas',
                races: 'Razas',
                rabbits: 'Conejos',
                assignments: 'Asignaciones',
                reproduction: 'Reproducción',
                genealogy: 'Genealogía',
                reports: 'Reportes'
            };
            const entityLabel = ENTITY_LABELS[entity] || entity;

            const { Op } = require('sequelize');
            const todayStart = new Date();
            todayStart.setHours(0, 0, 0, 0);
            const todayEnd = new Date();
            todayEnd.setHours(23, 59, 59, 999);

            const [todayLogs, existingNotification] = await Promise.all([
                AuditLog.findAll({
                    where: {
                        profileId,
                        createdAt: { [Op.gte]: todayStart, [Op.lte]: todayEnd },
                        'details.galponId': Number(galponId)
                    },
                    order: [['createdAt', 'ASC']]
                }),
                Notification.findOne({
                    where: {
                        profileId: ownerMember.profileId,
                        title: 'Control de Cambios',
                        createdAt: { [Op.gte]: todayStart, [Op.lte]: todayEnd },
                        'data.galponId': Number(galponId),
                        'data.workerProfileId': profileId
                    },
                    order: [['createdAt', 'DESC']]
                })
            ]);

            const modulesMap = {};
            for (const log of todayLogs) {
                const ent = log.entity || 'general';
                modulesMap[ent] = (modulesMap[ent] || 0) + 1;
            }

            const distinctEntities = Object.keys(modulesMap);
            const totalChangesToday = todayLogs.length || 1;

            const modulesBreakdown = distinctEntities.map(ent => ({
                module: ent,
                label: ENTITY_LABELS[ent] || ent,
                count: modulesMap[ent]
            }));
            modulesBreakdown.sort((a, b) => b.count - a.count);

            const message = buildAuditWorkerMessage(workerName, totalChangesToday, entity, action, itemName, entityLabel);

            await updateOrCreateAuditNotification({
                existingNotification,
                ownerProfileId: ownerMember.profileId,
                message,
                totalChangesToday,
                distinctEntities,
                modulesBreakdown,
                action,
                entity,
                entityLabel,
                itemName,
                createdLogId: createdLog.id,
                galponId,
                workerName,
                workerProfileId: profileId,
                todayDateStr: todayStart.toISOString().split('T')[0]
            });
        }
    } catch (err) {
        console.error('Error al registrar movimiento en auditoría:', err);
    }
}

async function recordSystemChange({
    galponId,
    action,
    entity,
    entityId = 0,
    itemName = '',
    summary = '',
    before = null,
    after = null,
    ...extraDetails
}) {
    try {
        if (!galponId) return null;

        const createdLog = await AuditLog.create({
            action,
            entity,
            entityId: Number(entityId) || 0,
            profileId: null,
            details: {
                ...extraDetails,
                galponId: Number(galponId),
                isSystem: true,
                systemActor: 'HopTolt',
                itemName: itemName || '',
                summary: summary || '',
                before: before || null,
                after: after || null
            }
        });

        return createdLog;
    } catch (err) {
        console.error('Error al registrar movimiento automático de HopTolt:', err);
        return null;
    }
}

module.exports = {
    recordWorkerChange,
    recordSystemChange
};

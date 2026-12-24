const { Galpon } = require('../../domain/models');
const AppError = require('../../errors/AppError');

const galponCache = new Map();
const GALPON_CACHE_TTL = 2 * 60 * 1000;

const clearGalponContextCache = (galponId = null) => {
    if (galponId) {
        galponCache.delete(Number(galponId));
        return;
    }
    galponCache.clear();
};

const getCachedGalpon = (galponId) => {
    if (process.env.NODE_ENV === 'test') return null;
    const entry = galponCache.get(Number(galponId));
    if (entry && Date.now() - entry.timestamp < GALPON_CACHE_TTL) {
        return entry.galpon;
    }
    if (entry) galponCache.delete(Number(galponId));
    return null;
};

exports.galponContext = async (req, res, next) => {
    try {
        if (!req.user.activeGalponId) {
            throw new AppError('No hay un galpón activo seleccionado.', 400);
        }

        let activeGalpon = getCachedGalpon(req.user.activeGalponId);
        if (!activeGalpon) {
            activeGalpon = await Galpon.findByPk(req.user.activeGalponId);
            if (activeGalpon && process.env.NODE_ENV !== 'test') {
                galponCache.set(Number(req.user.activeGalponId), {
                    galpon: activeGalpon,
                    timestamp: Date.now()
                });
            }
        }

        if (!activeGalpon) {
            throw new AppError('El galpón activo no existe.', 404);
        }

        req.activeGalpon = activeGalpon;
        req.galpon = activeGalpon;
        req.galponId = activeGalpon.id;
        next();
    } catch (error) {
        next(error);
    }
};

exports.clearGalponContextCache = clearGalponContextCache;

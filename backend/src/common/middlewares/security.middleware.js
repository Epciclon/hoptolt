const rateLimit = require('express-rate-limit');
const helmet = require('helmet');

const getClientIp = (req) => {
    const forwarded = req.headers?.['x-forwarded-for'];
    const forwardedIp = typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : null;
    return forwardedIp || req.ip || req.socket?.remoteAddress || '127.0.0.1';
};

const extractUserIdFromAuthHeader = (authHeader) => {
    if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
        return null;
    }
    const token = authHeader.split(' ')[1];
    if (!token) return null;
    try {
        const parts = token.split('.');
        if (parts.length >= 2) {
            const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'));
            if (payload && typeof payload.sub === 'string' && payload.sub.length > 0) {
                return payload.sub;
            }
        }
    } catch (_error) {
        return null;
    }
    return null;
};

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 2000,
    skip: (req) => req.method === 'OPTIONS',
    keyGenerator: (req) => {
        const userId = extractUserIdFromAuthHeader(req.headers?.authorization);
        if (userId) {
            return `usr_${userId}`;
        }
        return `ip_${getClientIp(req)}`;
    },
    message: {
        success: false,
        message: 'Demasiadas solicitudes. Intente nuevamente más tarde.'
    },
    standardHeaders: true,
    legacyHeaders: false
});

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    skipSuccessfulRequests: true,
    requestPropertyName: 'authRateLimit',
    skip: (req) => req.method === 'OPTIONS',
    keyGenerator: (req) => {
        const identifier = (req.query?.identifier || req.body?.identifier || req.body?.username || req.body?.email || '')
            .toString()
            .toLowerCase()
            .trim();
        const ip = getClientIp(req);
        return identifier ? `auth_${identifier}_${ip}` : `auth_ip_${ip}`;
    },
    message: {
        success: false,
        message: 'Demasiados intentos de acceso para esta cuenta o red. Intente nuevamente en 15 minutos.'
    },
    standardHeaders: true,
    legacyHeaders: false
});

const registerLimiter = rateLimit({
    windowMs: 30 * 60 * 1000,
    max: 3,
    skip: (req) => req.method === 'OPTIONS',
    keyGenerator: (req) => {
        const email = (req.body?.email || '').toString().toLowerCase().trim();
        const ip = getClientIp(req);
        return email ? `reg_${email}_${ip}` : `reg_ip_${ip}`;
    },
    message: {
        success: false,
        message: 'Demasiados intentos de registro para esta cuenta o red. Intente nuevamente en 30 minutos.'
    },
    standardHeaders: true,
    legacyHeaders: false
});

const resendVerificationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 3,
    skip: (req) => req.method === 'OPTIONS',
    keyGenerator: (req) => {
        const identifier = (req.body?.email || req.body?.identifier || '').toString().toLowerCase().trim();
        const ip = getClientIp(req);
        return identifier ? `resend_${identifier}_${ip}` : `resend_ip_${ip}`;
    },
    message: {
        success: false,
        message: 'Has superado el límite de reenvíos de verificación. Intenta nuevamente en 15 minutos.'
    },
    standardHeaders: true,
    legacyHeaders: false
});

const helmetConfig = helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            scriptSrc: ["'self'"],
            imgSrc: ["'self'", "data:", "https:"],
            connectSrc: ["'self'"],
            fontSrc: ["'self'"],
            objectSrc: ["'none'"],
            mediaSrc: ["'self'"],
            frameSrc: ["'none'"],
        },
    },
    crossOriginEmbedderPolicy: false
});

const inputSanitizer = (req, res, next) => {
    const sanitizeString = (str) => {
        if (typeof str !== 'string') return str;
        return str
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
            .replace(/javascript:/gi, '')
            .replace(/on\w+\s*=/gi, '')
            .trim();
    };

    const sanitizeObject = (obj) => {
        if (!obj) return;
        for (const key of Object.keys(obj)) {
            if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
            if (typeof obj[key] === 'string') {
                obj[key] = sanitizeString(obj[key]);
            }
        }
    };

    sanitizeObject(req.body);
    sanitizeObject(req.query);
    sanitizeObject(req.params);

    next();
};

module.exports = { apiLimiter, authLimiter, registerLimiter, resendVerificationLimiter, helmetConfig, inputSanitizer };

const catchAsync = require('../../common/middlewares/catchAsync');
const authService = require('./auth.service');
const { toProfileDTO } = require('../../common/dtos/profile.dto');
const AppError = require('../../errors/AppError');

exports.checkAvailability = catchAsync(async (req, res) => {
    const { email, username } = req.body || {};
    await authService.checkAvailability(email, username);
    res.status(200).json({
        success: true,
        available: true
    });
});

exports.syncProfile = catchAsync(async (req, res) => {
    const profile = await authService.syncProfile(req.body);
    res.status(201).json({
        success: true,
        message: 'Perfil sincronizado correctamente.',
        user: toProfileDTO(profile)
    });
});

exports.getMe = catchAsync(async (req, res) => {
    const profile = await authService.getMe(req.user.id);
    res.status(200).json({
        success: true,
        user: toProfileDTO(profile)
    });
});

exports.setActiveGalpon = catchAsync(async (req, res) => {
    const galponId = req.body.galponId || null;
    const profile = await authService.setActiveGalpon(req.user.id, galponId);
    res.status(200).json({
        success: true,
        message: 'Galpón activo actualizado.',
        user: toProfileDTO(profile)
    });
});

exports.resolveEmail = catchAsync(async (req, res) => {
    const { identifier } = req.query;
    if (!identifier) {
        throw new AppError('Se requiere el parámetro identifier.', 400);
    }
    const email = await authService.resolveEmail(identifier);
    res.status(200).json({ success: true, email });
});

exports.resendVerification = catchAsync(async (req, res) => {
    const target = req.body.email || req.body.identifier;
    if (!target) {
        throw new AppError('El correo electrónico o usuario es obligatorio.', 400);
    }
    const result = await authService.resendVerification(target);
    res.status(200).json({
        success: true,
        message: 'Correo de verificación reenviado correctamente. Revisa tu bandeja de entrada o spam.',
        email: result.email
    });
});

exports.login = catchAsync(async (req, res) => {
    const { identifier, password } = req.body;
    const result = await authService.login(identifier, password, req.authRateLimit || req.rateLimit);
    res.status(200).json({
        success: true,
        session: result.session,
        user: result.user
    });
});

exports.updateProfile = catchAsync(async (req, res) => {
    const { fullName, username } = req.body;
    const profile = await authService.updateProfile(req.user.id, { fullName, username });
    res.status(200).json({
        success: true,
        message: 'Perfil actualizado correctamente.',
        user: toProfileDTO(profile)
    });
});

exports.deleteAccount = catchAsync(async (req, res) => {
    const { currentPassword } = req.body;
    if (!currentPassword) {
        throw new AppError('Se requiere la contraseña para confirmar la eliminación.', 400);
    }
    await authService.deleteAccount(req.user.id, currentPassword);
    res.status(200).json({
        success: true,
        message: 'Cuenta eliminada permanentemente.'
    });
});

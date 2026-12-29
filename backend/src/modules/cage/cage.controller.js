const catchAsync = require('../../common/middlewares/catchAsync');
const cageService = require('./cage.service');
const { toCageDTO } = require('../../common/dtos/cage.dto');

exports.registerCage = catchAsync(async (req, res) => {
    const createdCages = await cageService.registerCage(req.body, req.user.id);
    const count = createdCages.length;
    res.status(201).json({ 
        success: true, 
        message: count > 1 ? `${count} jaulas registradas con éxito` : 'Jaula registrada con éxito', 
        cages: createdCages.map(toCageDTO) 
    });
});

exports.getCage = catchAsync(async (req, res) => {
    const cage = req.membership
        ? await cageService.getCageById(req.params.id, req.galponId, req.user.id, { skipAccessCheck: true })
        : await cageService.getCageById(req.params.id, req.galponId, req.user.id);
    res.status(200).json({ success: true, cage: toCageDTO(cage) });
});

exports.getAllCages = catchAsync(async (req, res) => {
    const page = Number.parseInt(req.query.page) || 1;
    const limit = Number.parseInt(req.query.limit) || 12;
    const filters = {
        search: req.query.search,
        type: req.query.type,
        status: req.query.status
    };
    const result = req.membership
        ? await cageService.getAllCages(req.galponId, req.user.id, filters, page, limit, { skipAccessCheck: true })
        : await cageService.getAllCages(req.galponId, req.user.id, filters, page, limit);
    res.status(200).json({
        success: true,
        cages: result.data.map(toCageDTO),
        pagination: result.pagination
    });
});

exports.editCage = catchAsync(async (req, res) => {
    const cage = await cageService.editCage(req.params.id, req.body, req.user.id);
    res.status(200).json({ success: true, message: 'Jaula editada con éxito', cage: toCageDTO(cage) });
});

exports.deleteCage = catchAsync(async (req, res) => {
    await cageService.deleteCage(req.params.id, req.user.id);
    res.status(200).json({ success: true, message: 'Jaula eliminada correctamente.' });
});

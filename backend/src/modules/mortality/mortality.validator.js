const validateCreateMortality = (req, res, next) => {
    const errors = [];
    const { rabbitId, cause, isKits, numberOfKits } = req.body;

    if (!rabbitId) {
        errors.push('El ID del conejo es obligatorio.');
    }

    if (!cause || cause.trim() === '') {
        errors.push('La causa de muerte es obligatoria.');
    }

    if (isKits) {
        const kits = Number(numberOfKits);
        if (!Number.isInteger(kits) || kits < 1 || kits > 25) {
            errors.push('La cantidad de gazapos debe ser un número entero entre 1 y 25.');
        }
    }

    if (errors.length > 0) return res.status(400).json({ success: false, errors });
    next();
};

module.exports = { validateCreateMortality };

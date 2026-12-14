const tenantFilter = (req, res, next) => {
    try {
        if (req.user?.id) {
            req.tenantId = req.user.id;
        }
        next();
    } catch (error) {
        next(error);
    }
};

module.exports = { tenantFilter };

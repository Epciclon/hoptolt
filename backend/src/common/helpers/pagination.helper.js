function getPaginationParams(page = 1, limit = 10) {
    const parsedPage = Number.parseInt(page) || 1;
    const parsedLimit = Number.parseInt(limit) || 10;
    const offset = (parsedPage - 1) * parsedLimit;

    return {
        limit: parsedLimit,
        offset,
        page: parsedPage
    };
}

function formatPaginationResponse(page, limit, total) {
    return {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
    };
}

function createPaginatedResponse(data, page, limit, total) {
    return {
        data,
        pagination: formatPaginationResponse(page, limit, total)
    };
}

module.exports = {
    getPaginationParams,
    formatPaginationResponse,
    createPaginatedResponse
};

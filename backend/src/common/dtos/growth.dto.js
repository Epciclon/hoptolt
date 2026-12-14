const toGrowthDTO = (growth) => {
    if (!growth) return null;

    const data = growth.get ? growth.get({ plain: true }) : growth;

    return {
        id: data.id,
        rabbitId: data.rabbitId,
        weight: data.weight,
        recordDate: data.recordDate,
        isAutomatic: data.isAutomatic
    };
};

module.exports = { toGrowthDTO };

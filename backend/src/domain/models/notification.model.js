const { DataTypes } = require('sequelize');
const sequelize = require('../../infrastructure/database/connection');

const Notification = sequelize.define('Notification', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    profileId: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'profiles', key: 'id' }
    },
    type: {
        type: DataTypes.ENUM('success', 'error', 'warning', 'info', 'invitation'),
        allowNull: false,
        defaultValue: 'info'
    },
    title: {
        type: DataTypes.STRING(200),
        allowNull: false
    },
    message: {
        type: DataTypes.TEXT,
        allowNull: false
    },
    data: {
        type: DataTypes.JSONB,
        allowNull: true
    },
    read: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false
    }
}, {
    tableName: 'notifications',
    timestamps: true,
    indexes: [
        { fields: ['profileId', 'read', 'createdAt'] }
    ]
});

module.exports = Notification;

const { DataTypes } = require('sequelize');
const sequelize = require('../../infrastructure/database/connection');

const Invitation = sequelize.define('Invitation', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    galponId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'galpones', key: 'id' }
    },
    email: {
        type: DataTypes.STRING(150),
        allowNull: false,
        validate: { isEmail: true }
    },
    invitedBy: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'profiles', key: 'id' }
    },
    token: {
        type: DataTypes.UUID,
        allowNull: false,
        defaultValue: DataTypes.UUIDV4
    },
    status: {
        type: DataTypes.ENUM('pending', 'accepted', 'revoked'),
        allowNull: false,
        defaultValue: 'pending'
    }
}, {
    tableName: 'invitations',
    timestamps: true,
    indexes: [
        { name: 'invitations_token_key', unique: true, fields: ['token'] }
    ]
});

module.exports = Invitation;

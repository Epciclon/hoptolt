const { DataTypes } = require('sequelize');
const sequelize = require('../../infrastructure/database/connection');

const Profile = sequelize.define('Profile', {
    id: {
        type: DataTypes.UUID,
        primaryKey: true,
        allowNull: false,
        comment: 'UUID proveniente de Supabase auth.users.id'
    },
    username: {
        type: DataTypes.STRING(50),
        allowNull: false,
        validate: {
            notEmpty: true,
            len: {
                args: [4, 50],
                msg: 'El nombre de usuario debe tener entre 4 y 50 caracteres'
            },
            is: /^\S+$/
        }
    },
    email: {
        type: DataTypes.STRING(150),
        allowNull: false,
        validate: {
            isEmail: true
        }
    },
    fullName: {
        type: DataTypes.STRING(100),
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    activeGalponId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: null
    }
}, {
    tableName: 'profiles',
    timestamps: true,
    indexes: [
        { name: 'profiles_username_key', unique: true, fields: ['username'] },
        { name: 'profiles_email_key', unique: true, fields: ['email'] }
    ]
});

module.exports = Profile;

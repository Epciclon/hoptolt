const { Sequelize } = require('sequelize');
require('dotenv').config();

const dialectOptions = process.env.DATABASE_URL?.includes('supabase')
    ? { ssl: { rejectUnauthorized: false }, keepAlive: true }
    : { keepAlive: true };

const sequelize = new Sequelize(process.env.DATABASE_URL, {
    dialect: 'postgres',
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    pool: { max: 10, min: 1, acquire: 30000, idle: 30000 },
    dialectOptions
});

module.exports = sequelize;

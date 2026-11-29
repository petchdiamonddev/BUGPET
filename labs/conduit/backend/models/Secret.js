"use strict";
module.exports = (sequelize, DataTypes) => {
  // เก็บ flag ของ lab (ค่าเดียวต่อ instance) ไว้ในตาราง ให้ SQLi ดึงได้
  const Secret = sequelize.define("Secret", {
    name: { type: DataTypes.STRING, allowNull: false, unique: true },
    value: { type: DataTypes.TEXT, allowNull: false },
  });
  return Secret;
};

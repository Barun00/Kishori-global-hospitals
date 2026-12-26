require("dotenv").config();
const mysql = require("mysql2/promise");

function getDatabaseConfig() {
  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);

    return {
      host: url.hostname,
      port: Number(url.port || 3306),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.replace(/^\/+/, ""))
    };
  }

  return {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: Buffer.from(
      process.env.DB_PASSWORD_B64 || "",
      "base64"
    ).toString("utf8"),
    database: process.env.DB_NAME
  };
}

const config = getDatabaseConfig();

if (!config.host || !config.user || !config.database) {
  throw new Error("Database configuration is incomplete.");
}

const pool = mysql.createPool({
  ...config,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

module.exports = pool;
module.exports.getDatabaseConfig = getDatabaseConfig;

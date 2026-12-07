
const { randomUUID } = require("node:crypto");
const bcrypt = require("bcryptjs");
const pool = require("../db");

async function createSuperAdmin() {
  const fullName = process.env.ADMIN_SETUP_NAME?.trim();
  const email = process.env.ADMIN_SETUP_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_SETUP_PASSWORD;

  if (!fullName || !email || !password || password.length < 12) {
    throw new Error("Name, valid email and password (minimum 12 characters) are required.");
  }

  const [existing] = await pool.execute(
    "SELECT id FROM admin_users WHERE email = ? LIMIT 1",
    [email]
  );

  if (existing.length) {
    throw new Error("An administrator with this email already exists.");
  }

  const [roles] = await pool.execute(
    "SELECT id FROM admin_roles WHERE role_name = 'super_admin' LIMIT 1"
  );

  if (!roles.length) {
    throw new Error("super_admin role not found.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const id = randomUUID();

  await pool.execute(
    `INSERT INTO admin_users
      (id, full_name, email, password_hash, role_id, is_active)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [id, fullName, email, passwordHash, roles[0].id]
  );

  console.log("SUCCESS: Super Admin account created.");
  console.log("Admin email:", email);
}

createSuperAdmin()
  .catch((error) => {
    console.error("SETUP ERROR:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });

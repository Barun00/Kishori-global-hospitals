
require("dotenv").config();
const adminRoutes = require("./routes/admin-routes");
const publicRoutes = require("./public-routes");
const express = require("express");
const helmet = require("helmet");
const session = require("express-session");
const MySQLStore = require("express-mysql-session")(session);
const { rateLimit } = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const { z } = require("zod");

const pool = require("./db");

const app = express();

const path = require("node:path");

const PORT = Number(process.env.PORT) || 5000;
const IS_PRODUCTION = process.env.NODE_ENV === "production";

if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET is missing from .env");
}

if (IS_PRODUCTION) {
  app.set("trust proxy", 1);
}

app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://cdn.jsdelivr.net"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com", "data:"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      connectSrc: ["'self'"],
      frameSrc: ["'self'", "https://www.google.com", "https://maps.google.com"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: IS_PRODUCTION ? [] : null
    }
  }
}));
app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: true, limit: "20kb" }));

// MySQL-backed session storage
const sessionStore = new MySQLStore({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: Buffer.from(process.env.DB_PASSWORD_B64, "base64").toString("utf8"),
  database: process.env.DB_NAME,
  clearExpired: true,
  checkExpirationInterval: 15 * 60 * 1000,
  expiration: 8 * 60 * 60 * 1000,
  createDatabaseTable: true,
  schema: {
    tableName: "admin_sessions"
  }
});

app.use(
  session({
    name: "kishori.sid",
    secret: process.env.SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      secure: IS_PRODUCTION,
      sameSite: "lax",
      maxAge: 8 * 60 * 60 * 1000,
      path: "/"
    }
  })
);
app.use("/api/admin", adminRoutes);
app.use("/api/public", publicRoutes);
// Login rate limit
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts. Please try again later."
  }
});

// Authentication middleware
function requireAdmin(req, res, next) {
  if (!req.session || !req.session.admin) {
    return res.status(401).json({
      success: false,
      message: "Administrator login required"
    });
  }

  next();
}


// Serve approved frontend files and public assets.
const frontendFiles = new Set([
  "admin.html",
  "admin.js",
  "index.html",
  "about.html",
  "services.html",
  "leadership.html",
  "doctors.html",
  "appointment.html",
  "patients.html",
  "facilities.html",
  "health-awareness.html",
  "careers.html",
  "faq.html",
  "contact.html",
  "policies.html",
  "script.js",
  "style.css",
  "premium-intro.js",
  "logo.png",
  "logo-mark.png",
  "kishori-hospital-poster.jpeg"
]);

const publicAssetFiles = new Set([
  "favicon.png",
  "kgh-mark.png",
  "kgh-wordmark.png",
  "kgh-mark.svg",
  "clinical-team.svg",
  "hospital-care.svg",
  "doctor-placeholder.svg"
]);

const teamImageFiles = new Set([
  "dr-ashish.webp",
  "dr-samita-pallo.webp",
  "nishant-debata.webp",
  "pyarilal-tripathy.webp",
  "sai-sumiran-tripathy.webp",
  "dr-anshuman.webp",
  "dr-jyoti-prakash-pashiari.webp"
]);

app.get("/assets/team/:file", (req, res, next) => {
  const file = req.params.file;

  if (!teamImageFiles.has(file)) {
    return res.sendStatus(404);
  }

  res.sendFile(
    path.join(__dirname, "assets", "team", file),
    error => {
      if (error && !res.headersSent) next(error);
    }
  );
});

app.get("/assets/:file", (req, res, next) => {
  const file = req.params.file;

  if (!publicAssetFiles.has(file)) {
    return next();
  }

  res.sendFile(
    path.join(__dirname, "assets", file),
    error => {
      if (error && !res.headersSent) next(error);
    }
  );
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/:file", (req, res, next) => {
  const file = req.params.file;

  if (!frontendFiles.has(file)) {
    return next();
  }

  res.sendFile(
    path.join(__dirname, file),
    error => {
      if (error && !res.headersSent) next(error);
    }
  );
});
// Health check
app.get("/api/health", async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT DATABASE() AS database_name, VERSION() AS mysql_version"
    );

    res.json({
      success: true,
      message: "Kishori Hospital API is running",
      database: rows[0].database_name,
      mysql: rows[0].mysql_version
    });
  } catch (error) {
    console.error("Database connection error:", error.message);

    res.status(500).json({
      success: false,
      message: "Database connection failed"
    });
  }
});

// Administrator login
app.post("/api/auth/login", loginLimiter, async (req, res) => {
  const schema = z.object({
    email: z.string().trim().email().max(190),
    password: z.string().min(1).max(200)
  });

  const validation = schema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Please provide a valid email and password."
    });
  }

  const email = validation.data.email.toLowerCase();
  const password = validation.data.password;

  try {
    const [rows] = await pool.execute(
      `SELECT
         u.id,
         u.full_name,
         u.email,
         u.password_hash,
         u.is_active,
         r.role_name
       FROM admin_users u
       LEFT JOIN admin_roles r ON r.id = u.role_id
       WHERE u.email = ?
       LIMIT 1`,
      [email]
    );

    const admin = rows[0];

    if (
      !admin ||
      !admin.is_active ||
      !(await bcrypt.compare(password, admin.password_hash))
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password."
      });
    }

    // Regenerate session ID after successful authentication
    req.session.regenerate(async (sessionError) => {
      if (sessionError) {
        console.error("Session regeneration failed:", sessionError.message);

        return res.status(500).json({
          success: false,
          message: "Could not create administrator session."
        });
      }

      req.session.admin = {
        id: admin.id,
        full_name: admin.full_name,
        email: admin.email,
        role: admin.role_name
      };

      try {
        await pool.execute(
          "UPDATE admin_users SET last_login_at = NOW() WHERE id = ?",
          [admin.id]
        );

        req.session.save((saveError) => {
          if (saveError) {
            console.error("Session save failed:", saveError.message);

            return res.status(500).json({
              success: false,
              message: "Could not save administrator session."
            });
          }

          return res.json({
            success: true,
            message: "Login successful.",
            admin: req.session.admin
          });
        });
      } catch (error) {
        console.error("Admin login update failed:", error.message);

        return res.status(500).json({
          success: false,
          message: "Could not complete administrator login."
        });
      }
    });
  } catch (error) {
    console.error("Admin login error:", error.message);

    res.status(500).json({
      success: false,
      message: "Authentication service is unavailable."
    });
  }
});

// Current administrator session
app.get("/api/auth/me", requireAdmin, (req, res) => {
  res.json({
    success: true,
    admin: req.session.admin
  });
});

// Administrator logout
app.post("/api/auth/logout", requireAdmin, (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      console.error("Logout error:", error.message);

      return res.status(500).json({
        success: false,
        message: "Could not complete logout."
      });
    }

    res.clearCookie("kishori.sid", {
      httpOnly: true,
      secure: IS_PRODUCTION,
      sameSite: "lax",
      path: "/"
    });

    res.json({
      success: true,
      message: "Logged out successfully."
    });
  });
});

// Handle unexpected API errors
app.use((error, req, res, next) => {
  console.error("Unhandled server error:", error.message);

  if (res.headersSent) {
    return next(error);
  }

  res.status(500).json({
    success: false,
    message: "Internal server error."
  });
});

app.listen(PORT, () => {
  console.log(`Kishori Hospital API running on port ${PORT}`);
});

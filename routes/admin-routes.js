
const express = require("express");
const { randomUUID } = require("node:crypto");
const pool = require("../db");

const router = express.Router();

/* --------------------------------
   HELPERS
--------------------------------- */

function validId(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    String(value || "")
  );
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function sendError(res, message, error) {
  console.error(message, error);
  return res.status(500).json({
    success: false,
    message
  });
}

/* --------------------------------
   AUTHENTICATION & PERMISSIONS
--------------------------------- */

async function requirePermission(permissionKey, req, res, next) {
  try {
    const sessionAdmin = req.session?.admin;

    if (!sessionAdmin?.id || !validId(sessionAdmin.id)) {
      return res.status(401).json({
        success: false,
        message: "Administrator login required"
      });
    }

    // Verify current account status and role on every request.
    const [admins] = await pool.execute(
      `SELECT au.id, au.is_active, au.role_id, ar.role_name
       FROM admin_users au
       LEFT JOIN admin_roles ar ON ar.id = au.role_id
       WHERE au.id = ?
       LIMIT 1`,
      [sessionAdmin.id]
    );

    const admin = admins[0];

    if (!admin || !admin.is_active) {
      return req.session.destroy(() => {
        res.clearCookie("kishori.sid", { path: "/" });
        res.status(401).json({
          success: false,
          message: "Administrator account is inactive or unavailable"
        });
      });
    }

    if (!admin.role_name) {
      return res.status(403).json({
        success: false,
        message: "Administrator role is not configured"
      });
    }

    // Super-admin bypass only after checking active status.
    if (admin.role_name === "super_admin") {
      return next();
    }

    const [permissions] = await pool.execute(
      `SELECT 1
       FROM admin_role_permissions arp
       JOIN admin_permissions ap ON ap.id = arp.permission_id
       WHERE arp.role_id = ?
       AND ap.permission_key = ?
       LIMIT 1`,
      [admin.role_id, permissionKey]
    );

    if (!permissions.length) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission for this action"
      });
    }

    return next();
  } catch (error) {
    console.error("Permission verification error:", error);

    return res.status(500).json({
      success: false,
      message: "Permission verification failed"
    });
  }
}

function permission(permissionKey) {
  return (req, res, next) =>
    requirePermission(permissionKey, req, res, next);
}

/* --------------------------------
   AUDIT LOGS HELPER
--------------------------------- */

async function audit(req, action, entityType, entityId = null, details = {}) {
  try {
    await pool.execute(
      `INSERT INTO audit_logs
       (admin_user_id, action, entity_type, entity_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        req.session.admin.id,
        action,
        entityType,
        entityId,
        JSON.stringify(details),
        req.ip
      ]
    );
  } catch (error) {
    console.error("Audit log error:", error.message);
  }
}

/* --------------------------------
   DASHBOARD
--------------------------------- */

router.get("/dashboard", permission("dashboard.view"), async (req, res) => {
  try {
    const queries = [
      ["totalAppointments", "SELECT COUNT(*) AS total FROM appointments"],
      ["pendingAppointments", "SELECT COUNT(*) AS total FROM appointments WHERE status = 'pending'"],
      ["confirmedAppointments", "SELECT COUNT(*) AS total FROM appointments WHERE status = 'confirmed'"],
      ["completedAppointments", "SELECT COUNT(*) AS total FROM appointments WHERE status = 'completed'"],
      ["totalEnquiries", "SELECT COUNT(*) AS total FROM contact_messages"],
      ["newEnquiries", "SELECT COUNT(*) AS total FROM contact_messages WHERE status = 'new'"],
      ["totalDoctors", "SELECT COUNT(*) AS total FROM doctors"],
      ["totalDepartments", "SELECT COUNT(*) AS total FROM departments"],
      ["totalFacilities", "SELECT COUNT(*) AS total FROM facilities"],
      ["totalArticles", "SELECT COUNT(*) AS total FROM health_articles"],
      ["totalJobs", "SELECT COUNT(*) AS total FROM job_openings"]
    ];

    const data = {};

    for (const [key, sql] of queries) {
      const [rows] = await pool.execute(sql);
      data[key] = Number(rows[0].total);
    }

    return res.json({ success: true, data });
  } catch (error) {
    return sendError(res, "Dashboard data could not be loaded", error);
  }
});

/* --------------------------------
   APPOINTMENTS
--------------------------------- */

router.get("/appointments", permission("appointments.view"), async (req, res) => {
  try {
    const [rows] = await pool.execute(
      "SELECT * FROM appointments ORDER BY created_at DESC LIMIT 500"
    );

    return res.json({ success: true, data: rows });
  } catch (error) {
    return sendError(res, "Could not load appointments", error);
  }
});

router.patch("/appointments/:id", permission("appointments.manage"), async (req, res) => {
  try {
    const { status, admin_notes } = req.body;

    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment ID"
      });
    }

    const allowedStatuses = [
      "pending",
      "confirmed",
      "rescheduled",
      "completed",
      "cancelled"
    ];

    if (status !== undefined && !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment status"
      });
    }

    if (admin_notes !== undefined && typeof admin_notes !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid admin notes"
      });
    }

    const updates = [];
    const values = [];

    if (status !== undefined) {
      updates.push("status = ?");
      values.push(status);
    }

    if (admin_notes !== undefined) {
      updates.push("admin_notes = ?");
      values.push(admin_notes);
    }

    if (!updates.length) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided"
      });
    }

    updates.push("updated_at = CURRENT_TIMESTAMP");
    values.push(req.params.id);

    const [result] = await pool.execute(
      `UPDATE appointments
       SET ${updates.join(", ")}
       WHERE id = ?`,
      values
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found"
      });
    }

    await audit(req, "update", "appointment", req.params.id, req.body);

    return res.json({
      success: true,
      message: "Appointment updated"
    });
  } catch (error) {
    return sendError(res, "Could not update appointment", error);
  }
});

/* --------------------------------
   CONTACT ENQUIRIES
--------------------------------- */

router.get("/enquiries", permission("enquiries.view"), async (req, res) => {
  try {
    const [rows] = await pool.execute(
      "SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 500"
    );

    return res.json({ success: true, data: rows });
  } catch (error) {
    return sendError(res, "Could not load enquiries", error);
  }
});

router.patch("/enquiries/:id", permission("enquiries.manage"), async (req, res) => {
  try {
    const { status, admin_notes } = req.body;

    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid enquiry ID"
      });
    }

    const allowedStatuses = ["new", "in_progress", "resolved", "archived"];

    if (status !== undefined && !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid enquiry status"
      });
    }

    if (admin_notes !== undefined && typeof admin_notes !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid admin notes"
      });
    }

    const updates = [];
    const values = [];

    if (status !== undefined) {
      updates.push("status = ?");
      values.push(status);
    }

    if (admin_notes !== undefined) {
      updates.push("admin_notes = ?");
      values.push(admin_notes);
    }

    if (!updates.length) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided"
      });
    }

    updates.push("updated_at = CURRENT_TIMESTAMP");
    values.push(req.params.id);

    const [result] = await pool.execute(
      `UPDATE contact_messages
       SET ${updates.join(", ")}
       WHERE id = ?`,
      values
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        success: false,
        message: "Enquiry not found"
      });
    }

    await audit(req, "update", "enquiry", req.params.id, req.body);

    return res.json({
      success: true,
      message: "Enquiry updated"
    });
  } catch (error) {
    return sendError(res, "Could not update enquiry", error);
  }
});

/* --------------------------------
   CONTENT RESOURCE CONFIGURATION
--------------------------------- */

const resources = {
  departments: {
    table: "departments",
    permission: "departments.manage",
    fields: [
      "name",
      "slug",
      "description",
      "icon",
      "is_published",
      "sort_order"
    ]
  },

  leadership: {
    table: "leadership_profiles",
    permission: "leadership.manage",
    fields: [
      "full_name",
      "designation",
      "message",
      "photo_url",
      "is_published",
      "sort_order"
    ]
  },

  doctors: {
    table: "doctors",
    permission: "doctors.manage",
    fields: [
      "full_name",
      "specialty",
      "department_id",
      "qualifications",
      "registration_number",
      "bio",
      "consultation_schedule",
      "phone",
      "photo_url",
      "is_published",
      "sort_order"
    ]
  },

  facilities: {
    table: "facilities",
    permission: "facilities.manage",
    fields: [
      "title",
      "description",
      "image_url",
      "is_published",
      "sort_order"
    ]
  },

  articles: {
    table: "health_articles",
    permission: "articles.manage",
    fields: [
      "title",
      "slug",
      "summary",
      "body",
      "author_name",
      "reviewer_name",
      "reviewed_at",
      "published_at",
      "is_published",
      "sort_order"
    ]
  },

  careers: {
    table: "job_openings",
    permission: "careers.manage",
    fields: [
      "title",
      "department",
      "employment_type",
      "location",
      "description",
      "qualifications",
      "experience",
      "responsibilities",
      "application_deadline",
      "application_email",
      "is_active",
      "sort_order"
    ]
  }
};

/* --------------------------------
   GENERIC CONTENT CRUD
--------------------------------- */

for (const [resourceName, config] of Object.entries(resources)) {
  const {
    table,
    permission: requiredPermission,
    fields
  } = config;

  router.get(
    `/${resourceName}`,
    permission(requiredPermission),
    async (req, res) => {
      try {
        const [rows] = await pool.execute(
          `SELECT * FROM ${table}
           ORDER BY created_at DESC
           LIMIT 500`
        );

        return res.json({ success: true, data: rows });
      } catch (error) {
        return sendError(res, `Could not load ${resourceName}`, error);
      }
    }
  );

  router.post(
    `/${resourceName}`,
    permission(requiredPermission),
    async (req, res) => {
      try {
        const data = {};

        for (const field of fields) {
          if (req.body[field] !== undefined) {
            data[field] = req.body[field];
          }
        }

        if (!Object.keys(data).length) {
          return res.status(400).json({
            success: false,
            message: "No valid fields provided"
          });
        }

        const id = randomUUID();
        data.id = id;

        const keys = Object.keys(data);
        const columns = keys.map(key => `\`${key}\``).join(", ");
        const placeholders = keys.map(() => "?").join(", ");

        await pool.execute(
          `INSERT INTO ${table} (${columns})
           VALUES (${placeholders})`,
          keys.map(key => data[key])
        );

        await audit(req, "create", resourceName, id, data);

        return res.status(201).json({
          success: true,
          message: `${resourceName} created`,
          id
        });
      } catch (error) {
        return sendError(res, `Could not create ${resourceName}`, error);
      }
    }
  );

  router.patch(
    `/${resourceName}/:id`,
    permission(requiredPermission),
    async (req, res) => {
      try {
        if (!validId(req.params.id)) {
          return res.status(400).json({
            success: false,
            message: "Invalid ID"
          });
        }

        const data = {};

        for (const field of fields) {
          if (req.body[field] !== undefined) {
            data[field] = req.body[field];
          }
        }

        const keys = Object.keys(data);

        if (!keys.length) {
          return res.status(400).json({
            success: false,
            message: "No valid fields provided"
          });
        }

        const assignments = keys
          .map(key => `\`${key}\` = ?`)
          .join(", ");

        const [result] = await pool.execute(
          `UPDATE ${table}
           SET ${assignments}, updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [...keys.map(key => data[key]), req.params.id]
        );

        if (!result.affectedRows) {
          return res.status(404).json({
            success: false,
            message: "Record not found"
          });
        }

        await audit(req, "update", resourceName, req.params.id, data);

        return res.json({
          success: true,
          message: `${resourceName} updated`
        });
      } catch (error) {
        return sendError(res, `Could not update ${resourceName}`, error);
      }
    }
  );

  router.delete(
    `/${resourceName}/:id`,
    permission(requiredPermission),
    async (req, res) => {
      try {
        if (!validId(req.params.id)) {
          return res.status(400).json({
            success: false,
            message: "Invalid ID"
          });
        }

        const [result] = await pool.execute(
          `DELETE FROM ${table} WHERE id = ?`,
          [req.params.id]
        );

        if (!result.affectedRows) {
          return res.status(404).json({
            success: false,
            message: "Record not found"
          });
        }

        await audit(req, "delete", resourceName, req.params.id);

        return res.json({
          success: true,
          message: `${resourceName} deleted`
        });
      } catch (error) {
        return sendError(
          res,
          "Could not delete record. It may be linked to other records.",
          error
        );
      }
    }
  );
}

/* --------------------------------
   DOCTOR SCHEDULES
--------------------------------- */

router.get(
  "/doctors/:id/schedules",
  permission("schedules.manage"),
  async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid doctor ID"
        });
      }

      const [rows] = await pool.execute(
        `SELECT * FROM doctor_schedules
         WHERE doctor_id = ?
         ORDER BY day_of_week, start_time`,
        [req.params.id]
      );

      return res.json({ success: true, data: rows });
    } catch (error) {
      return sendError(res, "Could not load schedules", error);
    }
  }
);

router.post(
  "/doctors/:id/schedules",
  permission("schedules.manage"),
  async (req, res) => {
    try {
      const {
        day_of_week,
        start_time,
        end_time,
        slot_duration_minutes,
        is_available
      } = req.body;

      const day = Number(day_of_week);
      const duration = Number(slot_duration_minutes);

      if (
        !validId(req.params.id) ||
        !Number.isInteger(day) ||
        day < 1 ||
        day > 7 ||
        !/^\d{2}:\d{2}(:\d{2})?$/.test(start_time || "") ||
        !/^\d{2}:\d{2}(:\d{2})?$/.test(end_time || "") ||
        start_time >= end_time ||
        !Number.isInteger(duration) ||
        duration < 1 ||
        duration > 1440 ||
        (is_available !== undefined && typeof is_available !== "boolean" &&
          is_available !== 0 && is_available !== 1)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid schedule details"
        });
      }

      const id = randomUUID();

      await pool.execute(
        `INSERT INTO doctor_schedules
         (id, doctor_id, day_of_week, start_time, end_time,
          slot_duration_minutes, is_available)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          req.params.id,
          day,
          start_time,
          end_time,
          duration,
          is_available === undefined ? 1 : (is_available ? 1 : 0)
        ]
      );

      await audit(req, "create", "doctor_schedule", id, req.body);

      return res.status(201).json({
        success: true,
        id
      });
    } catch (error) {
      return sendError(res, "Could not create schedule", error);
    }
  }
);

router.delete(
  "/schedules/:id",
  permission("schedules.manage"),
  async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid schedule ID"
        });
      }

      const [result] = await pool.execute(
        "DELETE FROM doctor_schedules WHERE id = ?",
        [req.params.id]
      );

      if (!result.affectedRows) {
        return res.status(404).json({
          success: false,
          message: "Schedule not found"
        });
      }

      await audit(req, "delete", "doctor_schedule", req.params.id);

      return res.json({
        success: true,
        message: "Schedule deleted"
      });
    } catch (error) {
      return sendError(res, "Could not delete schedule", error);
    }
  }
);

/* --------------------------------
   DOCTOR LEAVES
--------------------------------- */

router.get(
  "/doctors/:id/leaves",
  permission("schedules.manage"),
  async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid doctor ID"
        });
      }

      const [rows] = await pool.execute(
        `SELECT * FROM doctor_leaves
         WHERE doctor_id = ?
         ORDER BY start_date DESC`,
        [req.params.id]
      );

      return res.json({ success: true, data: rows });
    } catch (error) {
      return sendError(res, "Could not load doctor leaves", error);
    }
  }
);

router.post(
  "/doctors/:id/leaves",
  permission("schedules.manage"),
  async (req, res) => {
    try {
      const { start_date, end_date, reason } = req.body;

      if (
        !validId(req.params.id) ||
        !validDate(start_date) ||
        !validDate(end_date) ||
        end_date < start_date ||
        (reason !== undefined && reason !== null &&
          typeof reason !== "string")
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid leave details"
        });
      }

      const id = randomUUID();

      await pool.execute(
        `INSERT INTO doctor_leaves
         (id, doctor_id, start_date, end_date, reason)
         VALUES (?, ?, ?, ?, ?)`,
        [
          id,
          req.params.id,
          start_date,
          end_date,
          reason || null
        ]
      );

      await audit(req, "create", "doctor_leave", id, req.body);

      return res.status(201).json({
        success: true,
        id
      });
    } catch (error) {
      return sendError(res, "Could not create doctor leave", error);
    }
  }
);

router.delete(
  "/leaves/:id",
  permission("schedules.manage"),
  async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid leave ID"
        });
      }

      const [result] = await pool.execute(
        "DELETE FROM doctor_leaves WHERE id = ?",
        [req.params.id]
      );

      if (!result.affectedRows) {
        return res.status(404).json({
          success: false,
          message: "Leave not found"
        });
      }

      await audit(req, "delete", "doctor_leave", req.params.id);

      return res.json({
        success: true,
        message: "Doctor leave deleted"
      });
    } catch (error) {
      return sendError(res, "Could not delete doctor leave", error);
    }
  }
);

/* --------------------------------
   SITE SETTINGS
--------------------------------- */

router.get(
  "/settings",
  permission("settings.manage"),
  async (req, res) => {
    try {
      const [rows] = await pool.execute(
        `SELECT setting_key, setting_value, is_public
         FROM site_settings
         ORDER BY setting_key`
      );

      return res.json({ success: true, data: rows });
    } catch (error) {
      return sendError(res, "Could not load settings", error);
    }
  }
);

router.put(
  "/settings",
  permission("settings.manage"),
  async (req, res) => {
    try {
      const entries = req.body.settings;

      if (
        !entries ||
        typeof entries !== "object" ||
        Array.isArray(entries)
      ) {
        return res.status(400).json({
          success: false,
          message: "Settings object is required"
        });
      }

      for (const [key, value] of Object.entries(entries)) {
        if (
          !/^[a-zA-Z0-9_.-]{1,100}$/.test(key) ||
          /password|secret|token|api_key/i.test(key) ||
          typeof value !== "string"
        ) {
          return res.status(400).json({
            success: false,
            message: `Invalid or restricted setting: ${key}`
          });
        }
      }

      for (const [key, value] of Object.entries(entries)) {
        await pool.execute(
          `INSERT INTO site_settings
           (setting_key, setting_value, updated_by)
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE
           setting_value = VALUES(setting_value),
           updated_by = VALUES(updated_by),
           updated_at = CURRENT_TIMESTAMP`,
          [key, value, req.session.admin.id]
        );
      }

      await audit(
        req,
        "update",
        "site_settings",
        null,
        { keys: Object.keys(entries) }
      );

      return res.json({
        success: true,
        message: "Settings updated"
      });
    } catch (error) {
      return sendError(res, "Could not update settings", error);
    }
  }
);

/* --------------------------------
   AUDIT LOGS
--------------------------------- */

router.get(
  "/audit-logs",
  permission("audit.view"),
  async (req, res) => {
    try {
      const [rows] = await pool.execute(
        `SELECT al.*, au.full_name, au.email
         FROM audit_logs al
         LEFT JOIN admin_users au ON au.id = al.admin_user_id
         ORDER BY al.created_at DESC
         LIMIT 300`
      );

      return res.json({ success: true, data: rows });
    } catch (error) {
      return sendError(res, "Could not load audit logs", error);
    }
  }
);


/* --------------------------------
   ADMIN MANAGEMENT API
--------------------------------- */

const bcrypt = require("bcryptjs");

async function writeAdminAudit(
  connection,
  req,
  action,
  entityId,
  details = {}
) {
  await connection.execute(
    `INSERT INTO audit_logs
     (admin_user_id, action, entity_type, entity_id, details, ip_address)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      req.session.admin.id,
      action,
      "admin_user",
      entityId,
      JSON.stringify(details),
      req.ip
    ]
  );
}

async function lockSuperAdminRole(connection) {
  const [rows] = await connection.execute(
    `SELECT id
     FROM admin_roles
     WHERE role_name = 'super_admin'
     LIMIT 1
     FOR UPDATE`
  );

  if (!rows.length) {
    throw new Error("SUPER_ADMIN_ROLE_MISSING");
  }

  return rows[0].id;
}

async function countOtherActiveSuperAdmins(
  connection,
  superAdminRoleId,
  excludedAdminId
) {
  const [rows] = await connection.execute(
    `SELECT COUNT(*) AS total
     FROM admin_users
     WHERE role_id = ?
       AND is_active = 1
       AND id <> ?`,
    [superAdminRoleId, excludedAdminId]
  );

  return Number(rows[0].total);
}

function validAdminName(value) {
  return typeof value === "string" &&
    value.trim().length >= 2 &&
    value.trim().length <= 150;
}

function validAdminEmail(value) {
  return typeof value === "string" &&
    value.length <= 190 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function validRoleId(value) {
  return Number.isSafeInteger(Number(value)) &&
    Number(value) > 0;
}

function adminTransactionError(res, error, message) {
  if (error.code === "ER_DUP_ENTRY") {
    return res.status(409).json({
      success: false,
      message: "An administrator with this email already exists"
    });
  }

  if (error.message === "SUPER_ADMIN_ROLE_MISSING") {
    return res.status(500).json({
      success: false,
      message: "The super-admin role is not configured"
    });
  }

  console.error(message, error);

  return res.status(500).json({
    success: false,
    message
  });
}

/* GET ALL ADMINISTRATORS */

router.get(
  "/admins",
  permission("admins.manage"),
  async (req, res) => {
    try {
      const [rows] = await pool.execute(
        `SELECT
           au.id,
           au.full_name,
           au.email,
           au.role_id,
           ar.role_name,
           ar.description AS role_description,
           au.is_active,
           au.last_login_at,
           au.created_at,
           au.updated_at
         FROM admin_users au
         LEFT JOIN admin_roles ar ON ar.id = au.role_id
         ORDER BY au.created_at DESC`
      );

      return res.json({
        success: true,
        data: rows
      });
    } catch (error) {
      return sendError(res, "Could not load administrators", error);
    }
  }
);

/* GET AVAILABLE ROLES */

router.get(
  "/roles",
  permission("admins.manage"),
  async (req, res) => {
    try {
      const [rows] = await pool.execute(
        `SELECT id, role_name, description
         FROM admin_roles
         ORDER BY id ASC`
      );

      return res.json({
        success: true,
        data: rows
      });
    } catch (error) {
      return sendError(res, "Could not load administrator roles", error);
    }
  }
);

/* CREATE ADMINISTRATOR */

router.post(
  "/admins",
  permission("admins.manage"),
  async (req, res) => {
    const fullName = req.body?.full_name;
    const email = typeof req.body?.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";
    const password = req.body?.password;
    const roleId = Number(req.body?.role_id);

    if (!validAdminName(fullName)) {
      return res.status(400).json({
        success: false,
        message: "Name must contain between 2 and 150 characters"
      });
    }

    if (!validAdminEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "A valid email address is required"
      });
    }

    if (
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "Password must contain between 12 and 200 characters"
      });
    }

    if (!validRoleId(roleId)) {
      return res.status(400).json({
        success: false,
        message: "A valid administrator role is required"
      });
    }

    const adminId = randomUUID();
    const passwordHash = await bcrypt.hash(password, 12);
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const [roles] = await connection.execute(
        `SELECT id
         FROM admin_roles
         WHERE id = ?
         LIMIT 1`,
        [roleId]
      );

      if (!roles.length) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: "Selected administrator role does not exist"
        });
      }

      await connection.execute(
        `INSERT INTO admin_users
         (id, full_name, email, password_hash, role_id, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [adminId, fullName.trim(), email, passwordHash, roleId]
      );

      await writeAdminAudit(
        connection,
        req,
        "admin_created",
        adminId,
        { full_name: fullName.trim(), email, role_id: roleId }
      );

      await connection.commit();

      return res.status(201).json({
        success: true,
        message: "Administrator created successfully",
        data: {
          id: adminId,
          full_name: fullName.trim(),
          email,
          role_id: roleId,
          is_active: 1
        }
      });
    } catch (error) {
      await connection.rollback();
      return adminTransactionError(
        res,
        error,
        "Could not create administrator"
      );
    } finally {
      connection.release();
    }
  }
);

/* UPDATE ADMINISTRATOR DETAILS OR ROLE */

router.patch(
  "/admins/:id",
  permission("admins.manage"),
  async (req, res) => {
    const adminId = req.params.id;

    if (!validId(adminId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid administrator ID"
      });
    }

    const updates = {};
    const details = {};

    if (Object.prototype.hasOwnProperty.call(req.body, "full_name")) {
      if (!validAdminName(req.body.full_name)) {
        return res.status(400).json({
          success: false,
          message: "Invalid administrator name"
        });
      }

      updates.full_name = req.body.full_name.trim();
      details.full_name = updates.full_name;
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "email")) {
      if (!validAdminEmail(req.body.email)) {
        return res.status(400).json({
          success: false,
          message: "Invalid email address"
        });
      }

      updates.email = req.body.email.trim().toLowerCase();
      details.email = updates.email;
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "role_id")) {
      if (!validRoleId(req.body.role_id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid administrator role"
        });
      }

      updates.role_id = Number(req.body.role_id);
      details.role_id = updates.role_id;
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({
        success: false,
        message: "No valid fields supplied for update"
      });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const [admins] = await connection.execute(
        `SELECT id, role_id, is_active
         FROM admin_users
         WHERE id = ?
         LIMIT 1
         FOR UPDATE`,
        [adminId]
      );

      if (!admins.length) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: "Administrator not found"
        });
      }

      const currentAdmin = admins[0];

      if (updates.role_id !== undefined) {
        const [roles] = await connection.execute(
          `SELECT id, role_name
           FROM admin_roles
           WHERE id = ?
           LIMIT 1`,
          [updates.role_id]
        );

        if (!roles.length) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: "Selected administrator role does not exist"
          });
        }

        if (
          currentAdmin.is_active &&
          Number(currentAdmin.role_id) !== updates.role_id
        ) {
          const superAdminRoleId = await lockSuperAdminRole(connection);

          if (Number(currentAdmin.role_id) === superAdminRoleId) {
            const remaining = await countOtherActiveSuperAdmins(
              connection,
              superAdminRoleId,
              adminId
            );

            if (remaining < 1) {
              await connection.rollback();
              return res.status(403).json({
                success: false,
                message: "The last active super-admin cannot be demoted"
              });
            }
          }
        }
      }

      const columns = Object.keys(updates);
      const assignments = columns.map(column => `${column} = ?`).join(", ");
      const values = columns.map(column => updates[column]);

      await connection.execute(
        `UPDATE admin_users
         SET ${assignments}
         WHERE id = ?`,
        [...values, adminId]
      );

      await writeAdminAudit(
        connection,
        req,
        "admin_updated",
        adminId,
        details
      );

      await connection.commit();

      return res.json({
        success: true,
        message: "Administrator updated successfully"
      });
    } catch (error) {
      await connection.rollback();
      return adminTransactionError(
        res,
        error,
        "Could not update administrator"
      );
    } finally {
      connection.release();
    }
  }
);

/* ACTIVATE OR DEACTIVATE ADMINISTRATOR */

router.patch(
  "/admins/:id/status",
  permission("admins.manage"),
  async (req, res) => {
    const adminId = req.params.id;
    const isActive = req.body?.is_active;

    if (!validId(adminId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid administrator ID"
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "is_active must be true or false"
      });
    }

    if (!isActive && adminId === req.session.admin.id) {
      return res.status(403).json({
        success: false,
        message: "You cannot deactivate your own account"
      });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const [admins] = await connection.execute(
        `SELECT id, role_id, is_active
         FROM admin_users
         WHERE id = ?
         LIMIT 1
         FOR UPDATE`,
        [adminId]
      );

      if (!admins.length) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: "Administrator not found"
        });
      }

      const target = admins[0];

      if (
        !isActive &&
        target.is_active
      ) {
        const superAdminRoleId = await lockSuperAdminRole(connection);

        if (Number(target.role_id) === superAdminRoleId) {
          const remaining = await countOtherActiveSuperAdmins(
            connection,
            superAdminRoleId,
            adminId
          );

          if (remaining < 1) {
            await connection.rollback();
            return res.status(403).json({
              success: false,
              message: "The last active super-admin cannot be deactivated"
            });
          }
        }
      }

      await connection.execute(
        `UPDATE admin_users
         SET is_active = ?
         WHERE id = ?`,
        [isActive ? 1 : 0, adminId]
      );

      await writeAdminAudit(
        connection,
        req,
        isActive ? "admin_activated" : "admin_deactivated",
        adminId,
        { is_active: isActive }
      );

      await connection.commit();

      return res.json({
        success: true,
        message: isActive
          ? "Administrator activated successfully"
          : "Administrator deactivated successfully"
      });
    } catch (error) {
      await connection.rollback();
      return adminTransactionError(
        res,
        error,
        "Could not update administrator status"
      );
    } finally {
      connection.release();
    }
  }
);

/* RESET ADMINISTRATOR PASSWORD */

router.patch(
  "/admins/:id/password",
  permission("admins.manage"),
  async (req, res) => {
    const adminId = req.params.id;
    const password = req.body?.password;

    if (!validId(adminId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid administrator ID"
      });
    }

    if (
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "Password must contain between 12 and 200 characters"
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const [admins] = await connection.execute(
        `SELECT id
         FROM admin_users
         WHERE id = ?
         LIMIT 1
         FOR UPDATE`,
        [adminId]
      );

      if (!admins.length) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: "Administrator not found"
        });
      }

      await connection.execute(
        `UPDATE admin_users
         SET password_hash = ?
         WHERE id = ?`,
        [passwordHash, adminId]
      );

      await writeAdminAudit(
        connection,
        req,
        "admin_password_reset",
        adminId,
        { password_reset: true }
      );

      await connection.commit();

      return res.json({
        success: true,
        message: "Administrator password updated successfully"
      });
    } catch (error) {
      await connection.rollback();
      return adminTransactionError(
        res,
        error,
        "Could not update administrator password"
      );
    } finally {
      connection.release();
    }
  }
);

module.exports = router;


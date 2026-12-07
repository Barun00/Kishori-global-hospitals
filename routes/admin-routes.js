const express = require("express");
const { randomUUID } = require("node:crypto");
const pool = require("../db");

const router = express.Router();

/* --------------------------------
   AUTHENTICATION & PERMISSIONS
--------------------------------- */

async function requirePermission(permission, req, res, next) {
  try {
    if (!req.session?.admin) {
      return res.status(401).json({
        success: false,
        message: "Administrator login required"
      });
    }

    if (req.session.admin.role_name === "super_admin") {
      return next();
    }

    const [rows] = await pool.execute(
      `SELECT 1
       FROM admin_users au
       JOIN admin_role_permissions arp ON arp.role_id = au.role_id
       JOIN admin_permissions ap ON ap.id = arp.permission_id
       WHERE au.id = ? AND au.is_active = 1
       AND ap.permission_key = ?
       LIMIT 1`,
      [req.session.admin.id, permission]
    );

    if (!rows.length) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission for this action"
      });
    }

    next();
  } catch (error) {
    console.error("Permission error:", error);
    res.status(500).json({
      success: false,
      message: "Permission verification failed"
    });
  }
}

function permission(permission) {
  return (req, res, next) =>
    requirePermission(permission, req, res, next);
}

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

function validId(value) {
  return /^\d+$/.test(String(value));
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

    const result = {};

    for (const [key, sql] of queries) {
      const [rows] = await pool.execute(sql);
      result[key] = rows[0].total;
    }

    res.json({ success: true, data: result });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Dashboard data could not be loaded"
    });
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

    res.json({ success: true, data: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Could not load appointments" });
  }
});

router.patch("/appointments/:id", permission("appointments.manage"), async (req, res) => {
  try {
    const { status, admin_notes } = req.body;

    if (!validId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid appointment ID" });
    }

    const allowedStatuses = [
      "pending", "confirmed", "rescheduled", "completed", "cancelled"
    ];

    if (status !== undefined && !allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid appointment status" });
    }

    if (admin_notes !== undefined && typeof admin_notes !== "string") {
      return res.status(400).json({ success: false, message: "Invalid admin notes" });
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
      return res.status(400).json({ success: false, message: "No valid fields provided" });
    }

    updates.push("updated_at = CURRENT_TIMESTAMP");
    values.push(req.params.id);

    const [result] = await pool.execute(
      `UPDATE appointments SET ${updates.join(", ")} WHERE id = ?`,
      values
    );

    if (!result.affectedRows) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    await audit(req, "update", "appointment", req.params.id, req.body);

    res.json({ success: true, message: "Appointment updated" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Could not update appointment" });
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

    res.json({ success: true, data: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Could not load enquiries" });
  }
});

router.patch("/enquiries/:id", permission("enquiries.manage"), async (req, res) => {
  try {
    const { status, admin_notes } = req.body;

    if (!validId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid enquiry ID" });
    }

    const allowedStatuses = ["new", "in_progress", "resolved", "archived"];

    if (status !== undefined && !allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid enquiry status" });
    }

    if (admin_notes !== undefined && typeof admin_notes !== "string") {
      return res.status(400).json({ success: false, message: "Invalid admin notes" });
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
      return res.status(400).json({ success: false, message: "No valid fields provided" });
    }

    updates.push("updated_at = CURRENT_TIMESTAMP");
    values.push(req.params.id);

    const [result] = await pool.execute(
      `UPDATE contact_messages SET ${updates.join(", ")} WHERE id = ?`,
      values
    );

    if (!result.affectedRows) {
      return res.status(404).json({ success: false, message: "Enquiry not found" });
    }

    await audit(req, "update", "enquiry", req.params.id, req.body);

    res.json({ success: true, message: "Enquiry updated" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Could not update enquiry" });
  }
});

/* --------------------------------
   CONTENT MANAGEMENT
--------------------------------- */

const resources = {
  departments: {
    table: "departments",
    permission: "departments.manage",
    fields: [
      "name", "slug", "description", "icon", "is_published", "sort_order"
    ]
  },
  doctors: {
    table: "doctors",
    permission: "doctors.manage",
    fields: [
      "full_name", "specialty", "department_id", "qualifications",
      "registration_number", "bio", "consultation_schedule",
      "phone", "photo_url", "is_published", "sort_order"
    ]
  },
  facilities: {
    table: "facilities",
    permission: "facilities.manage",
    fields: [
      "title", "description", "image_url", "is_published", "sort_order"
    ]
  },
  articles: {
    table: "health_articles",
    permission: "articles.manage",
    fields: [
      "title", "slug", "summary", "body", "author_name",
      "reviewer_name", "reviewed_at", "published_at",
      "is_published", "sort_order"
    ]
  },
  careers: {
    table: "job_openings",
    permission: "careers.manage",
    fields: [
      "title", "department", "employment_type", "location",
      "description", "qualifications", "experience",
      "responsibilities", "application_deadline",
      "application_email", "is_active", "sort_order"
    ]
  }
};

for (const [resourceName, config] of Object.entries(resources)) {
  const { table, permission: requiredPermission, fields } = config;

  router.get(`/${resourceName}`, permission(requiredPermission), async (req, res) => {
    try {
      const [rows] = await pool.execute(
        `SELECT * FROM ${table} ORDER BY created_at DESC LIMIT 500`
      );

      res.json({ success: true, data: rows });
    } catch (error) {
      console.error(error);
      res.status(500).json({ success: false, message: `Could not load ${resourceName}` });
    }
  });

  router.post(`/${resourceName}`, permission(requiredPermission), async (req, res) => {
    try {
      const data = {};

      for (const field of fields) {
        if (req.body[field] !== undefined) {
          data[field] = req.body[field];
        }
      }

      const keys = Object.keys(data);

      if (!keys.length) {
        return res.status(400).json({ success: false, message: "No valid fields provided" });
      }

      const columns = keys.map(key => `\`${key}\``).join(", ");
      const placeholders = keys.map(() => "?").join(", ");

      const [result] = await pool.execute(
        `INSERT INTO ${table} (${columns}) VALUES (${placeholders})`,
        keys.map(key => data[key])
      );

      await audit(req, "create", resourceName, result.insertId, data);

      res.status(201).json({
        success: true,
        message: `${resourceName} created`,
        id: result.insertId
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ success: false, message: `Could not create ${resourceName}` });
    }
  });

  router.patch(`/${resourceName}/:id`, permission(requiredPermission), async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid ID" });
      }

      const data = {};

      for (const field of fields) {
        if (req.body[field] !== undefined) {
          data[field] = req.body[field];
        }
      }

      const keys = Object.keys(data);

      if (!keys.length) {
        return res.status(400).json({ success: false, message: "No valid fields provided" });
      }

      const assignments = keys.map(key => `\`${key}\` = ?`).join(", ");

      const [result] = await pool.execute(
        `UPDATE ${table} SET ${assignments}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [...keys.map(key => data[key]), req.params.id]
      );

      if (!result.affectedRows) {
        return res.status(404).json({ success: false, message: "Record not found" });
      }

      await audit(req, "update", resourceName, req.params.id, data);

      res.json({ success: true, message: `${resourceName} updated` });
    } catch (error) {
      console.error(error);
      res.status(500).json({ success: false, message: `Could not update ${resourceName}` });
    }
  });

  router.delete(`/${resourceName}/:id`, permission(requiredPermission), async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid ID" });
      }

      const [result] = await pool.execute(
        `DELETE FROM ${table} WHERE id = ?`,
        [req.params.id]
      );

      if (!result.affectedRows) {
        return res.status(404).json({ success: false, message: "Record not found" });
      }

      await audit(req, "delete", resourceName, req.params.id);

      res.json({ success: true, message: `${resourceName} deleted` });
    } catch (error) {
      console.error(error);
      res.status(500).json({
        success: false,
        message: "Could not delete record. It may be linked to other records."
      });
    }
  });
}

/* --------------------------------
   DOCTOR SCHEDULES
--------------------------------- */

router.get("/doctors/:id/schedules", permission("schedules.manage"), async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid doctor ID" });
    }

    const [rows] = await pool.execute(
      "SELECT * FROM doctor_schedules WHERE doctor_id = ? ORDER BY day_of_week, start_time",
      [req.params.id]
    );

    res.json({ success: true, data: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Could not load schedules" });
  }
});

router.post("/doctors/:id/schedules", permission("schedules.manage"), async (req, res) => {
  try {
    const { day_of_week, start_time, end_time, slot_duration_minutes, is_available } = req.body;

    if (
      !validId(req.params.id) ||
      !Number.isInteger(Number(day_of_week)) ||
      Number(day_of_week) < 0 ||
      Number(day_of_week) > 6 ||
      !/^\d{2}:\d{2}(:\d{2})?$/.test(start_time || "") ||
      !/^\d{2}:\d{2}(:\d{2})?$/.test(end_time || "") ||
      !Number.isInteger(Number(slot_duration_minutes)) ||
      Number(slot_duration_minutes) < 1
    ) {
      return res.status(400).json({ success: false, message: "Invalid schedule details" });
    }

    const [result] = await pool.execute(
      `INSERT INTO doctor_schedules
       (doctor_id, day_of_week, start_time, end_time, slot_duration_minutes, is_available)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        req.params.id,
        Number(day_of_week),
        start_time,
        end_time,
        Number(slot_duration_minutes),
        is_available === undefined ? 1 : (is_available ? 1 : 0)
      ]
    );

    await audit(req, "create", "doctor_schedule", result.insertId, req.body);

    res.status(201).json({ success: true, id: result.insertId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Could not create schedule" });
  }
});

router.delete("/schedules/:id", permission("schedules.manage"), async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid schedule ID" });
    }

    const [result] = await pool.execute(
      "DELETE FROM doctor_schedules WHERE id = ?",
      [req.params.id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ success: false, message: "Schedule not found" });
    }

    await audit(req, "delete", "doctor_schedule", req.params.id);

    res.json({ success: true, message: "Schedule deleted" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Could not delete schedule" });
  }
});

/* --------------------------------
   DOCTOR LEAVES
--------------------------------- */

router.post("/doctors/:id/leaves", permission("schedules.manage"), async (req, res) => {
  try {
    const { start_date, end_date, reason } = req.body;

    if (
      !validId(req.params.id) ||
      !start_date ||
      !end_date ||
      !/^\d{4}-\d{2}-\d{2}$/.test(start_date) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(end_date) ||
      end_date < start_date
    ) {
      return res.status(400).json({ success: false, message: "Invalid leave details" });
    }

    const [result] = await pool.execute(
      `INSERT INTO doctor_leaves (doctor_id, start_date, end_date, reason)
       VALUES (?, ?, ?, ?)`,
      [req.params.id, start_date, end_date, reason || null]
    );

    await audit(req, "create", "doctor_leave", result.insertId, req.body);

    res.status(201).json({ success: true, id: result.insertId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Could not create doctor leave" });
  }
});

router.delete("/leaves/:id", permission("schedules.manage"), async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid leave ID" });
    }

    const [result] = await pool.execute(
      "DELETE FROM doctor_leaves WHERE id = ?",
      [req.params.id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ success: false, message: "Leave not found" });
    }

    await audit(req, "delete", "doctor_leave", req.params.id);

    res.json({ success: true, message: "Doctor leave deleted" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Could not delete leave" });
  }
});

/* --------------------------------
   SITE SETTINGS
--------------------------------- */

router.get("/settings", permission("settings.manage"), async (req, res) => {
  try {
    const [rows] = await pool.execute(
      "SELECT setting_key, setting_value, is_public FROM site_settings ORDER BY setting_key"
    );

    res.json({ success: true, data: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Could not load settings" });
  }
});

router.put("/settings", permission("settings.manage"), async (req, res) => {
  try {
    const entries = req.body.settings;

    if (!entries || typeof entries !== "object" || Array.isArray(entries)) {
      return res.status(400).json({ success: false, message: "Settings object is required" });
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

      await pool.execute(
        `INSERT INTO site_settings (setting_key, setting_value, updated_by)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE
         setting_value = VALUES(setting_value),
         updated_by = VALUES(updated_by),
         updated_at = CURRENT_TIMESTAMP`,
        [key, value, req.session.admin.id]
      );
    }

    await audit(req, "update", "site_settings", null, { keys: Object.keys(entries) });

    res.json({ success: true, message: "Settings updated" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Could not update settings" });
  }
});

/* --------------------------------
   AUDIT LOGS
--------------------------------- */

router.get("/audit-logs", permission("audit.view"), async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT al.*, au.full_name, au.email
       FROM audit_logs al
       LEFT JOIN admin_users au ON au.id = al.admin_user_id
       ORDER BY al.created_at DESC
       LIMIT 300`
    );

    res.json({ success: true, data: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Could not load audit logs" });
  }
});

module.exports = router;
const express = require("express");
const { randomUUID } = require("node:crypto");
const { rateLimit } = require("express-rate-limit");
const { z } = require("zod");
const pool = require("./db");

const router = express.Router();

const publicFormLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many submissions. Please wait before trying again."
  }
});

const phoneSchema = z.string().trim().min(10).max(30).refine(
  value => value.replace(/\D/g, "").length >= 10 &&
    value.replace(/\D/g, "").length <= 15,
  "Enter a valid phone number"
);

const appointmentSchema = z.object({
  patient_name: z.string().trim().min(2).max(180),
  phone: phoneSchema,
  department: z.string().trim().min(2).max(180),
  preferred_doctor: z.string().trim().max(180).optional().nullable(),
  preferred_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  preferred_time: z.string().trim().max(50).optional().default("Flexible"),
  visit_reason: z.string().trim().max(300).optional().nullable(),
  consent: z.literal(true)
});

const enquirySchema = z.object({
  name: z.string().trim().min(2).max(180),
  phone: phoneSchema,
  email: z.union([z.string().trim().email().max(190), z.literal("")]).optional(),
  category: z.string().trim().max(120).optional().nullable(),
  message: z.string().trim().min(3).max(1000),
  consent: z.literal(true)
});

function validationError(res) {
  return res.status(400).json({
    success: false,
    message: "Please check the submitted details and consent before trying again."
  });
}

function isValidCalendarDate(value) {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
}

router.post("/appointments", publicFormLimiter, async (req, res) => {
  const parsed = appointmentSchema.safeParse(req.body);
  if (!parsed.success || !isValidCalendarDate(parsed.data?.preferred_date || "")) {
    return validationError(res);
  }

  const data = parsed.data;
  try {
    const [todayRows] = await pool.query("SELECT DATE_FORMAT(DATE(UTC_TIMESTAMP() + INTERVAL 330 MINUTE), '%Y-%m-%d') AS today");
    if (data.preferred_date < todayRows[0].today) {
      return res.status(400).json({ success: false, message: "Please select today or a future date." });
    }

    // Prevent appointment requests for a doctor on an explicitly recorded leave date.
    if (data.preferred_doctor) {
      const [doctorRows] = await pool.execute(
        "SELECT id FROM doctors WHERE is_published = 1 AND LOWER(full_name) = LOWER(?) LIMIT 1",
        [data.preferred_doctor]
      );
      if (doctorRows.length) {
        const [leaveRows] = await pool.execute(
          `SELECT id FROM doctor_leaves
           WHERE doctor_id = ? AND ? BETWEEN start_date AND end_date LIMIT 1`,
          [doctorRows[0].id, data.preferred_date]
        );
        if (leaveRows.length) {
          return res.status(409).json({
            success: false,
            message: "The selected doctor is marked as unavailable on this date. Please choose another date or contact hospital reception."
          });
        }
      }
    }

    await pool.execute(
      `INSERT INTO appointments
       (id, patient_name, phone, department, preferred_doctor, preferred_date,
        preferred_time, visit_reason, consent, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      [
        randomUUID(), data.patient_name, data.phone, data.department,
        data.preferred_doctor || null, data.preferred_date,
        data.preferred_time || "Flexible", data.visit_reason || null
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Your appointment request has been received. It is not yet a confirmed booking."
    });
  } catch (error) {
    console.error("Public appointment submission failed:", error.message);
    return res.status(500).json({ success: false, message: "We could not save your request. Please contact hospital reception." });
  }
});

router.post("/enquiries", publicFormLimiter, async (req, res) => {
  const parsed = enquirySchema.safeParse(req.body);
  if (!parsed.success) return validationError(res);

  const data = parsed.data;
  try {
    await pool.execute(
      `INSERT INTO contact_messages
       (id, name, phone, email, category, message, consent, status)
       VALUES (?, ?, ?, ?, ?, ?, 1, 'new')`,
      [
        randomUUID(), data.name, data.phone, data.email || null,
        data.category || null, data.message
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Your enquiry has been received for authorised hospital staff to review."
    });
  } catch (error) {
    console.error("Public enquiry submission failed:", error.message);
    return res.status(500).json({ success: false, message: "We could not save your enquiry. Please contact the hospital directly." });
  }
});

// Public website content: only explicitly published records are exposed.
// Published leadership profiles for the public website.
router.get("/leadership", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, full_name, designation, message, photo_url
       FROM leadership_profiles
       WHERE is_published = 1
       ORDER BY sort_order, full_name LIMIT 50`
    );
    return res.json({ success: true, data: rows });
  } catch (error) {
    console.error("Public leadership query failed:", error.message);
    return res.status(500).json({ success: false, message: "Leadership information is unavailable." });
  }
});

router.get("/departments", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, name, slug, description, icon, sort_order
       FROM departments WHERE is_published = 1 ORDER BY sort_order, name LIMIT 100`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error("Public departments query failed:", error.message);
    res.status(500).json({ success: false, message: "Department information is unavailable." });
  }
});

router.get("/doctors", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT d.id, d.full_name, d.specialty, d.qualifications, d.bio,
              d.consultation_schedule, d.photo_url, dep.name AS department_name,
              (SELECT GROUP_CONCAT(CONCAT(
                 CASE ds.day_of_week WHEN 1 THEN 'Mon' WHEN 2 THEN 'Tue'
                   WHEN 3 THEN 'Wed' WHEN 4 THEN 'Thu' WHEN 5 THEN 'Fri'
                   WHEN 6 THEN 'Sat' ELSE 'Sun' END,
                 ' ', TIME_FORMAT(ds.start_time, '%h:%i %p'), '–',
                 TIME_FORMAT(ds.end_time, '%h:%i %p')
               ) ORDER BY ds.day_of_week, ds.start_time SEPARATOR ' · ')
               FROM doctor_schedules ds
               WHERE ds.doctor_id = d.id AND ds.is_available = 1) AS weekly_schedule,
              EXISTS(
                SELECT 1 FROM doctor_leaves dl
                WHERE dl.doctor_id = d.id
                  AND DATE(UTC_TIMESTAMP() + INTERVAL 330 MINUTE)
                      BETWEEN dl.start_date AND dl.end_date
              ) AS is_on_leave_today
       FROM doctors d LEFT JOIN departments dep ON dep.id = d.department_id
       WHERE d.is_published = 1 ORDER BY d.sort_order, d.full_name LIMIT 200`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error("Public doctors query failed:", error.message);
    res.status(500).json({ success: false, message: "Doctor information is unavailable." });
  }
});

router.get("/facilities", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, title, description, image_url, sort_order
       FROM facilities WHERE is_published = 1 ORDER BY sort_order, title LIMIT 100`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error("Public facilities query failed:", error.message);
    res.status(500).json({ success: false, message: "Facility information is unavailable." });
  }
});

router.get("/articles", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, title, slug, summary, body, author_name, reviewer_name,
              reviewed_at, published_at
       FROM health_articles WHERE is_published = 1
       ORDER BY COALESCE(published_at, created_at) DESC, sort_order LIMIT 100`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error("Public articles query failed:", error.message);
    res.status(500).json({ success: false, message: "Health information is unavailable." });
  }
});

router.get("/careers", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, title, department, employment_type, location, description,
              qualifications, experience, responsibilities, application_deadline,
              application_email
       FROM job_openings WHERE is_active = 1
       AND (application_deadline IS NULL OR application_deadline >= DATE(UTC_TIMESTAMP() + INTERVAL 330 MINUTE))
       ORDER BY sort_order, title LIMIT 100`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error("Public careers query failed:", error.message);
    res.status(500).json({ success: false, message: "Career information is unavailable." });
  }
});

router.get("/settings", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT setting_key, setting_value FROM site_settings
       WHERE is_public = 1 ORDER BY setting_key LIMIT 200`
    );
    const data = Object.fromEntries(rows.map(row => [row.setting_key, row.setting_value]));
    res.json({ success: true, data });
  } catch (error) {
    console.error("Public settings query failed:", error.message);
    res.status(500).json({ success: false, message: "Website settings are unavailable." });
  }
});

module.exports = router;

# KGH Complete Website Update — Deployment Notes

## What changed
- Preserved the existing KGH responsive layout, brand colours, logo assets and intro animation.
- Added a Leadership section for Chairman, Medical Director and Managing Director.
- Added original, optimized WebP portraits under `assets/team/`.
- Added database-backed Leadership Team management in Admin → Website Content.
- Added a searchable, department-filterable doctor directory.
- Doctor cards display qualifications, department, bio, weekly schedule and an "On leave today" status when a leave record covers the current India date.
- Appointment form now offers published doctors in a select list.
- Appointment API rejects a request when the selected published doctor has an explicitly recorded leave covering the requested date.
- Existing doctor schedules and leave admin screens remain in place.
- Added verified initial doctor profiles for Dr. Samita Kumari Pallo (MBBS, MS (OBG)), Dr. Ashish (Consultant Oral & Maxillofacial Trauma Surgeon), and Dr. Anshuman (Consultant Orthopaedic Surgeon). Dr. Anshuman's photo was not supplied as an original file, so the standard placeholder is used until uploaded.
- All doctor records already in the database remain untouched.

## Files added/updated
- `database/add-leadership-and-featured-doctors.sql` — one-time migration and seed records.
- `assets/team/*.webp` — optimized leadership and doctor images.
- `DEPLOYMENT-UPDATE.md` — this guide.

## Required deployment sequence
1. Take a database backup and a copy of the current Hostinger application folder.
2. Upload the updated project files to the application directory. Do not upload `.env.example` over `.env`; keep the existing Hostinger environment variables unchanged.
3. Run `database/add-leadership-and-featured-doctors.sql` once against the existing `kishori_hospital` MySQL database using Hostinger's database manager/phpMyAdmin. The script is idempotent for the supplied leadership names and doctor names.
4. Confirm the `leadership_profiles` table and `leadership.manage` permission exist.
5. Restart/redeploy the Node application.
6. Verify:
   - Homepage and navigation on desktop and mobile.
   - Leadership portraits and complete messages.
   - Doctor search and department filter.
   - Doctor schedules and "On leave today" label.
   - Appointment form submission for an available doctor.
   - Appointment submission for a doctor/date marked as leave should return an unavailable message.
   - Admin login, Leadership Team add/edit/publish, doctor editing, schedules and leave management.
7. If any check fails, restore the application folder backup and database backup.

## Important
- Do not replace or regenerate production secrets.
- The update does not automatically confirm an appointment. It continues to save a request as `pending`, as in the existing workflow.
- The leave check prevents a request for a doctor/date recorded as leave. Slot-level booking and automatic capacity management are not implemented by this update.
- New doctor profiles are published from the migration; verify their names/designations and update their records in Admin before announcing them publicly.

# KGH complete website update package

## Included
- Existing responsive website layout, branding, navigation and intro animation retained.
- Leadership cards now use the supplied portraits and the complete Chairman, Medical Director and Managing Director messages.
- Added optimized WebP portraits under `assets/team/` for the three leaders, Dr. Ashish and Dr. Samita Kumari Pallo.
- Leadership and doctor directory renderers now fall back to the supplied local portraits when an admin record has no `photo_url`.
- Existing published-doctor API, search, department filtering, consultation schedule display, leave status and appointment request flow are retained.
- Existing admin Leadership Team, Doctors, schedule and leave management screens/APIs are retained.

## Important database step
The homepage has static leadership fallback cards, so the leadership section remains visible even before importing data. To make the profiles manageable through Admin and use the database-backed public feed, run `database/seed-leadership-profiles.sql` once in the same Hostinger MySQL database used by the app. It is safe to run again; it updates the three matching names instead of creating duplicates.

## Doctor photos
The supplied Dr. Ashish and Dr. Samita photos are automatically used for matching published doctor names when the admin record's Photo URL is blank. Existing database records are not created, renamed, or changed by this package. Dr. Anshuman's original photo was not present as a standalone uploaded image in the project attachments, so his existing record will use its current photo URL or the branded placeholder until the original file is added.

## Deploy
1. Back up the current Hostinger project folder and database.
2. Upload the contents of this ZIP over the existing project, preserving `.env` and server credentials (do not replace `.env` with `.env.example`).
3. Run `npm install` only if Hostinger requires dependency installation; `package-lock.json` and `package.json` are retained.
4. Run the SQL seed above once in the app's MySQL database.
5. Restart/redeploy the Node app.
6. Test homepage on mobile/desktop, Admin login, Leadership Team, Doctors, schedule/leave management, appointment submission and admin appointment review.

No credentials or `.env` secrets are included.

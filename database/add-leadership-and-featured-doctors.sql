-- KGH leadership and initial verified profile content.
-- Safe to run on an existing MySQL database; does not drop or overwrite records.

CREATE TABLE IF NOT EXISTS leadership_profiles (
    id CHAR(36) PRIMARY KEY,
    full_name VARCHAR(180) NOT NULL,
    designation VARCHAR(180) NOT NULL,
    message TEXT NULL,
    photo_url TEXT NULL,
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_leadership_name (full_name),
    INDEX idx_leadership_public (is_published, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO admin_permissions (permission_key, description)
VALUES ('leadership.manage', 'Manage hospital leadership profiles');

INSERT IGNORE INTO admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM admin_roles r
JOIN admin_permissions p ON p.permission_key = 'leadership.manage'
WHERE r.role_name = 'content_manager';

INSERT IGNORE INTO leadership_profiles
(id, full_name, designation, message, photo_url, is_published, sort_order)
VALUES
('c0a10000-0000-4000-8000-000000000001',
 'Dr. Pyarilal Tripathy', 'Chairman',
 'For me, the legacy of Kishori lies in the trust families have placed in us over the years. When a family turns to us again, this time for a parent, a spouse or a child, they are counting on us to care for someone they love. At Kishori Global Hospital, my vision is to honour that trust by bringing dependable specialist care closer to home, so more people across western Odisha can receive the care they need with their families by their side. As we grow, I want us to keep one question in mind: is this the care we would want for our own family?',
 '/assets/team/pyarilal-tripathy.webp', 1, 1),
('c0a10000-0000-4000-8000-000000000002',
 'Dr. Nishant Debata', 'Medical Director',
 'Every patient deserves to understand what we know, what we are still looking into, and what comes next. When several specialists are involved, our responsibility is to bring their expertise together and explain the next step in words the patient and family can understand. Our commitment is to an uncompromising standard of care for every patient. That is the kind of medical service we want Kishori Global Hospital to be known for in western Odisha. We want every patient to feel heard and to know that the people caring for them understand what matters to them.',
 '/assets/team/nishant-debata.webp', 1, 2),
('c0a10000-0000-4000-8000-000000000003',
 'Mr. Sai Sumiran Tripathy', 'Managing Director',
 'Our ambition for Kishori Global Hospital is to set a gold standard of care in western Odisha that feels like home to the people who walk through our doors. Knowing where to go, finding a comfortable place to wait, and getting an update when expected can make a difficult day a little easier. We pay close attention to the details a family remembers: a nurse who calls you by name, a doctor who gives you time to ask one more question, or a timely update while you wait for someone you love. Our responsibility is to build those everyday courtesies into the way Kishori Global Hospital works, so patients and families can count on them.',
 '/assets/team/sai-sumiran-tripathy.webp', 1, 3);

-- Add the two doctors whose full names, specialties and photographs were supplied.
-- Existing matching names are left untouched to avoid duplicate profiles.
INSERT INTO doctors
(id, full_name, specialty, qualifications, bio, photo_url, is_published, sort_order)
SELECT UUID(), 'Dr. Samita Kumari Pallo', 'Obstetrics & Gynaecology',
       'MBBS, MS (OBG)', NULL, '/assets/team/dr-samita-kumari-pallo.webp', 1, 20
WHERE NOT EXISTS (
    SELECT 1 FROM doctors WHERE LOWER(full_name) = LOWER('Dr. Samita Kumari Pallo')
);

INSERT INTO doctors
(id, full_name, specialty, qualifications, bio, photo_url, is_published, sort_order)
SELECT UUID(), 'Dr. Ashish', 'Consultant Oral & Maxillofacial Trauma Surgeon',
       NULL, NULL, '/assets/team/dr-ashish.webp', 1, 21
WHERE NOT EXISTS (
    SELECT 1 FROM doctors WHERE LOWER(full_name) = LOWER('Dr. Ashish')
);

INSERT INTO doctors
(id, full_name, specialty, qualifications, bio, photo_url, is_published, sort_order)
SELECT UUID(), 'Dr. Anshuman', 'Consultant Orthopaedic Surgeon',
       NULL, NULL, NULL, 1, 22
WHERE NOT EXISTS (
    SELECT 1 FROM doctors WHERE LOWER(full_name) = LOWER('Dr. Anshuman')
);

-- Run once in the KGH MySQL database after mysql-schema.sql has been applied.
-- Uses ON DUPLICATE KEY UPDATE so existing leadership entries are refreshed, not duplicated.
INSERT INTO leadership_profiles
  (id, full_name, designation, message, photo_url, is_published, sort_order)
VALUES
  ('a1200000-0000-4000-8000-000000000001', 'Dr. Pyarilal Tripathy', 'Chairman',
   'For me, the legacy of Kishori lies in the trust families have placed in us over the years. When a family turns to us again, this time for a parent, a spouse or a child, they are counting on us to care for someone they love. At Kishori Global Hospital, my vision is to honour that trust by bringing dependable specialist care closer to home, so more people across western Odisha can receive the care they need with their families by their side. As we grow, I want us to keep one question in mind: is this the care we would want for our own family?',
   '/assets/team/pyarilal-tripathy.webp', 1, 1),
  ('a1200000-0000-4000-8000-000000000002', 'Dr. Nishant Debata', 'Medical Director',
   'Every patient deserves to understand what we know, what we are still looking into, and what comes next. When several specialists are involved, our responsibility is to bring their expertise together and explain the next step in words the patient and family can understand. Our commitment is to an uncompromising standard of care for every patient. That is the kind of medical service we want Kishori Global Hospital to be known for in western Odisha. We want every patient to feel heard and to know that the people caring for them understand what matters to them.',
   '/assets/team/nishant-debata.webp', 1, 2),
  ('a1200000-0000-4000-8000-000000000003', 'Mr. Sai Sumiran Tripathy', 'Managing Director',
   'Our ambition for Kishori Global Hospital is to set a gold standard of care in western Odisha that feels like home to the people who walk through our doors. Knowing where to go, finding a comfortable place to wait, and getting an update when expected can make a difficult day a little easier. We pay close attention to the details a family remembers: a nurse who calls you by name, a doctor who gives you time to ask one more question, or a timely update while you wait for someone you love. Our responsibility is to build those everyday courtesies into the way Kishori Global Hospital works, so patients and families can count on them.',
   '/assets/team/sai-sumiran-tripathy.webp', 1, 3)
ON DUPLICATE KEY UPDATE
  designation = VALUES(designation),
  message = VALUES(message),
  photo_url = VALUES(photo_url),
  is_published = VALUES(is_published),
  sort_order = VALUES(sort_order);

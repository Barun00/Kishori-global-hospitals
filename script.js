/* ============================================================
   KISHORI GLOBAL HOSPITAL
   Website interactions + Node/MySQL appointment/contact forms
   Preserves existing homepage behaviour and layout.
   ============================================================ */

document.addEventListener("DOMContentLoaded", () => {
  "use strict";


  // ----------------------------------------------------------
  // 1. MOBILE NAVIGATION
  // ----------------------------------------------------------

  const menuToggle = document.getElementById("menuToggle");
  const navMenu = document.getElementById("navMenu");

  function closeMenu() {
    if (!menuToggle || !navMenu) return;

    navMenu.classList.remove("show");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open navigation menu");

    const icon = menuToggle.querySelector("i");

    if (icon) {
      icon.classList.remove("fa-xmark");
      icon.classList.add("fa-bars");
    }
  }

  if (menuToggle && navMenu) {
    menuToggle.addEventListener("click", () => {
      const isOpen = navMenu.classList.toggle("show");

      menuToggle.setAttribute("aria-expanded", String(isOpen));
      menuToggle.setAttribute(
        "aria-label",
        isOpen ? "Close navigation menu" : "Open navigation menu"
      );

      const icon = menuToggle.querySelector("i");

      if (icon) {
        icon.classList.toggle("fa-bars", !isOpen);
        icon.classList.toggle("fa-xmark", isOpen);
      }
    });

    navMenu.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", closeMenu);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeMenu();
    });

    document.addEventListener("click", (event) => {
      if (
        !navMenu.contains(event.target) &&
        !menuToggle.contains(event.target)
      ) {
        closeMenu();
      }
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 850) closeMenu();
    });
  }


  // ----------------------------------------------------------
  // 2. SCROLL REVEAL ANIMATIONS
  // ----------------------------------------------------------

  const revealElements = document.querySelectorAll(".reveal");

  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("active");
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.08,
        rootMargin: "0px 0px -30px 0px"
      }
    );

    revealElements.forEach((element) => {
      revealObserver.observe(element);
    });

    // Fallback: don't leave initially visible content hidden.
    window.setTimeout(() => {
      revealElements.forEach((element) => {
        const rect = element.getBoundingClientRect();

        if (rect.top < window.innerHeight + 100) {
          element.classList.add("active");
        }
      });
    }, 1500);

  } else {
    revealElements.forEach((element) => {
      element.classList.add("active");
    });
  }


  // ----------------------------------------------------------
  // 3. ACTIVE NAVIGATION LINKS
  // ----------------------------------------------------------

  const navLinks = document.querySelectorAll(
    '#navMenu a[href^="#"]'
  );

  const sections = document.querySelectorAll(
    "main section[id]"
  );

  function setActiveLink(sectionId) {
    navLinks.forEach((link) => {
      link.classList.toggle(
        "active",
        link.getAttribute("href") === `#${sectionId}`
      );
    });
  }

  if ("IntersectionObserver" in window && sections.length > 0) {
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        const visibleSections = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => b.intersectionRatio - a.intersectionRatio
          );

        if (visibleSections.length > 0) {
          setActiveLink(visibleSections[0].target.id);
        }
      },
      {
        rootMargin: "-25% 0px -60% 0px",
        threshold: [0, 0.15, 0.3, 0.5]
      }
    );

    sections.forEach((section) => {
      sectionObserver.observe(section);
    });
  }

  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      const sectionId = link.getAttribute("href").slice(1);

      if (sectionId) setActiveLink(sectionId);
    });
  });


  // ----------------------------------------------------------
  // 4. AUTOMATIC COPYRIGHT YEAR
  // ----------------------------------------------------------

  const currentYear = document.getElementById("currentYear");

  if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
  }


  // ----------------------------------------------------------
  // 5. FORM UTILITIES
  // ----------------------------------------------------------

  function getLocalDateString() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function isValidPhone(value) {
    const digits = String(value || "").replace(/\D/g, "");

    return digits.length >= 10 && digits.length <= 15;
  }

  function showFormMessage(element, text, type = "") {
    if (!element) return;

    element.textContent = text;

    element.classList.remove(
      "form-success",
      "form-error"
    );

    if (type === "success") {
      element.classList.add("form-success");
    }

    if (type === "error") {
      element.classList.add("form-error");
    }
  }

  function setFormBusy(form, busy) {
    const button = form.querySelector('button[type="submit"]');

    if (!button) return;

    if (busy) {
      if (!button.dataset.originalHTML) {
        button.dataset.originalHTML = button.innerHTML;
      }

      button.disabled = true;
      button.textContent = "Submitting...";

    } else {
      button.disabled = false;

      if (button.dataset.originalHTML) {
        button.innerHTML = button.dataset.originalHTML;
        delete button.dataset.originalHTML;
      }
    }
  }




  // ----------------------------------------------------------
  // 6. APPOINTMENT DATE VALIDATION
  // ----------------------------------------------------------

  const appointmentDate = document.getElementById(
    "appointmentDate"
  );

  if (appointmentDate) {
    appointmentDate.min = getLocalDateString();
  }


  // ----------------------------------------------------------
  // 7. APPOINTMENT FORM -> NODE / MYSQL API
  // ----------------------------------------------------------

  const appointmentForm = document.getElementById("appointmentForm");
  const appointmentMessage = document.getElementById("appointmentMessage");

  if (appointmentForm && appointmentMessage) {
    appointmentForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      showFormMessage(appointmentMessage, "");

      if (!appointmentForm.checkValidity()) {
        appointmentForm.reportValidity();
        return;
      }

      const phone = document.getElementById("patientPhone").value.trim();
      const preferredDate = appointmentDate.value;
      if (!isValidPhone(phone)) {
        showFormMessage(appointmentMessage, "Please enter a valid phone number containing 10 to 15 digits.", "error");
        document.getElementById("patientPhone").focus();
        return;
      }
      if (preferredDate < getLocalDateString()) {
        showFormMessage(appointmentMessage, "Please select today or a future appointment date.", "error");
        appointmentDate.focus();
        return;
      }

      setFormBusy(appointmentForm, true);
      try {
        const response = await fetch("/api/public/appointments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            patient_name: document.getElementById("patientName").value.trim(),
            phone,
            department: document.getElementById("appointmentDepartment").value,
            preferred_doctor: document.getElementById("doctorName").value.trim() || null,
            preferred_date: preferredDate,
            preferred_time: document.getElementById("appointmentTime")?.value || "Flexible",
            visit_reason: document.getElementById("visitReason").value.trim() || null,
            consent: document.getElementById("appointmentConsent").checked
          })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.success) throw new Error(result.message || "Appointment request could not be submitted.");

        appointmentForm.reset();
        appointmentDate.min = getLocalDateString();
        showFormMessage(appointmentMessage, result.message || "Your appointment request has been received. It is not yet a confirmed booking.", "success");
      } catch (error) {
        showFormMessage(appointmentMessage, error.message || "The booking service is temporarily unavailable. Please call the hospital.", "error");
      } finally {
        setFormBusy(appointmentForm, false);
      }
    });
  }


  // ----------------------------------------------------------
  // 8. CONTACT FORM -> NODE / MYSQL API
  // ----------------------------------------------------------

  const contactForm = document.getElementById("contactForm");
  const contactMessageStatus = document.getElementById("contactMessageStatus");

  if (contactForm && contactMessageStatus) {
    contactForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      showFormMessage(contactMessageStatus, "");

      if (!contactForm.checkValidity()) {
        contactForm.reportValidity();
        return;
      }

      const phone = document.getElementById("contactPhone").value.trim();
      if (!isValidPhone(phone)) {
        showFormMessage(contactMessageStatus, "Please enter a valid phone number containing 10 to 15 digits.", "error");
        document.getElementById("contactPhone").focus();
        return;
      }

      setFormBusy(contactForm, true);
      try {
        const response = await fetch("/api/public/enquiries", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            name: document.getElementById("contactName").value.trim(),
            phone,
            email: document.getElementById("contactEmail").value.trim(),
            category: document.getElementById("enquiryCategory").value,
            message: document.getElementById("contactMessage").value.trim(),
            consent: document.getElementById("contactConsent").checked
          })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.success) throw new Error(result.message || "Enquiry could not be submitted.");

        contactForm.reset();
        showFormMessage(contactMessageStatus, result.message || "Your enquiry has been received.", "success");
      } catch (error) {
        showFormMessage(contactMessageStatus, error.message || "The enquiry service is temporarily unavailable. Please contact the hospital directly.", "error");
      } finally {
        setFormBusy(contactForm, false);
      }
    });
  }


  // ----------------------------------------------------------
  // 9. PUBLISHED WEBSITE CONTENT -> NODE / MYSQL API
  // ----------------------------------------------------------

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
    })[c]);
  }

  const kghLeadershipDefaults = {
    "dr. pyarilal tripathy": { photo: "/assets/team/pyarilal-tripathy.webp", designation: "Chairman" },
    "pyarilal tripathy": { photo: "/assets/team/pyarilal-tripathy.webp", designation: "Chairman" },
    "dr. nishant debata": { photo: "/assets/team/nishant-debata.webp", designation: "Medical Director" },
    "nishant debata": { photo: "/assets/team/nishant-debata.webp", designation: "Medical Director" },
    "mr. sai sumiran tripathy": { photo: "/assets/team/sai-sumiran-tripathy.webp", designation: "Managing Director" },
    "sai sumiran tripathy": { photo: "/assets/team/sai-sumiran-tripathy.webp", designation: "Managing Director" },
    "mr. sai tripathy": { photo: "/assets/team/sai-sumiran-tripathy.webp", designation: "Managing Director" },
    "sai tripathy": { photo: "/assets/team/sai-sumiran-tripathy.webp", designation: "Managing Director" }
  };
  const kghLeadershipMessages = {
    "dr. pyarilal tripathy": "For me, the legacy of Kishori lies in the trust families have placed in us over the years. When a family turns to us again, this time for a parent, a spouse or a child, they are counting on us to care for someone they love. At Kishori Global Hospital, my vision is to honour that trust by bringing dependable specialist care closer to home, so more people across western Odisha can receive the care they need with their families by their side. As we grow, I want us to keep one question in mind: is this the care we would want for our own family?",
    "pyarilal tripathy": "For me, the legacy of Kishori lies in the trust families have placed in us over the years. When a family turns to us again, this time for a parent, a spouse or a child, they are counting on us to care for someone they love. At Kishori Global Hospital, my vision is to honour that trust by bringing dependable specialist care closer to home, so more people across western Odisha can receive the care they need with their families by their side. As we grow, I want us to keep one question in mind: is this the care we would want for our own family?",
    "dr. nishant debata": "Every patient deserves to understand what we know, what we are still looking into, and what comes next. When several specialists are involved, our responsibility is to bring their expertise together and explain the next step in words the patient and family can understand. Our commitment is to an uncompromising standard of care for every patient. That is the kind of medical service we want Kishori Global Hospital to be known for in western Odisha. We want every patient to feel heard and to know that the people caring for them understand what matters to them.",
    "nishant debata": "Every patient deserves to understand what we know, what we are still looking into, and what comes next. When several specialists are involved, our responsibility is to bring their expertise together and explain the next step in words the patient and family can understand. Our commitment is to an uncompromising standard of care for every patient. That is the kind of medical service we want Kishori Global Hospital to be known for in western Odisha. We want every patient to feel heard and to know that the people caring for them understand what matters to them.",
    "mr. sai sumiran tripathy": "Our ambition for Kishori Global Hospital is to set a gold standard of care in western Odisha that feels like home to the people who walk through our doors. Knowing where to go, finding a comfortable place to wait, and getting an update when expected can make a difficult day a little easier. We pay close attention to the details a family remembers: a nurse who calls you by name, a doctor who gives you time to ask one more question, or a timely update while you wait for someone you love. Our responsibility is to build those everyday courtesies into the way Kishori Global Hospital works, so patients and families can count on them.",
    "sai sumiran tripathy": "Our ambition for Kishori Global Hospital is to set a gold standard of care in western Odisha that feels like home to the people who walk through our doors. Knowing where to go, finding a comfortable place to wait, and getting an update when expected can make a difficult day a little easier. We pay close attention to the details a family remembers: a nurse who calls you by name, a doctor who gives you time to ask one more question, or a timely update while you wait for someone you love. Our responsibility is to build those everyday courtesies into the way Kishori Global Hospital works, so patients and families can count on them."
  };
  const kghDoctorPhotoByName = [
    { match: /samita kumari pallo|samita pallo/i, photo: "/assets/team/dr-samita-pallo.webp" },
    { match: /dr\.?\s*ashish|^ashish$/i, photo: "/assets/team/dr-ashish.webp" },
    { match: /jyoti prakash pashiari|jyoti pashiari/i, photo: "/assets/team/dr-jyoti-prakash-pashiari.webp" },
    { match: /dr\.?\s*anshuman|^anshuman$/i, photo: "/assets/team/dr-anshuman.webp" }
  ];
  function kghDoctorPhoto(doctor) {
    const found = kghDoctorPhotoByName.find(
      item => item.match.test(doctor.full_name || "")
    );

    return found ? found.photo :
      (doctor.photo_url || "/assets/doctor-placeholder.svg");
  }

  function setupHomepageImageShowcases(doctors, facilities) {
    const hero = document.querySelector(".hero-image");
    const about = document.querySelector(".about-image-wrap");

    const photoDoctors = doctors.filter(item =>
      kghDoctorPhotoByName.some(entry =>
        entry.match.test(item.full_name || "")
      ) || (item.photo_url && /^https?:\/\//i.test(item.photo_url))
    );
    const photoFacilities = facilities.filter(item => item.image_url && /^https?:\/\//i.test(item.image_url));

    function attachShowcase(container, items, config) {
      if (!container) return;
      const image = container.querySelector("img");
      if (!image) return;
      const fallbackImage = image.getAttribute("src");

      container.classList.add("kgh-showcase-frame");
      let panel = container.querySelector(".kgh-showcase-caption");
      if (!panel) {
        panel = document.createElement("div");
        panel.className = "kgh-showcase-caption";
        panel.setAttribute("aria-live", "polite");
        container.appendChild(panel);
      }

      const fallback = config.fallbackText;
      if (!items.length) {
        // Keep the bundled, branded illustration visible until real approved
        // photos are published from the admin dashboard.
        image.hidden = false;
        image.classList.add("kgh-showcase-image");
        panel.innerHTML = `<span class="kgh-showcase-kicker">${escapeHTML(config.kicker)}</span>
          <strong>${escapeHTML(fallback)}</strong>
          <small>Publish approved photos in Admin → Website Content → ${escapeHTML(config.adminType)} to replace this preview image.</small>`;
        container.classList.add("kgh-showcase-empty");
        return;
      }

      let active = 0;
      const render = () => {
        const item = items[active];
        const title = item.full_name || item.title || "Kishori Global Hospital";
        const subtitle = item.specialty || item.department_name || item.description || item.qualifications || config.defaultSubtitle;
        image.hidden = false;
        image.alt = `${title} — ${config.altSuffix}`;
        image.classList.add("kgh-showcase-image");
        image.style.opacity = "0.25";
        delete image.dataset.kghFallbackApplied;
        image.src = item.full_name ? kghDoctorPhoto(item) : (item.photo_url || item.image_url);
        panel.innerHTML = `<span class="kgh-showcase-kicker">${escapeHTML(config.kicker)}</span>
          <strong>${escapeHTML(title)}</strong>
          <small>${escapeHTML(String(subtitle || "").slice(0, 180))}</small>`;
        image.onload = () => {
          container.classList.remove("kgh-showcase-empty");
          image.style.opacity = "1";
        };
        image.onerror = () => {
          if (fallbackImage && image.dataset.kghFallbackApplied !== "true") {
            image.dataset.kghFallbackApplied = "true";
            image.hidden = false;
            image.style.opacity = "1";
            container.classList.add("kgh-showcase-empty");
            panel.innerHTML = `<span class="kgh-showcase-kicker">${escapeHTML(config.kicker)}</span>
              <strong>${escapeHTML(fallback)}</strong>
              <small>Showing the local hospital illustration.</small>`;
            image.src = fallbackImage;
            return;
          }

          image.hidden = true;
          container.classList.add("kgh-showcase-empty");
          panel.innerHTML = `<span class="kgh-showcase-kicker">${escapeHTML(config.kicker)}</span>
            <strong>${escapeHTML(fallback)}</strong>`;
        };
      };
      render();
      if (items.length > 1) {
        window.setInterval(() => {
          active = (active + 1) % items.length;
          render();
        }, 6500);
      }
    }

    attachShowcase(hero, photoDoctors, {
      kicker: "MEET OUR SPECIALISTS",
      fallbackText: "Your hospital's featured care team",
      adminType: "Doctors",
      defaultSubtitle: "Experienced care, centred around you.",
      altSuffix: "featured doctor"
    });
    attachShowcase(about, photoFacilities, {
      kicker: "INSIDE KISHORI GLOBAL",
      fallbackText: "Hospital facilities and care environment",
      adminType: "Facilities",
      defaultSubtitle: "Facilities and services at Kishori Global Hospital.",
      altSuffix: "hospital facility"
    });
  }

  // Subtle image parallax only; no forced full-page snapping or layout changes.
  function bindShowcaseScrollMotion() {
    const frames = document.querySelectorAll(".kgh-showcase-frame");
    if (!frames.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let scheduled = false;
    const update = () => {
      const viewport = window.innerHeight || 1;
      frames.forEach(frame => {
        const rect = frame.getBoundingClientRect();
        const progress = (rect.top + rect.height / 2 - viewport / 2) / viewport;
        const image = frame.querySelector(".kgh-showcase-image");
        if (image) image.style.transform = `scale(1.045) translateY(${Math.max(-10, Math.min(10, progress * -7))}px)`;
      });
      scheduled = false;
    };
    window.addEventListener("scroll", () => {
      if (!scheduled) {
        scheduled = true;
        window.requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  async function loadPublishedContent() {
    // Load each public content feed independently: a failure in (for example)
    // careers must not prevent the hero/about showcases or appointment list loading.
    const endpoints = [
      ["departments", "/api/public/departments"],
      ["doctors", "/api/public/doctors"],
      ["leadership", "/api/public/leadership"],
      ["facilities", "/api/public/facilities"],
      ["articles", "/api/public/articles"],
      ["careers", "/api/public/careers"]
    ];
    const results = await Promise.allSettled(endpoints.map(async ([, url]) => {
      const response = await fetch(url, { credentials: "same-origin" });
      if (!response.ok) throw new Error(`Content request failed (${response.status})`);
      return response.json();
    }));
    const content = {};
    endpoints.forEach(([key], index) => {
      content[key] = results[index].status === "fulfilled" && results[index].value?.success
        ? results[index].value.data
        : (key === "settings" ? {} : []);
    });
    const { departments = [], doctors = [], leadership = [], facilities = [], articles = [], careers = [] } = content;

    // Homepage image showcases use only records explicitly published in Admin.
    // Existing page layout remains intact; the two current image slots are enhanced in place.
    setupHomepageImageShowcases(doctors, facilities);
    bindShowcaseScrollMotion();

      if (departments.length) {
        const select = document.getElementById("appointmentDepartment");
        if (select) {
          const previous = select.value;
          select.innerHTML = '<option value="">Select department</option>' + departments.map(d =>
            `<option value="${escapeHTML(d.name)}">${escapeHTML(d.name)}</option>`
          ).join("") + '<option value="Other">Other / Not sure</option>';
          if ([...select.options].some(o => o.value === previous)) select.value = previous;
        }
        const serviceGrid = document.querySelector("#services .grid-3");
        if (serviceGrid) serviceGrid.innerHTML = departments.map(d => {
          const icon = /^[a-z0-9- ]{1,80}$/i.test(d.icon || "") ? d.icon : "fa-stethoscope";
          return `<article class="card"><div class="service-icon"><i class="fa-solid ${escapeHTML(icon)}"></i></div><h3>${escapeHTML(d.name)}</h3><p>${escapeHTML(d.description || "Contact the hospital to confirm current availability and consultation details.")}</p><a href="/doctors.html?department=${encodeURIComponent(d.name)}" class="text-link">View Department Doctors <i class="fa-solid fa-arrow-right"></i></a></article>`;
        }).join("");
      }

      // Leadership: static cards remain visible if the database feed is unavailable.
      if (leadership.length) {
        const grid = document.getElementById("leadershipGrid");
        if (grid) {
          grid.innerHTML = leadership.map(person => {
            const fallback = kghLeadershipDefaults[String(person.full_name || "").trim().toLowerCase()] || {};
            const photo = person.photo_url || fallback.photo || "/assets/doctor-placeholder.svg";
            return `
            <article class="kgh-leader-card">
              <div class="kgh-leader-photo">
                <img src="${escapeHTML(photo)}" alt="${escapeHTML(person.full_name)}" loading="lazy" onerror="this.onerror=null;this.src='/assets/doctor-placeholder.svg'">
              </div>
              <div class="kgh-leader-content">
                <span class="kgh-leader-role">${escapeHTML(person.designation || fallback.designation || "Hospital Leadership")}</span>
                <h3>${escapeHTML(person.full_name)}</h3>
                <p>${escapeHTML(person.message || kghLeadershipMessages[String(person.full_name || "").trim().toLowerCase()] || "")}</p>
              </div>
            </article>`;
          }).join("");
        }
      }

      // Doctor directory: display every published doctor in a department group.
      const doctorGrid = document.getElementById("doctorDirectoryGrid");
      if (doctorGrid) {
        const search = document.getElementById("doctorSearch");
        const departmentFilter = document.getElementById("doctorDepartmentFilter");
        const departmentFallbacks = [
          { match: /samita\s+(?:kumari\s+)?pallo/i, department: "Gynaecology" },
          { match: /jyoti\s+(?:prakash\s+)?pashiari/i, department: "Orthopaedics" },
          { match: /\banshuman\b/i, department: "Orthopaedics" },
          { match: /\bashish\b/i, department: "Oral & Maxillofacial Surgery" }
        ];
        const normaliseDepartment = value => String(value || "").toLowerCase()
          .replace(/orthopedics/g, "orthopaedics")
          .replace(/gynecology/g, "gynaecology")
          .replace(/[^a-z0-9]+/g, "");
        const canonicalDepartment = value => {
          const normalised = normaliseDepartment(value);
          if (normalised === "gynaecology") return "Gynaecology";
          if (normalised === "orthopaedics") return "Orthopaedics";
          if (normalised === "oralmaxillofacialsurgery") return "Oral & Maxillofacial Surgery";
          return String(value || "").trim();
        };
        const doctorDepartment = doctor => {
          const assigned = String(doctor.department_name || "").trim();
          if (assigned) return canonicalDepartment(assigned);
          const name = String(doctor.full_name || "").trim();
          const fallback = departmentFallbacks.find(item => item.match.test(name));
          return fallback ? fallback.department : "Department not assigned";
        };
        const departmentsInDoctors = [...new Set(doctors.map(doctorDepartment))]
          .sort((a, b) => a.localeCompare(b));
        const requestedDepartment = new URLSearchParams(window.location.search).get("department");
        if (departmentFilter) {
          const previous = departmentFilter.value;
          departmentFilter.innerHTML = `<option value="">All departments</option>` +
            departmentsInDoctors.map(name => `<option value="${escapeHTML(name)}">${escapeHTML(name)}</option>`).join("");
          const requestedMatch = departmentsInDoctors.find(name =>
            normaliseDepartment(name) === normaliseDepartment(requestedDepartment)
          );
          if (requestedMatch) departmentFilter.value = requestedMatch;
          else if (departmentsInDoctors.includes(previous)) departmentFilter.value = previous;
        }

        const preferredDoctor = document.getElementById("doctorName");
        if (preferredDoctor) {
          const previousDoctor = preferredDoctor.value;
          preferredDoctor.innerHTML = `<option value="">Any available doctor / Not sure</option>` +
            doctors.map(d => `<option value="${escapeHTML(d.full_name)}">${escapeHTML(d.full_name)}${d.specialty ? ` â€” ${escapeHTML(d.specialty)}` : ""}</option>`).join("");
          const requestedDoctor = new URLSearchParams(window.location.search).get("doctor");
          if (requestedDoctor && doctors.some(d => d.full_name === requestedDoctor)) {
            preferredDoctor.value = requestedDoctor;
          } else if (doctors.some(d => d.full_name === previousDoctor)) {
            preferredDoctor.value = previousDoctor;
          }
        }

        const renderDoctorCard = d => {
          const schedule = d.consultation_schedule || d.weekly_schedule || "";
          const onLeave = Number(d.is_on_leave_today) === 1 || d.is_on_leave_today === true;
          return `<article class="doctor-dynamic-card">
            <img src="${escapeHTML(kghDoctorPhoto(d))}" alt="${escapeHTML(d.full_name)}" loading="lazy" data-kgh-doctor-image>
            <div class="doctor-dynamic-content">
              <span class="doctor-availability ${onLeave ? "is-away" : ""}">${onLeave ? "On leave today" : "Profile published"}</span>
              <h3>${escapeHTML(d.full_name)}</h3>
              <p class="doctor-specialty">${escapeHTML(d.specialty || "Consultant")}</p>
              <p>${escapeHTML(doctorDepartment(d))}</p>
              ${d.qualifications ? `<p><strong>Qualifications:</strong> ${escapeHTML(d.qualifications)}</p>` : ""}
              ${schedule ? `<p><strong>Consultation:</strong> ${escapeHTML(schedule)}</p>` : `<p>Contact reception to confirm consultation timings.</p>`}
              ${d.bio ? `<p>${escapeHTML(d.bio)}</p>` : ""}
              <a href="/?doctor=${encodeURIComponent(d.full_name)}#appointment" class="text-link" data-doctor-name="${escapeHTML(d.full_name)}">Request Appointment <i class="fa-solid fa-arrow-right"></i></a>
            </div>
          </article>`;
        };

        const renderDoctors = () => {
          const term = (search?.value || "").trim().toLowerCase();
          const selectedDepartment = departmentFilter?.value || "";
          const visible = doctors.filter(d => {
            const department = doctorDepartment(d);
            const haystack = [d.full_name, d.specialty, d.qualifications, department].join(" ").toLowerCase();
            return (!term || haystack.includes(term)) &&
              (!selectedDepartment || department === selectedDepartment);
          });
          if (!visible.length) {
            doctorGrid.innerHTML = `<p class="kgh-directory-empty">${doctors.length ? "No doctors match this search or department. Try another selection." : "Doctor profiles will be published here. Please contact reception for current specialist availability."}</p>`;
            return;
          }

          const groups = new Map();
          visible.forEach(doctor => {
            const department = doctorDepartment(doctor);
            if (!groups.has(department)) groups.set(department, []);
            groups.get(department).push(doctor);
          });
          doctorGrid.innerHTML = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([department, items]) => `
            <section class="doctor-department-group" aria-label="${escapeHTML(department)} doctors">
              <header class="doctor-department-heading">
                <div><span class="section-kicker">SPECIALISTS</span><h2>${escapeHTML(department)}</h2></div>
                <span class="doctor-department-count">${items.length} ${items.length === 1 ? "doctor" : "doctors"}</span>
              </header>
              <div class="doctor-department-cards">${items.map(renderDoctorCard).join("")}</div>
            </section>`).join("");

          doctorGrid.querySelectorAll("img[data-kgh-doctor-image]").forEach(image => {
            image.addEventListener("error", () => {
              if (image.dataset.fallbackApplied === "true") {
                image.hidden = true;
                return;
              }
              image.dataset.fallbackApplied = "true";
              image.src = "/assets/doctor-placeholder.svg";
            });
          });
        };
        search?.addEventListener("input", renderDoctors);
        departmentFilter?.addEventListener("change", renderDoctors);
        renderDoctors();
      }
      if (facilities.length) {
        const grid = document.querySelector("#facilities .facility-grid");
        if (grid) {
          grid.insertAdjacentHTML("beforeend", facilities.map(f => `<article class="facility-card">
            ${f.image_url ? `<img src="${escapeHTML(f.image_url)}" alt="${escapeHTML(f.title)}" loading="lazy">` : ""}
            <div><h3>${escapeHTML(f.title)}</h3><p>${escapeHTML(f.description || "Contact the hospital for details.")}</p></div></article>`).join(""));
        }
      }

      if (articles.length) {
        const placeholder = document.querySelector("#health-articles .article-placeholder");
        if (placeholder) placeholder.outerHTML = `<div class="published-articles">${articles.map(a => `<article class="published-article"><h3>${escapeHTML(a.title)}</h3><p>${escapeHTML(a.summary || "")}</p>
          ${a.reviewer_name ? `<p class="kgh-article-review">Medically reviewed by ${escapeHTML(a.reviewer_name)}${a.reviewed_at ? ` · ${escapeHTML(String(a.reviewed_at).slice(0,10))}` : ""}</p>` : ""}
          ${a.author_name ? `<p class="kgh-article-review">By ${escapeHTML(a.author_name)}</p>` : ""}
          ${a.body ? `<div class="published-article-body" style="white-space:pre-wrap;line-height:1.8">${escapeHTML(a.body)}</div>` : ""}</article>`).join("")}</div>`;
      }

      if (careers.length) {
        const layout = document.querySelector("#careers .careers-layout");
        if (layout) {
          let list = layout.querySelector(".published-careers");
          if (!list) { list = document.createElement("div"); list.className = "published-careers"; layout.appendChild(list); }
          list.innerHTML = `<h3>Published Vacancies</h3>` + careers.map(j => `<article class="published-job"><h4>${escapeHTML(j.title)}</h4>
            <p>${escapeHTML([j.department,j.employment_type,j.location].filter(Boolean).join(" · "))}</p>
            ${j.description ? `<p>${escapeHTML(j.description)}</p>` : ""}
            ${j.qualifications ? `<p><strong>Qualifications:</strong> ${escapeHTML(j.qualifications)}</p>` : ""}
            ${j.experience ? `<p><strong>Experience:</strong> ${escapeHTML(j.experience)}</p>` : ""}
            ${j.application_deadline ? `<p><strong>Apply by:</strong> ${escapeHTML(String(j.application_deadline).slice(0,10))}</p>` : ""}
            ${j.application_email ? `<a class="text-link" href="mailto:${encodeURIComponent(j.application_email)}?subject=${encodeURIComponent("Application: " + j.title)}">Apply by email</a>` : ""}</article>`).join("");
        }
      }
    // Static fallback content remains visible if an individual feed is temporarily unavailable.
    const failedFeeds = results.filter(result => result.status === "rejected").length;
    if (failedFeeds) console.warn(`${failedFeeds} public content feed(s) could not be refreshed.`);
  }

  loadPublishedContent().catch(() => {
    // Keep the existing static homepage and form functionality available on API failure.
    setupHomepageImageShowcases([], []);
    bindShowcaseScrollMotion();
    console.warn("Published website content could not be refreshed.");
  });

});
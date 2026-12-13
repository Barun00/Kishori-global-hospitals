/* Kishori Global Hospital — administrator console (Node/MySQL API) */
document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const API = "/api";
  const $ = (id) => document.getElementById(id);
  const loginSection = $("loginSection");
  const dashboard = $("dashboard");
  const loginForm = $("adminLoginForm");
  const loginStatus = $("loginStatus");
  const dashboardStatus = $("dashboardStatus");
  let currentAdmin = null;
  let editingId = null;
  let contentLoaded = false;
  let scheduleDoctors = [];
  let departmentOptions = [];

  const appointmentStates = ["pending", "confirmed", "rescheduled", "completed", "cancelled"];
  const enquiryStates = ["new", "in_progress", "resolved", "archived"];
  const contentConfig = {
    departments: { label:"Department", fields:[
      ["name","Name","text",true],["slug","Slug","text",true],["description","Description","textarea"],["icon","Icon / CSS class","text"],["is_published","Published","checkbox"],["sort_order","Sort order","number"]], summary:["name","slug"] },
    leadership: { label:"Leadership profile", fields:[
      ["full_name","Full name","text",true],["designation","Designation","text",true],["message","Leadership message","textarea"],["photo_url","Photo URL","url"],["is_published","Published","checkbox"],["sort_order","Sort order","number"]], summary:["full_name","designation"] },
    doctors: { label:"Doctor", fields:[
      ["full_name","Full name","text",true],["specialty","Specialty","text"],["department_id","Department UUID","text"],["qualifications","Qualifications","textarea"],["registration_number","Registration number","text"],["bio","Biography","textarea"],["consultation_schedule","Consultation schedule","textarea"],["phone","Phone","text"],["photo_url","Photo URL","url"],["is_published","Published","checkbox"],["sort_order","Sort order","number"]], summary:["full_name","specialty"] },
    facilities: { label:"Facility", fields:[
      ["title","Title","text",true],["description","Description","textarea"],["image_url","Image URL","url"],["is_published","Published","checkbox"],["sort_order","Sort order","number"]], summary:["title","description"] },
    articles: { label:"Health article", fields:[
      ["title","Title","text",true],["slug","Slug","text",true],["summary","Summary","textarea"],["body","Article body","textarea"],["author_name","Author","text"],["reviewer_name","Medical reviewer","text"],["reviewed_at","Reviewed at","datetime-local"],["published_at","Published at","datetime-local"],["is_published","Published","checkbox"],["sort_order","Sort order","number"]], summary:["title","slug"] },
    careers: { label:"Career opening", fields:[
      ["title","Job title","text",true],["department","Department","text"],["employment_type","Employment type","text"],["location","Location","text",true],["description","Description","textarea"],["qualifications","Qualifications","textarea"],["experience","Experience","textarea"],["responsibilities","Responsibilities","textarea"],["application_deadline","Application deadline","date"],["application_email","Application email","email"],["is_active","Active","checkbox"],["sort_order","Sort order","number"]], summary:["title","department"] }
  };

  async function api(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      method: options.method || "GET",
      credentials: "same-origin",
      headers: { ...(options.body ? {"Content-Type":"application/json"} : {}), ...(options.headers || {}) },
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const result = await response.json().catch(() => ({success:false,message:"Invalid server response"}));
    if (response.status === 401) {
      currentAdmin = null; showLogin();
      message(loginStatus, "Your session has expired. Please sign in again.", "error");
    }
    if (!response.ok || result.success === false) throw new Error(result.message || `Request failed (${response.status})`);
    return result;
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  }
  function message(el, text, type="") {
    if (!el) return;
    el.textContent = text;
    el.classList.remove("kadmin-error","kadmin-success");
    if (type === "error") el.classList.add("kadmin-error");
    if (type === "success") el.classList.add("kadmin-success");
  }
  function dateText(value) {
    if (!value) return "—";
    const raw = String(value); const d = new Date(raw.length === 10 ? `${raw}T00:00:00` : raw);
    return Number.isNaN(d.getTime()) ? raw : d.toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"});
  }
  function dateTimeText(value) {
    if (!value) return "—";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString("en-IN",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
  }
  function options(values, current) {
    return values.map(v => `<option value="${esc(v)}" ${String(v)===String(current)?"selected":""}>${esc(String(v).replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase()))}</option>`).join("");
  }
  function showLogin() { loginSection.hidden = false; dashboard.hidden = true; }
  function showDashboard(user) {
    currentAdmin = user; loginSection.hidden = true; dashboard.hidden = false;
    $("signedInEmail").textContent = `${user.full_name || "Administrator"} · ${user.email || ""} · ${user.role || ""}`;
    const role = user.role || "";
    const allowedTabs = role === "super_admin"
      ? ["appointments", "messages", "content", "schedules", "admins", "settings", "audit"]
      : role === "content_manager"
        ? ["content", "schedules", "settings"]
        : role === "reception"
          ? ["appointments", "messages"]
          : [];
    document.querySelectorAll(".kadmin-tab").forEach(tab => {
      tab.hidden = !allowedTabs.includes(tab.dataset.tab);
    });
    const firstTab = allowedTabs[0];
    if (firstTab) activateTab(firstTab);
  }

  async function loadStats() {
    const {data={}} = await api("/admin/dashboard");
    $("totalAppointments").textContent = data.totalAppointments ?? "—";
    $("pendingAppointments").textContent = data.pendingAppointments ?? "—";
    $("newMessages").textContent = data.newEnquiries ?? "—";
  }

  async function loadAppointments() {
    const tbody = $("appointmentsTable"); tbody.innerHTML = `<tr><td colspan="7">Loading…</td></tr>`;
    try {
      const {data=[]} = await api("/admin/appointments");
      if (!data.length) { tbody.innerHTML = `<tr><td colspan="7">No appointment requests received yet.</td></tr>`; return; }
      tbody.innerHTML = data.map(r => `<tr>
        <td><strong>${esc(r.patient_name)}</strong><br><span class="kadmin-muted">${esc(dateTimeText(r.created_at))}</span>${r.visit_reason?`<br><span class="kadmin-muted">Reason: ${esc(r.visit_reason)}</span>`:""}</td>
        <td><a href="tel:${esc(r.phone)}">${esc(r.phone)}</a></td>
        <td>${esc(r.department)}${r.preferred_doctor?`<br><span class="kadmin-muted">${esc(r.preferred_doctor)}</span>`:""}</td>
        <td>${esc(dateText(r.preferred_date))}<br>${esc(r.preferred_time||"Flexible")}</td>
        <td><select class="record-status">${options(appointmentStates,r.status)}</select></td>
        <td><textarea class="record-notes" maxlength="2000">${esc(r.admin_notes)}</textarea></td>
        <td><button class="kadmin-button save-appointment" data-id="${esc(r.id)}" type="button">Save</button></td></tr>`).join("");
    } catch(e) { tbody.innerHTML = `<tr><td colspan="7">${esc(e.message)}</td></tr>`; throw e; }
  }
  async function loadMessages() {
    const tbody = $("messagesTable"); tbody.innerHTML = `<tr><td colspan="7">Loading…</td></tr>`;
    try {
      const {data=[]} = await api("/admin/enquiries");
      if (!data.length) { tbody.innerHTML = `<tr><td colspan="7">No contact enquiries received yet.</td></tr>`; return; }
      tbody.innerHTML = data.map(r => `<tr>
        <td><strong>${esc(r.name)}</strong><br><span class="kadmin-muted">${esc(dateTimeText(r.created_at))}</span></td>
        <td><a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>${r.email?`<br>${esc(r.email)}`:""}</td>
        <td>${esc(r.category)}</td><td>${esc(r.message)}</td>
        <td><select class="record-status">${options(enquiryStates,r.status)}</select></td>
        <td><textarea class="record-notes" maxlength="2000">${esc(r.admin_notes)}</textarea></td>
        <td><button class="kadmin-button save-message" data-id="${esc(r.id)}" type="button">Save</button></td></tr>`).join("");
    } catch(e) { tbody.innerHTML = `<tr><td colspan="7">${esc(e.message)}</td></tr>`; throw e; }
  }

  async function refreshAll() {
    message(dashboardStatus,"Refreshing dashboard…");
    const tasks = [loadStats()];
    if (["super_admin", "reception"].includes(currentAdmin?.role)) {
      tasks.push(loadAppointments(), loadMessages());
    }
    const results = await Promise.allSettled(tasks);
    const failed = results.filter(x=>x.status==="rejected");
    message(dashboardStatus, failed.length ? "Some dashboard sections could not be loaded. Check the affected panel." : "Dashboard is up to date.", failed.length?"error":"success");
  }

  // Generic content management for departments, doctors, facilities, articles and careers.
  function renderContentFields(record={}) {
    const resource = $("contentResource").value; const config = contentConfig[resource];
    $("contentFields").innerHTML = config.fields.map(([key,label,type,required]) => {
      if (type === "checkbox") { const checked = record[key] ?? (key === "is_active"); return `<div class="kadmin-field kadmin-toggle-field"><label><input name="${key}" type="checkbox" ${checked ? "checked" : ""}> ${label}</label></div>`; }
      const value = record[key] ?? "";
      const safeValue = type === "datetime-local" && value ? String(value).replace(" ","T").slice(0,16) : value;
      let control;
      if (resource === "doctors" && key === "department_id") {
        const selected = String(value || "");
        const known = departmentOptions.some(d => String(d.id) === selected);
        const extra = selected && !known ? `<option value="${esc(selected)}" selected>Existing department (${esc(selected)})</option>` : "";
        control = `<select name="department_id"><option value="">Select department</option>${extra}${departmentOptions.map(d => `<option value="${esc(d.id)}" ${String(d.id)===selected?"selected":""}>${esc(d.name)}</option>`).join("")}</select><small class="kadmin-help">Choose a department from the hospital directory. Add departments first if the list is empty.</small>`;
      } else if (type === "textarea") {
        control = `<textarea name="${key}" rows="3" ${required?"required":""}>${esc(safeValue)}</textarea>`;
      } else {
        control = `<input name="${key}" type="${type}" value="${esc(safeValue)}" ${required?"required":""}>`;
      }
      return `<div class="kadmin-field"><label>${label}</label>${control}</div>`;
    }).join("");
    $("contentFormTitle").textContent = editingId ? `Edit ${config.label}` : `Add ${config.label}`;
  }
  async function loadDepartmentOptions() {
    const {data=[]} = await api("/admin/departments");
    departmentOptions = data;
  }
  function clearContentForm() { editingId=null; $("contentForm").reset(); renderContentFields(); message($("contentFormStatus"),""); }
  async function loadContent() {
    const resource=$("contentResource").value; const tbody=$("contentTable");
    tbody.innerHTML=`<tr><td colspan="4">Loading…</td></tr>`;
    try {
      const {data=[]}=await api(`/admin/${resource}`); const cfg=contentConfig[resource];
      if (!data.length) { tbody.innerHTML=`<tr><td colspan="4">No records yet.</td></tr>`; return; }
      tbody.innerHTML=data.map(r=>{
        const title=cfg.summary.map(k=>r[k]).filter(Boolean).join(" · ") || r.id;
        const active=resource==="careers" ? !!r.is_active : !!r.is_published;
        return `<tr><td><strong>${esc(title)}</strong><br><span class="kadmin-muted">${esc(r.id)}</span></td><td>${active?"Active / Published":"Inactive / Draft"}</td><td>${esc(dateTimeText(r.updated_at||r.created_at))}</td><td><button class="kadmin-button edit-content" data-id="${esc(r.id)}" type="button">Edit</button> <button class="kadmin-button secondary delete-content" data-id="${esc(r.id)}" type="button">Delete</button></td></tr>`;
      }).join("");
      tbody._records=data;
    } catch(e) { tbody.innerHTML=`<tr><td colspan="4">${esc(e.message)}</td></tr>`; }
  }
  function contentPayload(form) {
    const resource=$("contentResource").value; const data={};
    for (const [key,,type] of contentConfig[resource].fields) {
      const el=form.elements.namedItem(key); if (!el) continue;
      if (type==="checkbox") data[key]=el.checked;
      else if (type==="number") data[key]=el.value===""?0:Number(el.value);
      else if (type === "datetime-local") data[key]=el.value ? `${el.value.replace("T"," ")}:00` : null;
      else data[key]=el.value.trim()===""?null:el.value.trim();
    }
    return data;
  }

  // Doctor schedule and leave management.
  async function loadScheduleDoctors() {
    const {data=[]}=await api("/admin/doctors"); scheduleDoctors=data;
    $("scheduleDoctor").innerHTML=`<option value="">Select doctor</option>`+data.map(d=>`<option value="${esc(d.id)}">${esc(d.full_name)}</option>`).join("");
  }
  async function loadDoctorSchedule() {
    const id=$("scheduleDoctor").value;
    if (!id) { $("scheduleTable").innerHTML=""; $("leaveTable").innerHTML=""; return; }
    const [schedules,leaves]=await Promise.all([api(`/admin/doctors/${id}/schedules`),api(`/admin/doctors/${id}/leaves`)]);
    const days=["","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
    $("scheduleTable").innerHTML=(schedules.data||[]).map(s=>`<tr><td>${days[Number(s.day_of_week)]||s.day_of_week}</td><td>${esc(String(s.start_time).slice(0,5))}–${esc(String(s.end_time).slice(0,5))}</td><td>${esc(s.slot_duration_minutes)} min</td><td><button class="kadmin-button secondary delete-schedule" data-id="${esc(s.id)}" type="button">Delete</button></td></tr>`).join("")||`<tr><td colspan="4">No schedules.</td></tr>`;
    $("leaveTable").innerHTML=(leaves.data||[]).map(l=>`<tr><td>${esc(dateText(l.start_date))} – ${esc(dateText(l.end_date))}</td><td>${esc(l.reason)}</td><td><button class="kadmin-button secondary delete-leave" data-id="${esc(l.id)}" type="button">Delete</button></td></tr>`).join("")||`<tr><td colspan="3">No leave entries.</td></tr>`;
  }

  async function loadAdmins() {
    const [admins,roles]=await Promise.all([api("/admin/admins"),api("/admin/roles")]);
    const roleOptions=roles.data||[];
    $("newAdminRole").innerHTML=roleOptions.map(r=>`<option value="${esc(r.id)}">${esc(r.role_name)}</option>`).join("");
    $("adminsTable").innerHTML=(admins.data||[]).map(a=>`<tr>
      <td><strong>${esc(a.full_name)}</strong><br>${esc(a.email)}</td>
      <td><select class="admin-role" data-id="${esc(a.id)}">${roleOptions.map(r=>`<option value="${esc(r.id)}" ${Number(r.id)===Number(a.role_id)?"selected":""}>${esc(r.role_name)}</option>`).join("")}</select></td>
      <td>${a.is_active?"Active":"Inactive"}</td><td>${esc(dateTimeText(a.last_login_at))}</td>
      <td><button class="kadmin-button save-admin-role" data-id="${esc(a.id)}" type="button">Save role</button> <button class="kadmin-button secondary toggle-admin" data-id="${esc(a.id)}" data-active="${a.is_active?"1":"0"}" type="button">${a.is_active?"Deactivate":"Activate"}</button> <button class="kadmin-button reset-admin-password" data-id="${esc(a.id)}" type="button">Reset password</button></td></tr>`).join("")||`<tr><td colspan="5">No administrator accounts.</td></tr>`;
  }
  async function loadSettings() {
    const {data=[]}=await api("/admin/settings");
    const settings={}; data.forEach(x=>{settings[x.setting_key]=x.setting_value??"";});
    $("settingsJson").value=JSON.stringify(settings,null,2);
  }
  async function loadAudit() {
    const {data=[]}=await api("/admin/audit-logs");
    $("auditTable").innerHTML=data.map(x=>`<tr><td>${esc(dateTimeText(x.created_at))}</td><td>${esc(x.full_name||x.email||"System")}</td><td>${esc(x.action)}</td><td>${esc(x.entity_type)} ${esc(x.entity_id||"")}</td><td>${esc(typeof x.details==="string"?x.details:JSON.stringify(x.details||{}))}</td></tr>`).join("")||`<tr><td colspan="5">No audit events.</td></tr>`;
  }

  async function activateTab(tab) {
    document.querySelectorAll(".kadmin-tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
    ["appointments","messages","content","schedules","admins","settings","audit"].forEach(name=>{
      const panel=$(name+"Panel"); if(panel) panel.hidden=name!==tab;
    });
    message(dashboardStatus,"");
    try {
      if(tab==="appointments") await loadAppointments();
      if(tab==="messages") await loadMessages();
      if(tab==="content") { await loadDepartmentOptions(); if(!contentLoaded) renderContentFields(); await loadContent(); contentLoaded=true; }
      if(tab==="schedules") { if(!scheduleDoctors.length) await loadScheduleDoctors(); await loadDoctorSchedule(); }
      if(tab==="admins") await loadAdmins();
      if(tab==="settings") await loadSettings();
      if(tab==="audit") await loadAudit();
    } catch(e) { message(dashboardStatus,e.message||"Could not load this section.","error"); }
  }

  // Login and session restoration.
  loginForm.addEventListener("submit",async event=>{
    event.preventDefault(); message(loginStatus,""); const button=$("loginButton"); button.disabled=true; button.textContent="Signing in…";
    try {
      const result=await api("/auth/login",{method:"POST",body:{email:$("adminEmail").value.trim(),password:$("adminPassword").value}});
      if(!result.admin) throw new Error("Login response did not contain an administrator");
      $("adminPassword").value=""; showDashboard(result.admin); await refreshAll();
    } catch(e) { message(loginStatus,e.message||"Sign-in failed.","error"); }
    finally { button.disabled=false; button.innerHTML='<i class="fa-solid fa-lock"></i> Sign In'; }
  });
  async function init() {
    showLogin();
    try { const result=await api("/auth/me"); if(!result.admin) throw new Error("No session"); showDashboard(result.admin); await refreshAll(); }
    catch(e) { currentAdmin=null; showLogin(); }
  }

  // Appointment / enquiry delegated save actions.
  $("appointmentsTable").addEventListener("click",async e=>{
    const b=e.target.closest(".save-appointment"); if(!b)return; const row=b.closest("tr"); b.disabled=true;
    try { await api(`/admin/appointments/${encodeURIComponent(b.dataset.id)}`,{method:"PATCH",body:{status:row.querySelector(".record-status").value,admin_notes:row.querySelector(".record-notes").value.trim()}}); message(dashboardStatus,"Appointment updated.","success"); await loadStats(); }
    catch(err){message(dashboardStatus,err.message,"error");} finally{b.disabled=false;}
  });
  $("messagesTable").addEventListener("click",async e=>{
    const b=e.target.closest(".save-message"); if(!b)return; const row=b.closest("tr"); b.disabled=true;
    try { await api(`/admin/enquiries/${encodeURIComponent(b.dataset.id)}`,{method:"PATCH",body:{status:row.querySelector(".record-status").value,admin_notes:row.querySelector(".record-notes").value.trim()}}); message(dashboardStatus,"Enquiry updated.","success"); await loadStats(); }
    catch(err){message(dashboardStatus,err.message,"error");} finally{b.disabled=false;}
  });

  // Content forms and actions.
  $("contentResource").addEventListener("change",async()=>{clearContentForm();if($("contentResource").value==="doctors") await loadDepartmentOptions().catch(e=>message($("contentFormStatus"),e.message,"error"));loadContent();});
  $("contentCancel").addEventListener("click",clearContentForm);
  $("contentReload").addEventListener("click",loadContent);
  $("contentForm").addEventListener("submit",async e=>{
    e.preventDefault(); const resource=$("contentResource").value; const body=contentPayload(e.currentTarget); const url=editingId?`/admin/${resource}/${editingId}`:`/admin/${resource}`;
    try { await api(url,{method:editingId?"PATCH":"POST",body}); message($("contentFormStatus"),"Record saved.","success"); clearContentForm(); await loadContent(); }
    catch(err){message($("contentFormStatus"),err.message,"error");}
  });
  $("contentTable").addEventListener("click",async e=>{
    const edit=e.target.closest(".edit-content"); const del=e.target.closest(".delete-content"); const records=$("contentTable")._records||[];
    if(edit){const record=records.find(x=>x.id===edit.dataset.id);if(record){editingId=record.id;renderContentFields(record);message($("contentFormStatus"),"Editing selected record.");$("contentForm").scrollIntoView({behavior:"smooth",block:"start"});}}
    if(del && confirm("Delete this record? This may fail if other records depend on it.")){try{await api(`/admin/${$("contentResource").value}/${del.dataset.id}`,{method:"DELETE"});await loadContent();message(dashboardStatus,"Record deleted.","success");}catch(err){message(dashboardStatus,err.message,"error");}}
  });

  // Schedules and leave forms.
  $("scheduleDoctor").addEventListener("change",()=>loadDoctorSchedule().catch(e=>message(dashboardStatus,e.message,"error")));
  $("scheduleForm").addEventListener("submit",async e=>{
    e.preventDefault(); const id=$("scheduleDoctor").value; if(!id){message(dashboardStatus,"Select a doctor first.","error");return;}
    const f=e.currentTarget; const body={day_of_week:Number(f.elements.day_of_week.value),start_time:f.elements.start_time.value,end_time:f.elements.end_time.value,slot_duration_minutes:Number(f.elements.slot_duration_minutes.value),is_available:true};
    try{await api(`/admin/doctors/${id}/schedules`,{method:"POST",body});f.reset();f.elements.slot_duration_minutes.value=15;await loadDoctorSchedule();message(dashboardStatus,"Schedule added.","success");}catch(err){message(dashboardStatus,err.message,"error");}
  });
  $("leaveForm").addEventListener("submit",async e=>{
    e.preventDefault(); const id=$("scheduleDoctor").value; if(!id){message(dashboardStatus,"Select a doctor first.","error");return;}
    const f=e.currentTarget;const body={start_date:f.elements.start_date.value,end_date:f.elements.end_date.value,reason:f.elements.reason.value.trim()};
    try{await api(`/admin/doctors/${id}/leaves`,{method:"POST",body});f.reset();await loadDoctorSchedule();message(dashboardStatus,"Leave added.","success");}catch(err){message(dashboardStatus,err.message,"error");}
  });
  $("scheduleTable").addEventListener("click",async e=>{const b=e.target.closest(".delete-schedule");if(!b||!confirm("Delete this schedule?"))return;try{await api(`/admin/schedules/${b.dataset.id}`,{method:"DELETE"});await loadDoctorSchedule();}catch(err){message(dashboardStatus,err.message,"error");}});
  $("leaveTable").addEventListener("click",async e=>{const b=e.target.closest(".delete-leave");if(!b||!confirm("Delete this leave entry?"))return;try{await api(`/admin/leaves/${b.dataset.id}`,{method:"DELETE"});await loadDoctorSchedule();}catch(err){message(dashboardStatus,err.message,"error");}});

  // Administrator account management.
  $("adminCreateForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;const body={full_name:f.elements.full_name.value.trim(),email:f.elements.email.value.trim(),password:f.elements.password.value,role_id:Number(f.elements.role_id.value)};try{await api("/admin/admins",{method:"POST",body});f.reset();message($("adminFormStatus"),"Administrator created.","success");await loadAdmins();}catch(err){message($("adminFormStatus"),err.message,"error");}});
  $("adminsTable").addEventListener("click",async e=>{
    const role=e.target.closest(".save-admin-role"),toggle=e.target.closest(".toggle-admin"),reset=e.target.closest(".reset-admin-password");
    try{
      if(role){const select=$("adminsTable").querySelector(`.admin-role[data-id="${CSS.escape(role.dataset.id)}"]`);await api(`/admin/admins/${role.dataset.id}`,{method:"PATCH",body:{role_id:Number(select.value)}});message(dashboardStatus,"Administrator role updated.","success");}
      if(toggle){await api(`/admin/admins/${toggle.dataset.id}/status`,{method:"PATCH",body:{is_active:toggle.dataset.active!=="1"}});message(dashboardStatus,"Administrator status updated.","success");}
      if(reset){const password=prompt("Enter a new password (minimum 12 characters). It will not be displayed again:");if(password===null)return;if(password.length<12)throw new Error("Password must contain at least 12 characters.");await api(`/admin/admins/${reset.dataset.id}/password`,{method:"PATCH",body:{password}});message(dashboardStatus,"Administrator password updated.","success");}
      await loadAdmins();
    }catch(err){message(dashboardStatus,err.message,"error");}
  });

  // Settings and audit log.
  $("settingsForm").addEventListener("submit",async e=>{e.preventDefault();try{const parsed=JSON.parse($("settingsJson").value);if(!parsed||Array.isArray(parsed)||typeof parsed!=="object")throw new Error("Settings must be a JSON object.");const settings={};for(const [k,v] of Object.entries(parsed)){if(typeof v!=="string")throw new Error(`Setting ${k} must have a string value.`);settings[k]=v;}await api("/admin/settings",{method:"PUT",body:{settings}});message($("settingsStatus"),"Settings saved.","success");}catch(err){message($("settingsStatus"),err.message,"error");}});

  // Navigation and global actions.
  document.querySelectorAll(".kadmin-tab").forEach(b=>b.addEventListener("click",()=>activateTab(b.dataset.tab)));
  $("refreshButton").addEventListener("click",refreshAll);
  $("logoutButton").addEventListener("click",async()=>{const b=$("logoutButton");b.disabled=true;try{await api("/auth/logout",{method:"POST"});}catch(e){console.error("Logout:",e.message);}finally{currentAdmin=null;showLogin();message(loginStatus,"You have been signed out.","success");b.disabled=false;}});

  init();
});

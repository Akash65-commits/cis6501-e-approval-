const STORE_KEY = "cis6501_eapproval_requests_v1";
const OUTBOX_KEY = "cis6501_eapproval_outbox_v1";
const $ = (id) => document.getElementById(id);
const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; } };
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const stamp = () => new Date().toLocaleString();
const makeId = () => "REQ-" + Date.now().toString(36).toUpperCase();
function statusOf(req) {
  if (req.declined) return "declined";
  if (req.stages.every(s => s.reviewers.every(r => r.decision === "approved"))) return "completed";
  return "in_progress";
}
function log(req, action, detail) { req.audit.unshift({action, detail, at: stamp()}); }
function activeStageIndex(req) {
  return req.stages.findIndex(s => s.reviewers.some(r => !r.decision));
}
function renderDashboard() {
  const requests = read(STORE_KEY);
  $("totalCount").textContent = requests.length;
  $("progressCount").textContent = requests.filter(r => statusOf(r)==="in_progress").length;
  $("completedCount").textContent = requests.filter(r => statusOf(r)==="completed").length;
  const root = $("requestList");
  if (!requests.length) { root.innerHTML = '<div class="empty">No requests yet. Create your first approval request to see it here.</div>'; return; }
  root.innerHTML = requests.slice().reverse().map(r => {
    const status = statusOf(r);
    const reviewerCount = r.stages.reduce((n,s)=>n+s.reviewers.length,0);
    return `<a class="request-card" href="request.html?id=${encodeURIComponent(r.id)}"><div><h3>${esc(r.title)}</h3><p>${esc(r.id)} · ${r.stages.length} stages · ${reviewerCount} reviewers · ${esc(r.documentName || "No document selected")}</p></div><span class="status ${status}">${status.replace("_"," ")}</span></a>`;
  }).join("");
}
function parseApprovers(raw) {
  const rows = raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if (!rows.length) throw new Error("Please enter at least one approver.");
  const parsed = rows.map((line,i) => {
    const parts = line.split(",").map(x=>x.trim());
    if (parts.length < 3) throw new Error(`Line ${i+1}: use stage number, full name, email.`);
    const stage = Number(parts.shift()), name = parts.shift(), email = parts.join(",").trim();
    if (!Number.isInteger(stage) || stage < 1 || !name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(`Line ${i+1}: check the stage number, name and email address.`);
    return {stage,name,email,decision:null,decidedAt:null};
  });
  const stageNums = [...new Set(parsed.map(x=>x.stage))].sort((a,b)=>a-b);
  if (stageNums.some((n,i)=>n!==i+1)) throw new Error("Stage numbers must start at 1 and be consecutive (1, 2, 3...).");
  return stageNums.map(n=>({number:n,reviewers:parsed.filter(x=>x.stage===n)}));
}
function createOutboxMessages(req) {
  const messages = read(OUTBOX_KEY);
  req.stages[0].reviewers.forEach(person => {
    messages.unshift({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()+Math.random()),requestId:req.id,title:req.title,to:person.email,name:person.name,stage:1,code:String(Math.floor(100000+Math.random()*900000)),link:`request.html?id=${encodeURIComponent(req.id)}&reviewer=${encodeURIComponent(person.email)}`,at:stamp()});
  });
  save(OUTBOX_KEY,messages);
}
const form = $("requestForm");
if (form) form.addEventListener("submit", e => {
  e.preventDefault();
  $("formError").textContent="";
  try {
    const title=$("title").value.trim();
    if(!title) throw new Error("Please enter a request title.");
    const stages=parseApprovers($("approvers").value);
    const file=$("document").files[0];
    if(file && file.type!=="application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) throw new Error("Please select a PDF file.");
    const req={id:makeId(),title,documentName:file?file.name:"No document attached",createdAt:stamp(),stages,declined:false,audit:[]};
    log(req,"Request created",`${stages.length} sequential stage(s) created.`);
    log(req,"Stage 1 opened","Initial approval request added to the simulated outbox.");
    const all=read(STORE_KEY); all.push(req); save(STORE_KEY,all); createOutboxMessages(req);
    location.href=`request.html?id=${encodeURIComponent(req.id)}`;
  } catch(err) { $("formError").textContent=err.message; }
});
function getRequest() {
  const id=new URLSearchParams(location.search).get("id");
  return read(STORE_KEY).find(r=>r.id===id);
}
function updateRequest(req) { const all=read(STORE_KEY); const i=all.findIndex(r=>r.id===req.id); if(i>=0) all[i]=req; save(STORE_KEY,all); }
function decide(reqId, email, decision) {
  const req=read(STORE_KEY).find(r=>r.id===reqId); if(!req) return;
  const si=activeStageIndex(req); if(si<0 || req.declined) return;
  const person=req.stages[si].reviewers.find(p=>p.email===email);
  if(!person || person.decision) return;
  person.decision=decision; person.decidedAt=stamp();
  log(req,decision==="approved"?"Approval recorded":"Request declined",`${person.name} (${person.email}) ${decision} Stage ${req.stages[si].number}.`);
  if(decision==="declined") { req.declined=true; log(req,"Workflow stopped","A decline decision stopped later stages."); }
  else if(req.stages[si].reviewers.every(p=>p.decision==="approved")) {
    const next=req.stages[si+1];
    if(next) { log(req,"Next stage opened",`Stage ${next.number} is now active.`); next.reviewers.forEach(p=>{const box=read(OUTBOX_KEY);box.unshift({id:String(Date.now()+Math.random()),requestId:req.id,title:req.title,to:p.email,name:p.name,stage:next.number,code:String(Math.floor(100000+Math.random()*900000)),link:`request.html?id=${encodeURIComponent(req.id)}&reviewer=${encodeURIComponent(p.email)}`,at:stamp()});save(OUTBOX_KEY,box);}); }
    else log(req,"Workflow completed","All approval stages have approved the request.");
  }
  updateRequest(req); renderRequestDetail();
}
function renderRequestDetail() {
  const root=$("requestDetail"); if(!root)return;
  const req=getRequest();
  if(!req){root.innerHTML='<div class="empty">Request not found in this browser. <a href="index.html">Return to dashboard</a>.</div>';return;}
  const status=statusOf(req), active=activeStageIndex(req);
  const reviewerParam=new URLSearchParams(location.search).get("reviewer");
  const stages=req.stages.map((s,i)=>{
    const stageStatus=s.reviewers.every(p=>p.decision==="approved")?"Approved":s.reviewers.some(p=>p.decision==="declined")?"Declined":i===active?"Active":"Waiting";
    return `<div class="stage ${i===active?'active-stage':''}"><div><h3>Stage ${s.number} · ${stageStatus}</h3>${s.reviewers.map(p=>`<p>${esc(p.name)} · ${esc(p.email)} · ${p.decision?esc(p.decision):"Awaiting response"}</p>`).join("")}</div><div class="stage-actions">${s.reviewers.map(p=>{const canAct=i===active&&!p.decision&&!req.declined&&(!reviewerParam||reviewerParam===p.email);return canAct?`<button class="small-btn" onclick="decide('${req.id}','${esc(p.email)}','approved')">Approve</button><button class="small-btn danger" onclick="decide('${req.id}','${esc(p.email)}','declined')">Decline</button>`:""}).join("")}</div></div>`;
  }).join("");
  const audit=req.audit.map(a=>`<div class="audit-item"><strong>${esc(a.action)}</strong><p>${esc(a.detail)} · ${esc(a.at)}</p></div>`).join("");
  root.innerHTML=`<div class="detail-head"><div><p class="eyebrow">${esc(req.id)}</p><h1>${esc(req.title)}</h1><p class="detail-meta">Created ${esc(req.createdAt)} · Document: ${esc(req.documentName)}</p></div><span class="status ${status}">${status.replace("_"," ")}</span></div>
  <section class="panel"><h2>Approval workflow</h2><p class="muted">Reviewers in the same stage form a shared stage. The next stage opens only when every reviewer in the active stage approves.</p>${stages}</section>
  <section class="panel"><h2>Audit trail</h2><div class="audit">${audit}</div></section>
  <div class="form-actions" style="margin-top:18px"><a class="btn btn-light" href="outbox.html">View email outbox</a>${status==="completed"?`<a class="btn btn-primary" href="certificate.html?id=${encodeURIComponent(req.id)}">View certificate →</a>`:""}</div>
  <div class="notice"><span>ⓘ</span><div><strong>Demonstrator controls</strong><p>Approval buttons simulate reviewer decisions in this browser. They do not authenticate the person clicking them. Do not use for real HDR approvals.</p></div></div>`;
}
function renderOutbox() {
  const root=$("outboxList"), messages=read(OUTBOX_KEY);
  if(!messages.length){root.innerHTML='<div class="empty">No simulated messages yet. Create a request to generate outbox entries.</div>';return;}
  root.innerHTML=messages.map(m=>`<article class="mail-card"><p>${esc(m.at)} · ${esc(m.requestId)} · Stage ${m.stage}</p><h3>Approval requested: ${esc(m.title)}</h3><p>To: ${esc(m.name)} &lt;${esc(m.to)}&gt;</p><div class="mail-code">${esc(m.code)}</div><p>Demo access code · <a class="text-link" href="${esc(m.link)}">Open request</a></p></article>`).join("");
}
function renderCertificate() {
  const root=$("certificate"),req=getRequest();
  if(!req){root.innerHTML='<div class="empty">Request not found. <a href="index.html">Dashboard</a></div>';return;}
  if(statusOf(req)!=="completed"){root.innerHTML='<div class="empty">A certificate is available only after all stages approve the request. <a href="request.html?id='+encodeURIComponent(req.id)+'">Return to request</a></div>';return;}
  const decisions=req.stages.flatMap(s=>s.reviewers.map(p=>`<p><strong>${esc(p.name)}</strong> ${esc(p.email)} — Approved on ${esc(p.decidedAt)}</p>`)).join("");
  root.innerHTML=`<div class="certificate"><div class="seal">✓</div><p class="cert-title">APPROVAL COMPLETION RECORD</p><h1>Approval Certificate</h1><p>This demonstrator records that the following request completed all configured approval stages.</p><div class="cert-data"><p><strong>Request ID</strong>${esc(req.id)}</p><p><strong>Request title</strong>${esc(req.title)}</p><p><strong>Document</strong>${esc(req.documentName)}</p><p><strong>Created</strong>${esc(req.createdAt)}</p><p><strong>Completed</strong>${esc(req.audit.find(a=>a.action==="Workflow completed")?.at||"")}</p><hr><p><strong>Approver decisions</strong></p>${decisions}</div><p style="font-size:10px;color:#75838a;margin-top:30px">Generated by the CIS6501 feasibility demonstrator. This is not a legally certified electronic signature or proof of identity.</p></div><div class="cert-actions"><a class="btn btn-light" href="request.html?id=${encodeURIComponent(req.id)}">Back to request</a><button class="btn btn-primary" onclick="window.print()">Print / Save as PDF</button></div>`;
}

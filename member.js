import { PDFDocument, StandardFonts, rgb } from "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";

const SUPABASE_URL = "https://bhfwgrmnvmvhsmwgtqkh.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_02TTikPLC5ZfvFrX3Uow_zpH-9piy";
const TEMPLATE_URL = "./mitgliedsantrag-original.pdf";
const $ = (id) => document.getElementById(id);
const form = $("member-form");
let latestPdfBytes = null;
let latestPdfUrl = null;
let formData = null;
const padIds = ["sig-member", "sig-sepa", "sig-privacy", "sig-guardian"];
const pads = new Map();

function setMessage(id, message, error = false) {
  const node = $(id); if (!node) return;
  node.textContent = message;
  node.style.color = error ? "#ffaaa0" : "#d8b66a";
}
function ageAtToday(dateString) {
  const d = new Date(`${dateString}T12:00:00`), now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) age--;
  return age;
}
function getFormData() { return Object.fromEntries(new FormData(form).entries()); }
function refreshGuardianFields() {
  const birth = form.elements.birthdate.value;
  if (!birth) return;
  const minor = ageAtToday(birth) < 18;
  $("guardian-fields").classList.toggle("hidden", !minor);
  $("guardian-signature-card").classList.toggle("hidden", !minor);
  form.elements.guardianSurname.required = minor;
  form.elements.guardianFirstname.required = minor;
  if (ageAtToday(birth) < 16) setMessage("member-message", "Laut Originalantrag beträgt das Mindesteintrittsalter 16 Jahre.", true);
  else setMessage("member-message", "");
}
form.elements.birthdate.addEventListener("change", refreshGuardianFields);

function setupPad(id) {
  const canvas = $(id), ctx = canvas.getContext("2d");
  let drawing = false, hasInk = false;
  const resize = () => {
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const old = hasInk ? canvas.toDataURL("image/png") : null;
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#17251c";
    if (old) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, canvas.clientWidth, canvas.clientHeight); img.src = old; }
  };
  const point = e => { const r = canvas.getBoundingClientRect(); return {x:e.clientX-r.left,y:e.clientY-r.top}; };
  canvas.addEventListener("pointerdown", e => { e.preventDefault(); canvas.setPointerCapture(e.pointerId); const p=point(e); drawing=true; hasInk=true; ctx.beginPath(); ctx.moveTo(p.x,p.y); });
  canvas.addEventListener("pointermove", e => { if(!drawing)return; e.preventDefault(); const p=point(e); ctx.lineTo(p.x,p.y); ctx.stroke(); });
  const end = () => { drawing=false; };
  canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end); canvas.addEventListener("lostpointercapture", end);
  const clear = () => { ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,canvas.width,canvas.height); ctx.restore(); hasInk=false; };
  pads.set(id,{canvas,hasInk:()=>hasInk,clear,resize});
  resize();
}
padIds.forEach(setupPad);
window.addEventListener("resize", () => pads.forEach(p => p.resize()));
document.querySelectorAll("[data-clear-signature]").forEach(btn => btn.addEventListener("click", () => pads.get(btn.dataset.clearSignature)?.clear()));

function drawTop(page, text, x, top, size=9, font, color=rgb(0.08,0.12,0.09)) {
  if (!text) return;
  page.drawText(String(text), {x, y:page.getHeight()-top-size, size, font, color, maxWidth:page.getWidth()-x-35});
}
function fitText(text, max=60) { return String(text || "").trim().slice(0,max); }
function dateDE(value) { if(!value) return ""; return new Date(`${value}T12:00:00`).toLocaleDateString("de-DE"); }
function signatureBytes(id) {
  const pad = pads.get(id);
  if (!pad?.hasInk()) return null;
  return pad.canvas.toDataURL("image/png").split(",")[1];
}
async function createPdf(data) {
  const response = await fetch(TEMPLATE_URL, {cache:"no-store"});
  if (!response.ok) throw new Error("Die Original-Beitrittserklärung konnte nicht geladen werden.");
  const pdf = await PDFDocument.load(await response.arrayBuffer());
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const [p1,p2] = pdf.getPages();
  const today = new Date().toLocaleDateString("de-DE");
  const minor = ageAtToday(data.birthdate) < 18;
  const text = (page,t,x,y,size=9,f=font) => drawTop(page,t,x,y,size,f);
  const sign = async (page,id,x,y,w,h) => {
    const b64=signatureBytes(id); if(!b64) return;
    const img=await pdf.embedPng(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)));
    page.drawImage(img,{x,y:page.getHeight()-y-h,width:w,height:h});
  };
  // Coordinates are measured against the supplied A4 template (595 x 842 pt).
  // Text is placed AFTER the printed field labels, never over them.
  text(p1,today,284,216,8); // Eintritt ab: date area
  text(p1,fitText(data.surname,35),108,193,9);
  text(p1,fitText(data.firstname,35),374,193,9);
  text(p1,fitText(data.street,65),125,219,9);
  text(p1,`${fitText(data.zip,8)} ${fitText(data.city,35)}`,112,245,9);
  text(p1,fitText(data.phone,24),104,271,9);
  text(p1,fitText(data.mobile,24),374,271,9);
  text(p1,fitText(data.email,55),105,297,9);
  text(p1,dateDE(data.birthdate),130,323,9);
  // Main membership signature and SEPA signature align with the printed signature rules.
  text(p1,today,65,451,8);
  text(p1,today,65,728,8);
  text(p1,fitText(data.iban.toUpperCase().replace(/\s/g,""),34),105,578,9);
  text(p1,fitText(data.bic.toUpperCase(),20),85,604,9);
  text(p1,fitText(data.bank,45),130,630,9);
  await sign(p1,"sig-member",235,385,275,29);
  await sign(p1,"sig-sepa",235,108,275,29);

  // Page 2: privacy consent signature; optional media consent remains separately marked.
  text(p2,today,65,418,8);
  text(p2,`Foto-/Medieneinwilligung: ${data.mediaConsent ? "JA" : "NEIN"}`,65,386,9,bold);
  await sign(p2,"sig-privacy",235,389,275,29);
  if (minor) {
    text(p2,fitText(data.surname,35),108,482,9);
    text(p2,fitText(data.firstname,35),374,482,9);
    text(p2,dateDE(data.birthdate),130,508,9);
    text(p2,today,65,694,8);
    text(p2,`${fitText(data.guardianSurname,30)}, ${fitText(data.guardianFirstname,30)}`,235,680,8);
    await sign(p2,"sig-guardian",235,116,275,27);
  }
  return await pdf.save();
}

form.addEventListener("submit", async e => {
  e.preventDefault();
  const data = getFormData();
  const age=ageAtToday(data.birthdate);
  if(age<16){setMessage("member-message","Eine Aufnahme ist laut Originalantrag erst ab 16 Jahren möglich.",true);return;}
  if(age<18 && (!data.guardianSurname?.trim() || !data.guardianFirstname?.trim())){setMessage("member-message","Bitte die Angaben der erziehungsberechtigten Person ergänzen.",true);return;}
  if(!data.privacyConsent){setMessage("member-message","Bitte bestätige die erforderliche Datenschutzeinwilligung.",true);return;}
  const btn=$("member-create-pdf"); btn.disabled=true; btn.textContent="PDF wird erstellt …";
  try {
    formData={...data,mediaConsent:data.mediaConsent==="on",privacyConsent:true};
    latestPdfBytes=await createPdf(formData);
    if(latestPdfUrl)URL.revokeObjectURL(latestPdfUrl);
    latestPdfUrl=URL.createObjectURL(new Blob([latestPdfBytes],{type:"application/pdf"}));
    $("member-signing").classList.remove("hidden");
    requestAnimationFrame(() => pads.forEach(p => p.resize()));
    setMessage("member-message","PDF erstellt. Bitte unterschreibe jetzt alle angezeigten Felder.");
    $("member-signing").scrollIntoView({behavior:"smooth",block:"start"});
  } catch(err){setMessage("member-message",err.message||"PDF konnte nicht erstellt werden.",true);}
  finally{btn.disabled=false;btn.textContent="PDF erstellen und unterschreiben";}
});

$("member-preview").addEventListener("click",async()=>{
  if(!formData)return;
  try{
    const bytes=await createPdf(formData);
    if(latestPdfUrl)URL.revokeObjectURL(latestPdfUrl);
    latestPdfBytes=bytes; latestPdfUrl=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
    const frame=$("member-pdf-preview"); frame.src=latestPdfUrl; frame.classList.remove("hidden");
  }catch(err){setMessage("member-send-message",err.message,true);}
});

$("member-send").addEventListener("click",async()=>{
  if(!formData){setMessage("member-send-message","Bitte zuerst den Antrag ausfüllen.",true);return;}
  const requiredPads=["sig-member","sig-sepa","sig-privacy",...(ageAtToday(formData.birthdate)<18?["sig-guardian"]:[])];
  if(requiredPads.some(id=>!pads.get(id)?.hasInk())){setMessage("member-send-message","Bitte unterschreibe alle erforderlichen Unterschriftsfelder.",true);return;}
  const button=$("member-send");button.disabled=true;button.textContent="Antrag wird gesendet …";
  try{
    latestPdfBytes=await createPdf(formData);
    const base64= btoa(String.fromCharCode(...new Uint8Array(latestPdfBytes)));
    const response=await fetch(`${SUPABASE_URL}/functions/v1/send-membership-application`,{
      method:"POST",headers:{"Content-Type":"application/json","apikey":SUPABASE_PUBLISHABLE_KEY,"Authorization":`Bearer ${SUPABASE_PUBLISHABLE_KEY}`},
      body:JSON.stringify({pdfBase64:base64,applicantName:`${formData.firstname} ${formData.surname}`,applicantEmail:formData.email,website:formData.website||""})
    });
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.error||"Versand fehlgeschlagen. Bitte später erneut versuchen.");
    setMessage("member-send-message","Vielen Dank! Dein unterschriebener Mitgliedsantrag wurde an die Mesumer Frauengilde gesendet.");
    button.textContent="Erfolgreich gesendet";
  }catch(err){setMessage("member-send-message",err.message||"Der Antrag konnte nicht gesendet werden.",true);button.disabled=false;button.textContent="Unterschriebenen Antrag sicher per E-Mail senden";}
});

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// These are public client-side settings. Never put a service-role or secret key here.
// Supabase can return an invite as an implicit hash token or as a PKCE ?code= callback.
const authHashParams = new URLSearchParams(location.hash.slice(1));
const authQueryParams = new URLSearchParams(location.search);
const inviteLinkDetected =
  authHashParams.get("type") === "invite" ||
  authHashParams.has("access_token") ||
  authQueryParams.has("code");
const recoveryLinkDetected = authHashParams.get("type") === "recovery";
const SUPABASE_URL = "https://bhfwgrmnvmvhsmwgtqkh.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_02TTikPLC5ZfvFrImX3Uow_zpH-9piy";
const configured = SUPABASE_PUBLISHABLE_KEY.startsWith("sb_publishable_");
const supabase = configured ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY) : null;

const $ = (id) => document.getElementById(id);
const dialog = $("admin-dialog");
const setMessage = (id, message, error=false) => { const el=$(id); el.textContent=message; el.style.color=error?"#ffb2a8":"#d8b66a"; };
const esc = (s="") => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateText = value => new Intl.DateTimeFormat("de-DE",{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));

let countdownTimer = null;
let publicEvents = [];
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedCalendarDate = new Date();
const dayKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
const eventDayKey = value => { const d = new Date(value); return dayKey(d); };
function renderCalendar(){
  const monthLabel = new Intl.DateTimeFormat("de-DE",{month:"long",year:"numeric"}).format(calendarMonth);
  $("calendar-month").textContent = monthLabel.charAt(0).toUpperCase()+monthLabel.slice(1);
  const firstDay = new Date(calendarMonth.getFullYear(),calendarMonth.getMonth(),1);
  const offset = (firstDay.getDay()+6)%7;
  const daysInMonth = new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,0).getDate();
  const eventDays = new Set(publicEvents.map(e=>eventDayKey(e.starts_at)));
  const todayKey = dayKey(new Date());
  let html = "";
  for(let i=0;i<offset;i++) html += '<span class="calendar-blank" aria-hidden="true"></span>';
  for(let day=1;day<=daysInMonth;day++){
    const date = new Date(calendarMonth.getFullYear(),calendarMonth.getMonth(),day);
    const key = dayKey(date);
    const classes = ["calendar-day",key===dayKey(selectedCalendarDate)?"selected":"",key===todayKey?"today":"",eventDays.has(key)?"has-event":""].filter(Boolean).join(" ");
    html += `<button type="button" class="${classes}" data-calendar-day="${key}" aria-label="${day}. ${monthLabel}${eventDays.has(key)?", mit Veranstaltung":""}">${day}${eventDays.has(key)?'<i></i>':""}</button>`;
  }
  $("calendar-grid").innerHTML=html;
  $("calendar-grid").querySelectorAll("[data-calendar-day]").forEach(button=>button.addEventListener("click",()=>{
    const [y,m,d]=button.dataset.calendarDay.split("-").map(Number);
    selectedCalendarDate=new Date(y,m-1,d); renderCalendar(); renderSelectedDay();
  }));
  renderSelectedDay();
}
function renderSelectedDay(){
  const key=dayKey(selectedCalendarDate);
  $("calendar-selected-date").textContent=new Intl.DateTimeFormat("de-DE",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(selectedCalendarDate);
  const dayEvents=publicEvents.filter(e=>eventDayKey(e.starts_at)===key).sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at));
  $("events-list").innerHTML=dayEvents.length?dayEvents.map(e=>`<article class="content-card"><span class="date-chip">${esc(dateText(e.starts_at))} Uhr</span><h3>${esc(e.title)}</h3>${e.location?`<p>⌖ ${esc(e.location)}</p>`:""}${e.description?`<p>${esc(e.description)}</p>`:""}</article>`).join(""):'<div class="empty-state">Für diesen Tag sind keine Veranstaltungen eingetragen. Wähle einen markierten Tag im Kalender aus.</div>';
}
$("calendar-prev").addEventListener("click",()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()-1,1);renderCalendar();});
$("calendar-next").addEventListener("click",()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);renderCalendar();});
function renderNextEvent(event){
  const host = $("next-event-content");
  if (countdownTimer) clearInterval(countdownTimer);
  if (!event) {
    host.innerHTML = '<h2>Kein Termin geplant</h2><p class="next-event-empty">Aktuell ist noch kein nächster Termin veröffentlicht.</p>';
    return;
  }
  const start = new Date(event.starts_at);
  const dateLabel = new Intl.DateTimeFormat("de-DE", { weekday:"long", day:"numeric", month:"long", year:"numeric", hour:"2-digit", minute:"2-digit" }).format(start);
  host.innerHTML = `<h2>${esc(event.title)}</h2><p class="next-event-date">◷ ${esc(dateLabel)} Uhr</p>${event.location?`<p class="next-event-location">⌖ ${esc(event.location)}</p>`:""}${event.description?`<p class="next-event-description">${esc(event.description)}</p>`:""}<div class="countdown" aria-label="Countdown bis zum nächsten Termin"><div class="countdown-unit"><span class="countdown-value" id="countdown-days">—</span><span class="countdown-label">Tage</span></div><div class="countdown-unit"><span class="countdown-value" id="countdown-hours">—</span><span class="countdown-label">Stunden</span></div><div class="countdown-unit"><span class="countdown-value" id="countdown-minutes">—</span><span class="countdown-label">Minuten</span></div></div>`;
  const update = () => {
    const diff = Math.max(0, start.getTime() - Date.now());
    const totalMinutes = Math.floor(diff / 60000);
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;
    $("countdown-days").textContent = String(days);
    $("countdown-hours").textContent = String(hours).padStart(2,"0");
    $("countdown-minutes").textContent = String(minutes).padStart(2,"0");
    if (diff === 0) { clearInterval(countdownTimer); host.querySelector(".countdown").insertAdjacentHTML("afterend", '<p class="next-event-empty">Der Termin hat begonnen.</p>'); }
  };
  update();
  countdownTimer = setInterval(update, 60000);
}

async function loadPublicContent(){
  if(!supabase){
    ["events-list","news-list","gallery-list"].forEach(id=>$(id).innerHTML='<div class="empty-state">Bitte zuerst den Publishable Key in app.js eintragen.</div>');
    $("calendar-grid").innerHTML='<div class="empty-state">Kalender nicht verfügbar.</div>';
    return;
  }
  const [events,news,gallery,sponsors]=await Promise.all([
    supabase.from("events").select("*").eq("published",true).gte("starts_at",new Date(Date.now()-86400000).toISOString()).order("starts_at").limit(500),
    supabase.from("news").select("*").eq("published",true).order("created_at",{ascending:false}).limit(6),
    supabase.from("gallery").select("*").eq("published",true).order("album_sort_order",{ascending:true,nullsFirst:false}).order("sort_order",{ascending:true,nullsFirst:false}).order("created_at",{ascending:true}).limit(1000),
    supabase.from("sponsors").select("*").eq("published",true).order("created_at",{ascending:true})
  ]);
  publicEvents = !events.error && events.data ? events.data : [];
  renderNextEvent(publicEvents.length ? publicEvents[0] : null);
  if(events.error){ $("calendar-grid").innerHTML=errorCard(events.error.message); $("events-list").innerHTML=errorCard(events.error.message); }
  else { renderCalendar(); }
  $("news-list").innerHTML=news.error?errorCard(news.error.message):(news.data.length?news.data.map(n=>`<article class="content-card"><h3>${esc(n.title)}</h3><p>${esc(n.content||"")}</p><p>${esc(new Date(n.created_at).toLocaleDateString("de-DE"))}</p></article>`).join(""):'<div class="empty-state">Noch keine Neuigkeiten veröffentlicht.</div>');
  if(gallery.error) $("gallery-list").innerHTML=errorCard(gallery.error.message);
  else renderGallery(gallery.data||[]);
  renderSponsors(sponsors);
}
function renderSponsors(result){
  const host=$("sponsors-list");
  if(result?.error){host.innerHTML=errorCard(result.error.message);return;}
  const items=result?.data||[];
  host.innerHTML=items.length?items.map(s=>{
    const logo=s.logo_path?supabase.storage.from("galerie").getPublicUrl(s.logo_path).data.publicUrl:"";
    const card=`<article class="sponsor-card">${logo?`<img src="${esc(logo)}" alt="Logo ${esc(s.name)}" loading="lazy">`:""}<h3>${esc(s.name)}</h3>${s.website?`<a href="${esc(s.website)}" target="_blank" rel="noopener noreferrer">Website besuchen ↗</a>`:""}</article>`;
    return card;
  }).join(""):'<div class="empty-state">Unsere Sponsoren werden hier bald vorgestellt.</div>';
}

let galleryItems=[], galleryFiltered=[], galleryIndex=0, selectedGalleryAlbum=null;
function galleryAlbums(){
  const map=new Map();
  galleryItems.forEach(g=>{
    if(!map.has(g.album_name)) map.set(g.album_name,{name:g.album_name,items:[],sort:Number.isFinite(Number(g.album_sort_order))?Number(g.album_sort_order):Number.MAX_SAFE_INTEGER});
    const a=map.get(g.album_name);a.items.push(g);
    if(g.album_sort_order!==null && g.album_sort_order!==undefined) a.sort=Math.min(a.sort,Number(g.album_sort_order));
  });
  return [...map.values()].sort((a,b)=>a.sort-b.sort||a.name.localeCompare(b.name,'de'));
}
function renderGallery(items, selected=null){
  galleryItems=items.map(g=>({...g,album_name:(g.album_name||"Allgemein").trim()||"Allgemein",publicUrl:supabase.storage.from("galerie").getPublicUrl(g.image_path).data.publicUrl}));
  selectedGalleryAlbum=selected;
  const albums=galleryAlbums();
  if(!albums.length){$("gallery-list").innerHTML='<div class="empty-state">Noch keine Alben in der Galerie.</div>';return;}
  if(!selected || !albums.some(a=>a.name===selected)){
    galleryFiltered=[];
    $("gallery-list").innerHTML=`<div class="gallery-album-grid">${albums.map(a=>`<button type="button" class="gallery-album-card" data-gallery-open-album="${esc(a.name)}"><span class="gallery-album-icon" aria-hidden="true">▤</span><strong>${esc(a.name)}</strong><small>${a.items.length} ${a.items.length===1?'Bild':'Bilder'}</small></button>`).join('')}</div>`;
    return;
  }
  const album=albums.find(a=>a.name===selected);
  galleryFiltered=album.items;
  $("gallery-list").innerHTML=`<div class="gallery-detail-head"><button type="button" class="button button-outline" data-gallery-back>← Alle Alben</button><div><h3>${esc(album.name)}</h3><p>${album.items.length} ${album.items.length===1?'Bild':'Bilder'}</p></div></div><div class="gallery-grid">${galleryFiltered.map((g,i)=>`<button type="button" class="gallery-card" data-gallery-open="${i}"><img loading="lazy" src="${esc(g.publicUrl)}" alt="${esc(g.title||'Galeriebild')}"><span class="gallery-card-caption"><strong>${esc(g.title||'Aus der Galerie')}</strong>${g.description?`<small>${esc(g.description)}</small>`:''}</span></button>`).join('')}</div>`;
}
function openGalleryImage(index){
  galleryIndex=index;const item=galleryFiltered[index];if(!item)return;
  $("gallery-lightbox-image").src=item.publicUrl;$("gallery-lightbox-image").alt=item.title||"Galeriebild";
  $("gallery-lightbox-caption").textContent=[item.title,item.description,item.album_name].filter(Boolean).join(" · ");
  if(!$("gallery-lightbox").open)$("gallery-lightbox").showModal();
}
function moveGalleryImage(delta){if(!galleryFiltered.length)return;galleryIndex=(galleryIndex+delta+galleryFiltered.length)%galleryFiltered.length;openGalleryImage(galleryIndex);}
$("gallery-list").addEventListener("click",e=>{
  const back=e.target.closest("[data-gallery-back]");
  if(back){renderGallery(galleryItems,null);return;}
  const album=e.target.closest("[data-gallery-open-album]");
  if(album){renderGallery(galleryItems,album.dataset.galleryOpenAlbum);return;}
  const image=e.target.closest("[data-gallery-open]");if(image)openGalleryImage(Number(image.dataset.galleryOpen));
});
$("gallery-lightbox-close").addEventListener("click",()=>$("gallery-lightbox").close());
$("gallery-lightbox-prev").addEventListener("click",()=>moveGalleryImage(-1));
$("gallery-lightbox-next").addEventListener("click",()=>moveGalleryImage(1));
$("gallery-lightbox").addEventListener("click",e=>{if(e.target===$("gallery-lightbox"))$("gallery-lightbox").close();});

function errorCard(msg){return `<div class="empty-state">Inhalte konnten nicht geladen werden. Bitte später erneut versuchen.<br><small>${esc(msg)}</small></div>`;}

$("admin-open").addEventListener("click", async()=>{dialog.showModal(); if(supabase){const {data:{session}}=await supabase.auth.getSession(); if(session) showAdmin(session.user);}});
dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close();});
function showAdmin(user){$("login-panel").classList.add("hidden");$("admin-panel").classList.remove("hidden");$("admin-email").textContent=user.email||"Angemeldet";loadAdminManager();}
function showLogin(){$("admin-panel").classList.add("hidden");$("login-panel").classList.remove("hidden");$("invite-panel").classList.add("hidden");}
function showInvitePanel(){
  $("login-panel").classList.add("hidden");
  $("admin-panel").classList.add("hidden");
  $("invite-panel").classList.remove("hidden");
  if (!dialog.open) dialog.showModal();
}
async function checkInviteSession(){
  if (!supabase || (!inviteLinkDetected && !recoveryLinkDetected)) return;
  // getSession waits for Supabase's URL callback processing (including PKCE code exchange).
  const { data: { session }, error } = await supabase.auth.getSession();
  if (session) {
    showInvitePanel();
  } else if (error || inviteLinkDetected || recoveryLinkDetected) {
    setMessage("invite-message", "Der Einladungslink konnte nicht bestätigt werden oder ist abgelaufen. Bitte lass im Supabase-Dashboard eine neue Einladung senden und öffne den neuen Link nur einmal.", true);
    showInvitePanel();
  }
}
$("invite-activate-button").addEventListener("click", async()=>{
  const password = $("invite-password").value;
  const confirm = $("invite-password-confirm").value;
  if (password.length < 8) { setMessage("invite-message", "Bitte wähle ein Passwort mit mindestens 8 Zeichen.", true); return; }
  if (password !== confirm) { setMessage("invite-message", "Die beiden Passwörter stimmen nicht überein.", true); return; }
  const { data, error } = await supabase.auth.updateUser({ password });
  if (error) { setMessage("invite-message", error.message, true); return; }
  const user = data.user;
  const { data: admin, error: adminError } = await supabase.from("admins").select("role").eq("user_id", user.id).maybeSingle();
  if (adminError || !admin) { setMessage("invite-message", "Das Passwort wurde gespeichert, aber für dieses Konto fehlt noch die Admin-Freigabe. Bitte wende dich an den Hauptadmin.", true); return; }
  $("invite-panel").classList.add("hidden");
  showAdmin(user);
  setMessage("admin-message", `Zugang aktiviert. Angemeldet als ${admin.role}.`);
  history.replaceState(null, "", location.pathname + location.search);
});
$("login-button").addEventListener("click",async()=>{
  if(!supabase){setMessage("login-message","Bitte trage zuerst deinen Publishable Key in app.js ein.",true);return;}
  const email=$("login-email").value.trim(),password=$("login-password").value;
  const {data,error}=await supabase.auth.signInWithPassword({email,password});
  if(error){setMessage("login-message",error.message,true);return;}
  const {data:admin,error:adminError}=await supabase.from("admins").select("role").eq("user_id",data.user.id).maybeSingle();
  if(adminError||!admin){await supabase.auth.signOut();setMessage("login-message","Für dieses Konto ist kein Vorstands-Zugang eingerichtet.",true);return;}
  showAdmin(data.user);setMessage("admin-message",`Angemeldet als ${admin.role}.`);
});
$("logout-button").addEventListener("click",async()=>{await supabase?.auth.signOut();showLogin();setMessage("login-message","Du wurdest abgemeldet.");});
document.querySelectorAll(".tab").forEach(tab=>tab.addEventListener("click",()=>{
  document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t===tab));
  document.querySelectorAll(".admin-form").forEach(f=>f.classList.toggle("hidden",f.id!==tab.dataset.tab));
}));
async function loadAdminManager(){
  if (!supabase) return;
  const [events, news, gallery, sponsors] = await Promise.all([
    supabase.from("events").select("*").order("starts_at",{ascending:false}),
    supabase.from("news").select("*").order("created_at",{ascending:false}),
    supabase.from("gallery").select("*").order("created_at",{ascending:false}),
    supabase.from("sponsors").select("*").order("created_at",{ascending:false})
  ]);
  renderManageList("manage-events", events, "event");
  renderManageList("manage-news", news, "news");
  renderGalleryManager(gallery);
  renderManageList("manage-sponsors", sponsors, "sponsor");
}
function renderGalleryManager(result){
  const host=$("manage-gallery");
  if(result.error){host.innerHTML=`<p class="message">${esc(result.error.message)}</p>`;return;}
  const items=(result.data||[]).map(g=>({...g,album_name:(g.album_name||"Allgemein").trim()||"Allgemein"}));
  if(!items.length){host.innerHTML='<p class="hint">Noch keine Galeriebilder vorhanden.</p>';return;}
  const map=new Map();items.forEach(g=>{if(!map.has(g.album_name))map.set(g.album_name,[]);map.get(g.album_name).push(g);});
  const albums=[...map.entries()].map(([name,photos])=>({name,photos,sort:Math.min(...photos.map(x=>x.album_sort_order==null?Number.MAX_SAFE_INTEGER:Number(x.album_sort_order)))})).sort((a,b)=>a.sort-b.sort||a.name.localeCompare(b.name,'de'));
  host.innerHTML=`<p class="hint">Alben und Bilder per Ziehen und Ablegen sortieren. Die Reihenfolge wird automatisch gespeichert.</p><div class="gallery-admin-albums">${albums.map(a=>`<section class="gallery-admin-album" draggable="true" data-sort-album="${esc(a.name)}"><header><span class="drag-handle" aria-hidden="true">⠿</span><strong>${esc(a.name)}</strong><small>${a.photos.length} Bilder</small><div class="gallery-order-controls"><button type="button" class="gallery-order-button" data-gallery-move="album-up" data-album="${esc(a.name)}" aria-label="Album nach oben">↑</button><button type="button" class="gallery-order-button" data-gallery-move="album-down" data-album="${esc(a.name)}" aria-label="Album nach unten">↓</button></div></header><div class="gallery-admin-photos">${a.photos.sort((x,y)=>(x.sort_order??Number.MAX_SAFE_INTEGER)-(y.sort_order??Number.MAX_SAFE_INTEGER)||new Date(x.created_at)-new Date(y.created_at)).map(g=>`<article class="gallery-admin-photo" draggable="true" data-sort-photo="${esc(g.id)}" data-photo-album="${esc(a.name)}"><span class="drag-handle" aria-hidden="true">⠿</span><img src="${esc(supabase.storage.from("galerie").getPublicUrl(g.image_path).data.publicUrl)}" alt=""><div><strong>${esc(g.title||'Ohne Titel')}</strong><small>${g.published?'Veröffentlicht':'Entwurf'}</small><div class="manage-actions"><div class="gallery-order-controls"><button type="button" class="gallery-order-button" data-gallery-move="photo-up" data-id="${esc(g.id)}" data-album="${esc(a.name)}" aria-label="Bild nach oben">↑</button><button type="button" class="gallery-order-button" data-gallery-move="photo-down" data-id="${esc(g.id)}" data-album="${esc(a.name)}" aria-label="Bild nach unten">↓</button></div><button type="button" class="text-button" data-manage-edit="gallery" data-id="${esc(g.id)}">Bearbeiten</button><button type="button" class="text-button danger" data-manage-delete="gallery" data-id="${esc(g.id)}">Löschen</button></div></div></article>`).join('')}</div></section>`).join('')}</div>`;
}
let galleryDrag=null;
document.addEventListener('dragstart',e=>{
  // Foto-Elemente liegen innerhalb eines Album-Elements. Deshalb zuerst
  // das Foto erkennen, sonst wird ein Bild versehentlich als Album gezogen.
  const photo=e.target.closest('[data-sort-photo]');
  const album=e.target.closest('[data-sort-album]');
  if(photo){
    galleryDrag={type:'photo',id:photo.dataset.sortPhoto,album:photo.dataset.photoAlbum};
    e.dataTransfer.effectAllowed='move';
    e.dataTransfer.setData('text/plain',photo.dataset.sortPhoto);
  }else if(album){
    galleryDrag={type:'album',name:album.dataset.sortAlbum};
    e.dataTransfer.effectAllowed='move';
    e.dataTransfer.setData('text/plain',album.dataset.sortAlbum);
  }
});
document.addEventListener('dragend',()=>{galleryDrag=null;});
document.addEventListener('dragover',e=>{if(galleryDrag && e.target.closest(galleryDrag.type==='album'?'[data-sort-album]':'[data-sort-photo]'))e.preventDefault();});
document.addEventListener('drop',async e=>{
  if(!galleryDrag)return;
  const target=galleryDrag.type==='album'?e.target.closest('[data-sort-album]'):e.target.closest('[data-sort-photo]');
  if(!target){galleryDrag=null;return;}e.preventDefault();
  const drag=galleryDrag;galleryDrag=null;
  if(drag.type==='album'){
    const names=[...document.querySelectorAll('#manage-gallery [data-sort-album]')].map(x=>x.dataset.sortAlbum);
    const from=names.indexOf(drag.name),to=names.indexOf(target.dataset.sortAlbum);if(from<0||to<0||from===to)return;
    names.splice(to,0,names.splice(from,1)[0]);
    for(let i=0;i<names.length;i++){const {error}=await supabase.from('gallery').update({album_sort_order:i}).eq('album_name',names[i]);if(error){setMessage('admin-message',error.message,true);return;}}
  }else{
    if(drag.album!==target.dataset.photoAlbum||drag.id===target.dataset.sortPhoto)return;
    const rows=[...document.querySelectorAll(`#manage-gallery [data-photo-album="${CSS.escape(drag.album)}"]`)];
    const ids=rows.map(x=>x.dataset.sortPhoto),from=ids.indexOf(drag.id),to=ids.indexOf(target.dataset.sortPhoto);if(from<0||to<0)return;
    ids.splice(to,0,ids.splice(from,1)[0]);
    for(let i=0;i<ids.length;i++){const {error}=await supabase.from('gallery').update({sort_order:i}).eq('id',ids[i]);if(error){setMessage('admin-message',error.message,true);return;}}
  }
  setMessage('admin-message','Galerie-Reihenfolge gespeichert.');await Promise.all([loadAdminManager(),loadPublicContent()]);
});
function renderManageList(hostId, result, kind){
  const host=$(hostId);
  if(result.error){host.innerHTML=`<p class="message">${esc(result.error.message)}</p>`;return;}
  if(!result.data?.length){host.innerHTML='<p class="hint">Noch keine Einträge vorhanden.</p>';return;}
  host.innerHTML=result.data.map(item=>{
    const title= kind==="sponsor" ? (item.name||"Sponsor") : (item.title || "Ohne Titel");
    const meta=kind==="event" ? dateText(item.starts_at) : (item.published ? "Veröffentlicht" : "Entwurf");
    const image=kind==="gallery" ? `<img src="${esc(supabase.storage.from("galerie").getPublicUrl(item.image_path).data.publicUrl)}" alt="">` : kind==="sponsor" && item.logo_path ? `<img src="${esc(supabase.storage.from("galerie").getPublicUrl(item.logo_path).data.publicUrl)}" alt="">` : "";
    return `<article class="manage-item">${image}<div class="manage-item-main"><strong>${esc(title)}</strong><small>${esc(meta)}</small><div class="manage-actions"><button type="button" class="text-button" data-manage-edit="${kind}" data-id="${esc(item.id)}">Bearbeiten</button><button type="button" class="text-button danger" data-manage-delete="${kind}" data-id="${esc(item.id)}">Löschen</button></div></div></article>`;
  }).join("");
}
async function editManagedItem(kind,id){
  const table=kind==="event"?"events":kind==="news"?"news":kind==="sponsor"?"sponsors":"gallery";
  const {data:item,error}=await supabase.from(table).select("*").eq("id",id).single();
  if(error||!item){setMessage("admin-message",error?.message||"Eintrag nicht gefunden.",true);return;}
  if(kind==="sponsor"){
    const name=prompt("Firmenname:",item.name||"");if(name===null)return;
    const website=prompt("Webseite (optional):",item.website||"");if(website===null)return;
    const published=prompt("Veröffentlichen? Ja oder Nein:",item.published?"Ja":"Nein");if(published===null)return;
    const updates={name:name.trim(),website:website.trim()||null,published:/^(j|ja|y|yes)$/i.test(published.trim())};
    const {error:updateError}=await supabase.from("sponsors").update(updates).eq("id",id);
    if(updateError){setMessage("admin-message",updateError.message,true);return;}
    setMessage("admin-message","Sponsor aktualisiert.");await Promise.all([loadAdminManager(),loadPublicContent()]);return;
  }
  const title=prompt("Titel:",item.title||"");
  if(title===null)return;
  const updates={title:title.trim()};
  if(kind==="gallery"){
    const album=prompt("Album:",item.album_name||"Allgemein");if(album===null)return;
    updates.album_name=album.trim()||"Allgemein";
    const description=prompt("Beschreibung:",item.description||"");if(description===null)return;
    updates.description=description.trim()||null;
  }
  if(kind==="event"){
    const location=prompt("Ort:",item.location||"");
    if(location===null)return;
    const when=prompt("Beginn (Format: JJJJ-MM-TTTHH:MM):",new Date(item.starts_at).toISOString().slice(0,16));
    if(when===null)return;
    if(!when.trim() || Number.isNaN(new Date(when).getTime())){setMessage("admin-message","Bitte ein gültiges Datum eingeben.",true);return;}
    const description=prompt("Beschreibung:",item.description||"");
    if(description===null)return;
    const published=prompt("Veröffentlichen? Ja oder Nein:",item.published?"Ja":"Nein");
    if(published===null)return;
    Object.assign(updates,{location:location.trim()||null,starts_at:new Date(when).toISOString(),description:description.trim()||null,published:/^(j|ja|y|yes)$/i.test(published.trim())});
  }else if(kind==="news"){
    const content=prompt("Text:",item.content||"");
    if(content===null)return;
    const published=prompt("Veröffentlichen? Ja oder Nein:",item.published?"Ja":"Nein");
    if(published===null)return;
    Object.assign(updates,{content,published:/^(j|ja|y|yes)$/i.test(published.trim())});
  }else{
    const description=prompt("Beschreibung:",item.description||"");
    if(description===null)return;
    const published=prompt("Veröffentlichen? Ja oder Nein:",item.published?"Ja":"Nein");
    if(published===null)return;
    Object.assign(updates,{description:description.trim()||null,published:/^(j|ja|y|yes)$/i.test(published.trim())});
  }
  const {error:updateError}=await supabase.from(table).update(updates).eq("id",id);
  if(updateError){setMessage("admin-message",updateError.message,true);return;}
  setMessage("admin-message","Änderungen gespeichert.");
  await Promise.all([loadAdminManager(),loadPublicContent()]);
}
async function deleteManagedItem(kind,id){
  const table=kind==="event"?"events":kind==="news"?"news":kind==="sponsor"?"sponsors":"gallery";
  if(!confirm("Diesen Eintrag wirklich dauerhaft löschen?"))return;
  if(kind==="gallery" || kind==="sponsor"){
    const tableName=kind==="gallery"?"gallery":"sponsors";const pathColumn=kind==="gallery"?"image_path":"logo_path";
    const {data:item,error:readError}=await supabase.from(tableName).select(pathColumn).eq("id",id).single();
    if(readError){setMessage("admin-message",readError.message,true);return;}
    const {error:storageError}=await supabase.storage.from("galerie").remove([item[pathColumn]]);
    if(storageError){setMessage("admin-message",storageError.message,true);return;}
  }
  const {error}=await supabase.from(table).delete().eq("id",id);
  if(error){setMessage("admin-message",error.message,true);return;}
  setMessage("admin-message","Eintrag gelöscht.");
  await Promise.all([loadAdminManager(),loadPublicContent()]);
}
async function moveGalleryByButton(button){
  const action=button.dataset.galleryMove, albumName=button.dataset.album;
  button.disabled=true;
  try{
    if(action.startsWith("album-")){
      const cards=[...document.querySelectorAll("#manage-gallery [data-sort-album]")];
      const names=cards.map(card=>card.dataset.sortAlbum), from=names.indexOf(albumName), to=from+(action==="album-up"?-1:1);
      if(from<0||to<0||to>=names.length)return;
      names.splice(to,0,names.splice(from,1)[0]);
      for(let i=0;i<names.length;i++){const {error}=await supabase.from("gallery").update({album_sort_order:i}).eq("album_name",names[i]);if(error)throw error;}
    }else{
      const rows=[...document.querySelectorAll(`#manage-gallery [data-photo-album="${CSS.escape(albumName)}"]`)];
      const ids=rows.map(row=>row.dataset.sortPhoto), from=ids.indexOf(button.dataset.id), to=from+(action==="photo-up"?-1:1);
      if(from<0||to<0||to>=ids.length)return;
      ids.splice(to,0,ids.splice(from,1)[0]);
      for(let i=0;i<ids.length;i++){const {error}=await supabase.from("gallery").update({sort_order:i}).eq("id",ids[i]);if(error)throw error;}
    }
    setMessage("admin-message","Galerie-Reihenfolge gespeichert.");
    await Promise.all([loadAdminManager(),loadPublicContent()]);
  }catch(error){setMessage("admin-message",error.message||"Sortierung konnte nicht gespeichert werden.",true);}
  finally{button.disabled=false;}
}
document.getElementById("admin-panel").addEventListener("click",event=>{
  const move=event.target.closest("[data-gallery-move]");
  const edit=event.target.closest("[data-manage-edit]");
  const del=event.target.closest("[data-manage-delete]");
  if(move) moveGalleryByButton(move);
  if(edit) editManagedItem(edit.dataset.manageEdit,edit.dataset.id);
  if(del) deleteManagedItem(del.dataset.manageDelete,del.dataset.id);
});

$("event-form").addEventListener("submit",async e=>{
  e.preventDefault();const f=e.currentTarget,fd=new FormData(f);
  const payload={title:fd.get("title"),location:fd.get("location")||null,starts_at:new Date(fd.get("starts_at")).toISOString(),description:fd.get("description")||null,published:fd.get("published")==="on"};
  const {error}=await supabase.from("events").insert(payload);if(error){setMessage("admin-message",error.message,true);return;}f.reset();setMessage("admin-message","Termin gespeichert.");loadPublicContent();
});
$("news-form").addEventListener("submit",async e=>{
  e.preventDefault();const f=e.currentTarget,fd=new FormData(f);
  const payload={title:fd.get("title"),content:fd.get("content"),published:fd.get("published")==="on"};
  const {error}=await supabase.from("news").insert(payload);if(error){setMessage("admin-message",error.message,true);return;}f.reset();setMessage("admin-message","Neuigkeit gespeichert.");loadPublicContent();
});
$("photo-form").addEventListener("submit",async e=>{
  e.preventDefault();const f=e.currentTarget,fd=new FormData(f),file=fd.get("photo");
  if(!file||!file.size){setMessage("admin-message","Bitte ein Bild auswählen.",true);return;}
  if(file.size>8*1024*1024){setMessage("admin-message","Das Bild ist größer als 8 MB.",true);return;}
  const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"");
  const path=`${crypto.randomUUID()}.${ext}`;
  const upload=await supabase.storage.from("galerie").upload(path,file,{upsert:false,contentType:file.type});
  if(upload.error){setMessage("admin-message",upload.error.message,true);return;}
  const albumName=(fd.get("album_name")||"Allgemein").trim()||"Allgemein";
  const {data:existing,error:readError}=await supabase.from("gallery").select("sort_order,album_sort_order").eq("album_name",albumName).order("sort_order",{ascending:false}).limit(1);
  if(readError){await supabase.storage.from("galerie").remove([path]);setMessage("admin-message",readError.message,true);return;}
  const nextSort=(existing?.[0]?.sort_order??-1)+1;
  const {error}=await supabase.from("gallery").insert({title:fd.get("title")||null,description:fd.get("description")||null,album_name:albumName,image_path:path,published:fd.get("published")==="on",sort_order:nextSort,album_sort_order:existing?.[0]?.album_sort_order??null});
  if(error){await supabase.storage.from("galerie").remove([path]);setMessage("admin-message",error.message,true);return;}f.reset();setMessage("admin-message","Foto hochgeladen.");await Promise.all([loadAdminManager(),loadPublicContent()]);
});

$("sponsor-form").addEventListener("submit",async e=>{
  e.preventDefault();const f=e.currentTarget,fd=new FormData(f),file=fd.get("logo");
  const name=(fd.get("name")||"").trim();if(!name){setMessage("admin-message","Bitte einen Firmennamen eingeben.",true);return;}
  if(!file||!file.size){setMessage("admin-message","Bitte ein Logo auswählen.",true);return;}
  if(file.size>8*1024*1024){setMessage("admin-message","Das Logo ist größer als 8 MB.",true);return;}
  const ext=(file.name.split(".").pop()||"png").toLowerCase().replace(/[^a-z0-9]/g,"");
  const path=`sponsors/${crypto.randomUUID()}.${ext}`;
  const upload=await supabase.storage.from("galerie").upload(path,file,{upsert:false,contentType:file.type});
  if(upload.error){setMessage("admin-message",upload.error.message,true);return;}
  let website=(fd.get("website")||"").trim();if(website && !/^https?:\/\//i.test(website))website="https://"+website;
  const {error}=await supabase.from("sponsors").insert({name,website:website||null,logo_path:path,published:fd.get("published")==="on"});
  if(error){await supabase.storage.from("galerie").remove([path]);setMessage("admin-message",error.message,true);return;}
  f.reset();setMessage("admin-message","Sponsor gespeichert.");await Promise.all([loadAdminManager(),loadPublicContent()]);
});

// App-style navigation: each bottom item opens its own full page view.
function showPage(pageName) {
  const page = document.querySelector(`.page-view[data-page="${pageName}"]`);
  if (!page) return;
  document.querySelectorAll(".page-view").forEach(view => view.classList.toggle("hidden", view !== page));
  document.querySelectorAll(".bottom-nav .nav-link").forEach(link => link.classList.toggle("active", link.dataset.page === pageName));
  history.replaceState(null, "", `#${pageName}`);
  window.scrollTo({ top: 0, behavior: "smooth" });
}
document.querySelectorAll(".bottom-nav .nav-link").forEach(link => {
  link.addEventListener("click", event => { event.preventDefault(); showPage(link.dataset.page); });
});
document.querySelectorAll("[data-go-page]").forEach(button => {
  button.addEventListener("click", () => showPage(button.dataset.goPage));
});
const initialPage = location.hash.slice(1);
if (["start", "termine", "news", "galerie", "mitglied"].includes(initialPage)) showPage(initialPage);

if("serviceWorker" in navigator) window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
loadPublicContent();
checkInviteSession();
if (supabase) {
  supabase.auth.onAuthStateChange((event, session) => {
    if ((event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "PASSWORD_RECOVERY") && session && (inviteLinkDetected || recoveryLinkDetected)) {
      showInvitePanel();
    }
  });
}

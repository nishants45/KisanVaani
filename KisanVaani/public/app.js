const $ = (id) => document.getElementById(id);
let state = null;
let pendingAction = null;
let recognition = null;
let toastTimer = null;
const languageNames = {"hi-IN":"Hindi","en-IN":"English","pa-IN":"Punjabi","bn-IN":"Bengali","mr-IN":"Marathi","gu-IN":"Gujarati","ta-IN":"Tamil","te-IN":"Telugu","kn-IN":"Kannada","ml-IN":"Malayalam"};
const speechLocales = Object.keys(languageNames);
const cropWords = ["wheat","gehun","गेहूं","rice","chawal","धान","mustard","sarson","सरसों","sugarcane","ganna","गन्ना","vegetable","sabzi","सब्जी","pulses","dal","दाल","maize","makka","मक्का"];
const cropMap = {"wheat":"Wheat","gehun":"Wheat","गेहूं":"Wheat","rice":"Rice","chawal":"Rice","धान":"Rice","mustard":"Mustard","sarson":"Mustard","सरसों":"Mustard","sugarcane":"Sugarcane","ganna":"Sugarcane","गन्ना":"Sugarcane","vegetable":"Vegetables","sabzi":"Vegetables","सब्जी":"Vegetables","pulses":"Pulses","dal":"Pulses","दाल":"Pulses","maize":"Maize","makka":"Maize","मक्का":"Maize"};
const lang = () => $("languageSelect").value;
const money = n => "₹" + Number(n||0).toLocaleString("en-IN");
function toast(msg){const t=$("toast");t.textContent=msg;t.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove("show"),2800);}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function api(url, options={}){const r=await fetch(url,{headers:{"Content-Type":"application/json"},...options});const data=await r.json();if(!r.ok)throw new Error(data.error||"Something went wrong");return data;}
async function load(){state=await api("/api/state");render();try{const h=await api("/api/health");const badge=document.querySelector(".live-dot");if(badge){badge.textContent=h.aiEnabled?"GEMINI AI READY":"BASIC MODE";badge.title=h.aiEnabled?"Gemini AI is configured":"Add GEMINI_API_KEY in .env to enable AI";}}catch{}}
function dateText(d){return new Date(d).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});}
function render(){
 const acts=state.activities||[], tx=state.transactions||[], rem=state.reminders||[];
 const expenses=tx.filter(x=>x.kind==="Expense").reduce((a,x)=>a+x.amount,0), income=tx.filter(x=>x.kind==="Income").reduce((a,x)=>a+x.amount,0);
 $("statActivities").textContent=acts.length;$("statExpenses").textContent=money(expenses);$("statIncome").textContent=money(income);$("statReminders").textContent=rem.filter(x=>!x.done).length;
 $("ledgerIncome").textContent=money(income);$("ledgerExpenses").textContent=money(expenses);$("ledgerBalance").textContent=money(income-expenses);
 $("farmerNameSide").textContent=state.profile.farmerName||"Farmer";$("pageTitle").innerHTML=`Namaste, ${esc(state.profile.farmerName||"Farmer")} <span>👋</span>`;
 $("recentActivities").innerHTML=activityHTML(acts.slice(0,4));$("allActivities").innerHTML=activityHTML(acts.filter(a=>$("cropFilter").value==="All"||a.crop===$("cropFilter").value));
 $("transactionsList").innerHTML=tx.length?tx.map(t=>`<div class="activity-item"><div class="activity-symbol">${t.kind==="Income"?"↗":"₹"}</div><div class="activity-detail"><b>${esc(t.category)} · ${esc(t.crop)}</b><small>${esc(t.note||t.kind)} · ${dateText(t.date)}</small></div><div class="activity-meta" style="color:${t.kind==="Income"?"#38824b":"#b36b39"}">${t.kind==="Income"?"+":"−"}${money(t.amount)}</div></div>`).join(""):empty("No transactions yet.");
 $("remindersList").innerHTML=rem.length?rem.map(r=>`<div class="activity-item"><div class="activity-symbol">◷</div><div class="activity-detail"><b style="${r.done?"text-decoration:line-through;color:#9aa59d":""}">${esc(r.title)}</b><small>${esc(r.crop)} · Due ${dateText(r.due)}</small></div><div class="activity-meta">${r.done?"Completed":`<button class="text-btn" data-done="${r.id}">Mark done</button>`}</div></div>`).join(""):empty("No reminders yet.");
 document.querySelectorAll("[data-done]").forEach(b=>b.addEventListener("click",()=>completeReminder(b.dataset.done)));
}
function empty(s){return `<div class="activity-item"><div class="activity-detail"><small>${s}</small></div></div>`;}
function activityHTML(items){return items.length?items.map(a=>`<div class="activity-item"><div class="activity-symbol">${({"Irrigation":"💧","Sowing":"🌱","Fertilizer":"🧺","Weeding":"🌿","Spraying":"🛡️","Harvesting":"🌾"}[a.type]||"📝")}</div><div class="activity-detail"><b>${esc(a.type)} · ${esc(a.crop)}</b><small>${esc(a.note)} · ${esc(a.field||"Main field")}${a.quantity?" · "+esc(a.quantity):""}</small></div><div class="activity-meta">${dateText(a.date)}${a.cost?`<br>${money(a.cost)}`:""}</div></div>`).join(""):empty("No activities recorded yet.");}
function showView(name){document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id==="view-"+name));document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("active",b.dataset.view===name));const titles={home:"Overview",diary:"Farm diary",ledger:"Hisab-kitab",reminders:"Farm reminders"};$("pageTitle").innerHTML=`${titles[name]} <span>🌱</span>`;window.scrollTo({top:0,behavior:"smooth"});}
document.querySelectorAll(".nav").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.view)));
document.querySelectorAll("[data-open]").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.open)));
$("cropFilter").addEventListener("change",render);
$("addActivityBtn").addEventListener("click",()=>$("activityFormPanel").scrollIntoView({behavior:"smooth"}));
$("activityForm").addEventListener("submit",async e=>{e.preventDefault();await confirmThen("Save farm activity?",`${$("activityType").value} for ${$("activityCrop").value}: ${$("activityNote").value}`,async()=>{await api("/api/activities",{method:"POST",body:JSON.stringify({type:$("activityType").value,crop:$("activityCrop").value,field:$("activityField").value,note:$("activityNote").value,quantity:$("activityQuantity").value,cost:$("activityCost").value})});e.target.reset();$("activityField").value="Main field";await load();toast("Farm activity saved.");});});
$("transactionForm").addEventListener("submit",async e=>{e.preventDefault();await confirmThen("Save transaction?",`${$("transactionKind").value} of ${money($("transactionAmount").value)} for ${$("transactionCrop").value}`,async()=>{await api("/api/transactions",{method:"POST",body:JSON.stringify({kind:$("transactionKind").value,category:$("transactionCategory").value,amount:$("transactionAmount").value,crop:$("transactionCrop").value,note:$("transactionNote").value})});e.target.reset();await load();toast("Transaction saved.");});});
$("reminderForm").addEventListener("submit",async e=>{e.preventDefault();await api("/api/reminders",{method:"POST",body:JSON.stringify({title:$("reminderTitle").value,crop:$("reminderCrop").value,due:$("reminderDue").value})});e.target.reset();await load();toast("Reminder added.");});
async function completeReminder(id){await api("/api/reminders/"+id,{method:"PATCH",body:JSON.stringify({done:true})});await load();toast("Reminder completed.");}
function confirmThen(title,detail,action){$("confirmTitle").textContent=title;$("confirmText").textContent=detail;pendingAction=action;$("confirmDialog").showModal();}
$("cancelConfirm").addEventListener("click",()=>$("confirmDialog").close());
$("acceptConfirm").addEventListener("click",async()=>{const fn=pendingAction;$("confirmDialog").close();pendingAction=null;try{await fn();}catch(e){toast(e.message);}});
function extractCrop(text){const lower=text.toLowerCase();for(const [word,crop] of Object.entries(cropMap))if(lower.includes(word))return crop;return "Wheat";}
function parseAmount(text){const m=text.match(/(?:₹|rs\.?|rupees?|rupaye|रुपये|रु)\s*([0-9,]+)|([0-9,]+)\s*(?:₹|rs\.?|rupees?|rupaye|रुपये|रु)/i);return m?Number((m[1]||m[2]).replace(/,/g,"")):0;}
function parseCommand(raw){
 const text=raw.trim(), t=text.toLowerCase(), crop=extractCrop(text), amount=parseAmount(text);
 if(!text)return null;
 if(/report|summary|hisab|कितना|रिपोर्ट|सारांश/.test(t))return {kind:"report"};
 if(/remind|reminder|याद|कल.*(देख|कर|जाना)|tomorrow/.test(t))return {kind:"reminder",title:text,crop};
 if(/sale|sold|income|bech|बेच|कमाई|आमदनी|आये|मिले/.test(t)&&amount)return {kind:"transaction",txKind:"Income",amount,crop,note:text};
 if(/expense|spent|kharch|खर्च|लगे|खरीदा|buy|diesel|labour|मजदूर/.test(t)&&amount)return {kind:"transaction",txKind:"Expense",amount,crop,note:text};
 let type="Other";
 if(/sinchai|irrigat|पानी|सिंचाई/.test(t))type="Irrigation";
 else if(/sow|plant|बोया|बुवाई|रोपाई/.test(t))type="Sowing";
 else if(/khaad|fertili|खाद|उर्वरक/.test(t))type="Fertilizer";
 else if(/weed|निराई|खरपतवार/.test(t))type="Weeding";
 else if(/spray|छिड़क|छिड़क|दवा/.test(t))type="Spraying";
 else if(/harvest|कटाई|काटा/.test(t))type="Harvesting";
 if(/sinchai|irrigat|पानी|सिंचाई|sow|plant|बोया|बुवाई|रोपाई|khaad|fertili|खाद|उर्वरक|weed|निराई|spray|छिड़क|harvest|कटाई/.test(t))return {kind:"activity",type,crop,note:text,cost:amount};
 return {kind:"unknown",text};
}
function speak(text){if(!("speechSynthesis" in window))return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=lang();u.rate=.92;window.speechSynthesis.speak(u);}
function replyFor(kind,item){const h=lang()==="hi-IN";if(kind==="activity")return h?`${item.crop} की ${item.type} गतिविधि डायरी में दर्ज हो गई है।`:`Your ${item.type.toLowerCase()} activity for ${item.crop} has been saved.`;if(kind==="transaction")return h?`${money(item.amount)} का ${item.txKind==="Income"?"आय":"खर्च"} दर्ज हो गया है।`:`${money(item.amount)} ${item.txKind.toLowerCase()} has been recorded.`;if(kind==="reminder")return h?"रिमाइंडर जोड़ दिया गया है।":"Your reminder has been added.";return h?"मैंने यह बात पूरी तरह नहीं समझी। कृपया फसल और काम बताकर दोबारा कहें।":"I couldn't identify that task. Please mention the crop and activity, or use the forms below.";}
async function processCommand(raw){
 $("transcript").textContent=raw;
 let parsed=null, usedGemini=false;
 try {
  const snapshot={
   activities:(state.activities||[]).slice(0,12).map(a=>({crop:a.crop,type:a.type,note:a.note,date:a.date})),
   transactions:(state.transactions||[]).map(t=>({kind:t.kind,amount:t.amount,crop:t.crop,category:t.category})),
   reminders:(state.reminders||[]).map(r=>({title:r.title,crop:r.crop,due:r.due,done:r.done}))
  };
  parsed=await api("/api/ai-command",{method:"POST",body:JSON.stringify({text:raw,language:lang(),snapshot})});
  usedGemini=parsed.provider==="Gemini";
 } catch(err) {
  if(!/API key is not configured/i.test(err.message)){
   console.warn("Gemini unavailable; using local parser:",err.message);
   toast("Gemini unavailable — using basic command mode.");
  }
  parsed=parseCommand(raw);
  if(parsed){
   if(parsed.kind==="activity") parsed={...parsed,activityType:parsed.type,field:"Voice entry",quantity:"",cost:parsed.cost||0};
   if(parsed.kind==="transaction") parsed={...parsed,transactionType:parsed.txKind,category:parsed.txKind==="Income"?"Crop sale":"Farm expense"};
   if(parsed.kind==="reminder") parsed={...parsed,reminderTitle:parsed.title,dueDate:new Date(Date.now()+86400000).toISOString().slice(0,10)};
   if(parsed.kind==="report"){
    const expenses=(state.transactions||[]).filter(x=>x.kind==="Expense").reduce((a,x)=>a+x.amount,0);
    const income=(state.transactions||[]).filter(x=>x.kind==="Income").reduce((a,x)=>a+x.amount,0);
    parsed.reply=lang()==="hi-IN"?`आपकी दर्ज आय ${money(income)} और खर्च ${money(expenses)} है।`:`Your recorded income is ${money(income)} and expenses are ${money(expenses)}.`;
   }
  }
 }
 if(!parsed)return;
 const reply=String(parsed.reply||"");
 if(parsed.kind==="chat" || parsed.kind==="report"){
  const msg=reply || (parsed.kind==="report" ? "I couldn't prepare that report." : "Please tell me a little more.");
  $("voiceStatus").textContent=msg;speak(msg);return;
 }
 if(parsed.kind==="unknown"){
  const msg=reply || replyFor("unknown",parsed);
  $("voiceStatus").textContent=msg;speak(msg);return;
 }
 if(parsed.kind==="activity" && !parsed.note) parsed.note=raw;
 if(parsed.kind==="transaction" && !(Number(parsed.amount)>0)){
  const local=parseCommand(raw);
  if(local?.kind==="transaction") parsed=local;
  else {const msg=reply||"Please repeat the amount so I can record it correctly."; $("voiceStatus").textContent=msg;speak(msg);return;}
 }
 if(parsed.kind==="reminder" && !parsed.reminderTitle) parsed.reminderTitle=raw;
 const crop=parsed.crop && parsed.crop!=="Not specified" ? parsed.crop : "Not specified";
 const detail=parsed.kind==="activity"
  ? `${parsed.activityType||"Other"} · ${crop} · ${parsed.note}`
  : parsed.kind==="transaction"
   ? `${parsed.transactionType||"Expense"} · ${money(parsed.amount)} · ${crop}`
   : `Reminder · ${parsed.reminderTitle}`;
 await confirmThen(usedGemini?"Confirm AI entry":"Confirm voice entry",detail,async()=>{
  if(parsed.kind==="activity"){
   await api("/api/activities",{method:"POST",body:JSON.stringify({type:parsed.activityType||"Other",crop,note:parsed.note||raw,field:parsed.field||"Voice entry",quantity:parsed.quantity||"",cost:parsed.cost||0})});
  } else if(parsed.kind==="transaction"){
   await api("/api/transactions",{method:"POST",body:JSON.stringify({kind:parsed.transactionType==="Income"?"Income":"Expense",amount:parsed.amount,crop,category:parsed.category||"Other",note:parsed.note||raw})});
  } else if(parsed.kind==="reminder"){
   const due=/^\d{4}-\d{2}-\d{2}$/.test(parsed.dueDate||"")?parsed.dueDate:new Date(Date.now()+86400000).toISOString().slice(0,10);
   await api("/api/reminders",{method:"POST",body:JSON.stringify({title:parsed.reminderTitle||raw,crop,due})});
  }
  await load();
  const msg=reply||replyFor(parsed.kind,parsed);
  $("voiceStatus").textContent=msg;speak(msg);toast(usedGemini?"Gemini understood and saved your entry.":"Voice entry saved.");
 });
}
$("sendCommand").addEventListener("click",async()=>{const v=$("commandInput").value;if(!v.trim())return;try{await processCommand(v);$("commandInput").value="";}catch(e){toast(e.message);}});
$("commandInput").addEventListener("keydown",e=>{if(e.key==="Enter")$("sendCommand").click();});
$("languageSelect").addEventListener("change",async()=>{await api("/api/profile",{method:"PATCH",body:JSON.stringify({language:lang()})});$("voicePrompt").textContent=lang()==="hi-IN"?'Try saying: “Aaj gehun ke khet mein sinchai ki.”':"Try speaking a farm activity in your selected language.";toast("Voice language set to "+languageNames[lang()]);});
function startVoice(){
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){toast("Voice recognition is not available in this browser. Please use Chrome or Edge, or type your command.");$("voiceStatus").textContent="Voice unavailable — type your command";return;}
 if(recognition){recognition.stop();return;}
 recognition=new SR();recognition.lang=lang();recognition.interimResults=false;recognition.maxAlternatives=1;
 $("micButton").classList.add("listening");$("voiceStatus").textContent="Listening… speak now";$("voiceHint").textContent="Tap the mic again or wait for recognition";
 recognition.onresult=e=>{const text=e.results[0][0].transcript;$("transcript").textContent=text;$("voiceStatus").textContent="I heard: "+text;processCommand(text).catch(err=>toast(err.message));};
 recognition.onerror=e=>{toast("Microphone: "+e.error+". You can type instead.");$("voiceStatus").textContent="Try again or type your command";};
 recognition.onend=()=>{$("micButton").classList.remove("listening");recognition=null;};
 recognition.start();
}
$("micButton").addEventListener("click",startVoice);$("heroMic").addEventListener("click",startVoice);
$("dateLabel").textContent=new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long"}).toUpperCase();
$("reminderDue").value=new Date(Date.now()+86400000).toISOString().slice(0,10);
load().catch(e=>{console.error(e);toast("Could not connect to KisanVaani server.");});

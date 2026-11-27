const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

// Load local .env without adding another dependency. Real environment variables win.
const ENV_FILE = path.join(__dirname, ".env");
if (fs.existsSync(ENV_FILE)) {
  for (const line of fs.readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  }
}

const PORT = Number(process.env.PORT || 8080);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "store.json");
const PUBLIC_DIR = path.join(__dirname, "public");
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.7-flash";
fs.mkdirSync(DATA_DIR, { recursive: true });

const initial = {
  profile: { farmerName: "Ramesh", village: "Demo village", language: "hi-IN" },
  activities: [
    { id: crypto.randomUUID(), type: "Irrigation", crop: "Wheat", field: "Field 1", note: "Irrigation completed", date: new Date().toISOString(), quantity: "", cost: 0 },
    { id: crypto.randomUUID(), type: "Fertilizer", crop: "Rice", field: "Field 2", note: "Organic manure applied", date: new Date(Date.now()-86400000).toISOString(), quantity: "2 bags", cost: 600 }
  ],
  reminders: [
    { id: crypto.randomUUID(), title: "Check soil moisture", crop: "Wheat", due: new Date(Date.now()+86400000).toISOString().slice(0,10), done: false }
  ],
  transactions: [
    { id: crypto.randomUUID(), kind: "Expense", category: "Seeds", amount: 450, note: "Vegetable seeds", crop: "Vegetables", date: new Date().toISOString() }
  ]
};
if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
function readStore(){ return JSON.parse(fs.readFileSync(DB_FILE, "utf8")); }
function writeStore(data){ fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2)); }
function send(res, status, body, type="application/json; charset=utf-8"){
  res.writeHead(status, {"Content-Type":type, "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"Content-Type", "Access-Control-Allow-Methods":"GET,POST,PATCH,DELETE,OPTIONS"});
  res.end(type.startsWith("application/json") ? JSON.stringify(body) : body);
}
function body(req){ return new Promise((resolve,reject)=>{let raw=""; req.on("data",c=>{raw+=c;if(raw.length>20000) reject(new Error("Request too large"));}); req.on("end",()=>{try{resolve(raw?JSON.parse(raw):{});}catch(e){reject(e);}});});}
const mime = {".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".ico":"image/x-icon"};

const aiRequests = new Map();
function allowAiRequest(ip) {
  const now = Date.now(), windowMs = 60_000, max = 20;
  const recent = (aiRequests.get(ip) || []).filter(t => now - t < windowMs);
  if (recent.length >= max) return false;
  recent.push(now); aiRequests.set(ip, recent); return true;
}
const intentSchema = {
  type: "OBJECT",
  properties: {
    kind: { type: "STRING", enum: ["activity", "transaction", "reminder", "report", "chat", "unknown"] },
    activityType: { type: "STRING", enum: ["Irrigation", "Sowing", "Fertilizer", "Weeding", "Spraying", "Harvesting", "Other"] },
    crop: { type: "STRING" },
    note: { type: "STRING" },
    field: { type: "STRING" },
    quantity: { type: "STRING" },
    cost: { type: "NUMBER" },
    transactionType: { type: "STRING", enum: ["Income", "Expense"] },
    amount: { type: "NUMBER" },
    category: { type: "STRING" },
    reminderTitle: { type: "STRING" },
    dueDate: { type: "STRING" },
    reply: { type: "STRING" }
  },
  required: ["kind", "activityType", "crop", "note", "field", "quantity", "cost", "transactionType", "amount", "category", "reminderTitle", "dueDate", "reply"]
};

async function understandWithGemini(text, language, snapshot) {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) {
    const err = new Error("Gemini API key is not configured. Add it to the .env file and restart the server.");
    err.status = 503; throw err;
  }
  const today = new Date().toISOString().slice(0,10);
  const prompt = `You are KisanVaani, a careful multilingual farm-record assistant for Indian farmers.
Understand the farmer's message in any Indian language or Hinglish. Reply in the language used by the farmer (use the selected language as a hint: ${language || "hi-IN"}).
Today is ${today}. Current farm snapshot: ${JSON.stringify(snapshot || {})}.
Return exactly one JSON object matching the supplied schema.
Intent rules:
- activity: the farmer reports a completed farm action such as irrigation, sowing, fertilizer, weeding, spraying or harvest. Fill crop, activityType, note. Do not invent missing details. If crop is not stated, use "Not specified".
- transaction: money was earned or spent. Determine Income or Expense, numeric amount in rupees, crop if stated, and category. If amount is missing/unclear, use unknown.
- reminder: farmer asks to remember or schedule a future task. Set reminderTitle. Resolve relative dates from today; if no clear date, use tomorrow.
- report: asks about their own diary, income, expenses, reminders or farm records. Use supplied snapshot only; do not invent records.
- chat: general farming question or conversation that does not request a record. Give concise, practical, cautious guidance. Do not prescribe pesticide brands/doses or claim a diagnosis. For disease, pesticide, fertilizer dosage or safety questions, recommend local KVK/agriculture officer/official label confirmation.
- unknown: insufficient information or unrelated request.
Never create a record for a question. For chat/report, put the answer in reply. For record intents, reply with a short confirmation in the farmer's language.
All numeric fields must be 0 if unknown. Keep reply under 120 words.`;
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: "You classify farmer utterances and produce safe, structured JSON. Never fabricate farm records or agronomic facts." }] },
      contents: [{ role: "user", parts: [{ text: prompt + "\n\nFarmer message: " + text }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: intentSchema,
        maxOutputTokens: 700
      }
    }),
    signal: AbortSignal.timeout(25000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = payload.error?.message || `Gemini API returned HTTP ${response.status}`;
    const err = new Error(detail); err.status = response.status === 429 ? 429 : 502; throw err;
  }
  const raw = payload.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
  if (!raw) throw new Error("Gemini returned an empty response. Please try again.");
  let result;
  try { result = JSON.parse(raw); } catch { throw new Error("Gemini response could not be read. Please try again."); }
  result.crop = String(result.crop || "Not specified").slice(0,60);
  result.note = String(result.note || text).slice(0,300);
  result.reply = String(result.reply || "I understood your message.").slice(0,700);
  result.cost = Math.max(0, Number(result.cost) || 0);
  result.amount = Math.max(0, Number(result.amount) || 0);
  return result;
}

const server = http.createServer(async (req,res)=>{
  if(req.method==="OPTIONS") return send(res,204,{});
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if(url.pathname==="/api/health") return send(res,200,{ok:true,app:"KisanVaani",version:"1.1.0",aiEnabled:Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),model:GEMINI_MODEL});
    if(url.pathname==="/api/ai-command" && req.method==="POST"){
      const ip = req.socket.remoteAddress || "unknown";
      if(!allowAiRequest(ip)) return send(res,429,{error:"Too many AI requests. Please wait one minute and try again."});
      const b=await body(req);
      const text=String(b.text||"").trim();
      if(!text) return send(res,400,{error:"Please enter or speak a message first."});
      if(text.length>1500) return send(res,400,{error:"Please keep the message under 1500 characters."});
      const result=await understandWithGemini(text,String(b.language||"hi-IN"),b.snapshot||{});
      return send(res,200,{...result,provider:"Gemini",model:GEMINI_MODEL});
    }
    if(url.pathname==="/api/state" && req.method==="GET") return send(res,200,readStore());
    if(url.pathname==="/api/activities" && req.method==="POST"){
      const b=await body(req); if(!b.type || !b.crop || !b.note) return send(res,400,{error:"type, crop and note are required"});
      const s=readStore(); const item={id:crypto.randomUUID(),type:String(b.type).slice(0,40),crop:String(b.crop).slice(0,60),field:String(b.field||"Main field").slice(0,60),note:String(b.note).slice(0,300),quantity:String(b.quantity||"").slice(0,60),cost:Math.max(0,Number(b.cost)||0),date:b.date||new Date().toISOString()};
      s.activities.unshift(item); writeStore(s); return send(res,201,item);
    }
    if(url.pathname==="/api/transactions" && req.method==="POST"){
      const b=await body(req); const amount=Number(b.amount);
      if(!Number.isFinite(amount)||amount<=0) return send(res,400,{error:"Enter an amount greater than zero"});
      const s=readStore(); const item={id:crypto.randomUUID(),kind:b.kind==="Income"?"Income":"Expense",category:String(b.category||"Other").slice(0,40),amount,crop:String(b.crop||"All crops").slice(0,60),note:String(b.note||"").slice(0,200),date:new Date().toISOString()};
      s.transactions.unshift(item); writeStore(s); return send(res,201,item);
    }
    if(url.pathname==="/api/reminders" && req.method==="POST"){
      const b=await body(req); if(!b.title||!b.due) return send(res,400,{error:"Reminder title and date are required"});
      const s=readStore(); const item={id:crypto.randomUUID(),title:String(b.title).slice(0,120),crop:String(b.crop||"All crops").slice(0,60),due:b.due,done:false};
      s.reminders.unshift(item); writeStore(s); return send(res,201,item);
    }
    const reminderMatch=url.pathname.match(/^\/api\/reminders\/([^/]+)$/);
    if(reminderMatch && req.method==="PATCH"){
      const s=readStore(), item=s.reminders.find(x=>x.id===reminderMatch[1]); if(!item) return send(res,404,{error:"Reminder not found"});
      const b=await body(req); item.done=Boolean(b.done); writeStore(s); return send(res,200,item);
    }
    if(url.pathname==="/api/profile" && req.method==="PATCH"){
      const b=await body(req), s=readStore(); s.profile={...s.profile,...b}; writeStore(s); return send(res,200,s.profile);
    }
    const safePath=path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
    const filePath=path.join(PUBLIC_DIR, safePath==="/"?"index.html":safePath);
    if(!filePath.startsWith(PUBLIC_DIR)) return send(res,403,{error:"Forbidden"});
    let target=filePath;
    if(url.pathname==="/" || !path.extname(url.pathname)) target=path.join(PUBLIC_DIR,"index.html");
    if(!fs.existsSync(target) || fs.statSync(target).isDirectory()) return send(res,404,{error:"Not found"});
    res.writeHead(200,{"Content-Type":mime[path.extname(target)]||"application/octet-stream"});
    fs.createReadStream(target).pipe(res);
  } catch(err){
    console.error("Request error:",err.message);
    send(res,err.status||500,{error:err.message||"Server error"});
  }
});
server.listen(PORT,"0.0.0.0",()=>console.log(`KisanVaani running on http://localhost:${PORT} | Gemini ${process.env.GEMINI_API_KEY||process.env.GOOGLE_API_KEY?"enabled":"not configured"}`));

import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,collection,doc,getDoc,getDocs,addDoc,query,where,orderBy,limit,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ====== admin.html এর মতো একই Firebase কনফিগ ======
const firebaseConfig = {
  apiKey: "AIzaSyAXEM0bVIGQ9PGWBRX1dCupCVjcEpQXwNg",
  authDomain: "sobarpathshala-b080a.firebaseapp.com",
  projectId: "sobarpathshala-b080a",
  storageBucket: "sobarpathshala-b080a.firebasestorage.app",
  messagingSenderId: "133222846688",
  appId: "1:133222846688:web:d98f954be222967e4f0085"
};
// ===================================================

const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safe = u => /^https?:\/\//i.test(u || "") ? u : "#";
const L = {note:"নোট",video:"ভিডিও",course:"কোর্স",creative:"সৃজনশীল",short:"সংক্ষিপ্ত",mcq:"এমসিকিউ",none:"",general:"সাধারণ",important:"গুরুত্বপূর্ণ",scholarship:"বৃত্তি"};
const SUBJECTS = ["বাংলা","ইংরেজি","গণিত","বিজ্ঞান","বাংলাদেশ ও বিশ্বপরিচয়","ধর্ম ও নৈতিক শিক্ষা","আইসিটি","অন্যান্য"];
const F = {
  classNo:["৫","৬","৭","৮"], subject:SUBJECTS,
  type:[["note","নোট"],["video","ভিডিও"]],
  format:[["creative","সৃজনশীল"],["short","সংক্ষিপ্ত প্রশ্ন"],["mcq","এমসিকিউ"]],
  purpose:[["important","গুরুত্বপূর্ণ"],["scholarship","বৃত্তি পরীক্ষা"],["general","সাধারণ"]],
  access:[["free","ফ্রি"],["paid","পেইড"]]
};
const FN = {classNo:"সব ক্লাস",subject:"সব বিষয়",type:"সব ধরন",format:"সব ফরম্যাট",purpose:"সব উদ্দেশ্য",access:"ফ্রি ও পেইড"};
const keys = Object.keys(F);

let all = [], courses = [], me = null, bought = new Set(), pending = new Set(), cfg = {}, buying = null;
function toast(t){const m=$("toast");m.textContent=t;m.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>m.hidden=true,3000)}

// ---------- ফিল্টার ----------
$("filters").innerHTML = keys.map(k =>
  `<select id="f_${k}"><option value="">${FN[k]}</option>` +
  F[k].map(o => { const [v,l] = Array.isArray(o) ? o : [o,o]; return `<option value="${v}">${l}</option>`; }).join("") +
  `</select>`).join("");
$("filters").addEventListener("change", render);
$("q").addEventListener("input", render);

// ---------- কনটেন্ট কার্ড ----------
function render(){
  renderCourses();
  const q = $("q").value.trim().toLowerCase();
  const sel = {}; keys.forEach(k => sel[k] = $("f_"+k).value);
  const list = all.filter(c =>
    keys.every(k => !sel[k] || c[k] === sel[k]) &&
    (!q || (c.title + " " + (c.desc || "")).toLowerCase().includes(q)));
  $("count").textContent = list.length + "টি পাওয়া গেছে";
  $("cards").innerHTML = list.length ? list.map(c => {
    const paid = c.access === "paid";
    let act;
    if(!paid) act = `<a class="b" href="${esc(safe(c.fileUrl))}" target="_blank" rel="noopener">খুলুন</a>`;
    else if(bought.has(c.id)) act = `<button class="b" data-open="${c.id}">খুলুন</button>`;
    else if(pending.has(c.id)) act = `<button class="b off" disabled>যাচাই চলছে</button>`;
    else act = `<button class="b gold" data-buy="${c.id}">কিনুন ৳${esc(c.price)}</button>`;
    return `<article class="card">
      <div class="tags"><span class="tag ${paid?"paid":""}">${paid?"পেইড":"ফ্রি"}</span><span class="tag">ক্লাস ${esc(c.classNo)}</span><span class="tag">${esc(c.subject)}</span>
      <span class="tag">${L[c.type]||""}</span>${c.format!=="none"?`<span class="tag">${L[c.format]||""}</span>`:""}<span class="tag">${L[c.purpose]||""}</span></div>
      <h3>${esc(c.title)}</h3><p>${esc(c.desc)}</p>${act}</article>`;
  }).join("") : `<p class="empty">এই ফিল্টারে কিছু পাওয়া যায়নি। অন্য ক্লাস বা বিষয় বেছে দেখুন।</p>`;
}
// ---------- কোর্স কার্ড ----------
function renderCourses(){
  const k = $("f_classNo").value, s = $("f_subject").value;
  const list = courses.filter(c => (!k || c.classNo === k) && (!s || c.allSubjects || (c.subjects || []).includes(s)));
  $("courses").innerHTML = list.length ? `<h2 class="sec">কোর্স</h2><div class="grid">` + list.map(c => {
    let act;
    if(bought.has(c.id)) act = `<button class="b" data-open="${c.id}">কোর্সে ঢুকুন</button>`;
    else if(pending.has(c.id)) act = `<button class="b off" disabled>যাচাই চলছে</button>`;
    else act = `<button class="b gold" data-buy="${c.id}">ভর্তি হন ৳${esc(c.price)}</button>`;
    return `<article class="card">${c.coverImg ? `<img class="cover" src="${esc(safe(c.coverImg))}" alt="">` : ""}
      <div class="tags"><span class="tag paid">কোর্স</span><span class="tag">ক্লাস ${esc(c.classNo)}</span><span class="tag">${c.allSubjects ? "সব বিষয়" : esc((c.subjects || []).join(", "))}</span></div>
      <h3>${esc(c.name)}</h3><p>${esc(c.desc)}</p>
      ${c.routine || c.routineImg ? `<details><summary>রুটিন দেখুন</summary>${c.routine ? `<pre>${esc(c.routine)}</pre>` : ""}${c.routineImg ? `<img class="cover" src="${esc(safe(c.routineImg))}" alt="রুটিন">` : ""}</details>` : ""}
      ${act}</article>`;
  }).join("") + `</div>` : "";
}
function clickHandler(e){
  const b = e.target.dataset.buy, o = e.target.dataset.open;
  if(b){
    const c = all.find(x => x.id === b) || courses.find(x => x.id === b);
    buying = {id:c.id, title:c.title || c.name, price:c.price};
    me ? openPay() : openAuth("কিনতে হলে আগে লগইন বা রেজিস্ট্রেশন করুন।");
  }
  if(o) openPaid(o);
}
$("cards").onclick = clickHandler;
$("courses").onclick = clickHandler;
async function openPaid(id){
  const w = window.open("", "_blank");
  try{
    const s = await getDoc(doc(db,"paid_files",id));
    if(!s.exists()) throw new Error("none");
    w.location.href = safe(s.data().url);
  }catch(err){ if(w) w.close(); toast("খোলা যায়নি। অনুমোদন হয়েছে কি না দেখুন।"); }
}

// ---------- লগইন ----------
function openAuth(msg){ $("aMsg").textContent = msg || ""; $("aErr").textContent = ""; $("authBox").hidden = false; }
$("loginBtn").onclick = () => me ? signOut(auth) : openAuth("");
document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => $(b.dataset.close).hidden = true);
const authMsg = c => ({"auth/invalid-credential":"ইমেইল বা পাসওয়ার্ড ভুল।","auth/wrong-password":"ইমেইল বা পাসওয়ার্ড ভুল।","auth/user-not-found":"এই ইমেইলে অ্যাকাউন্ট নেই।","auth/email-already-in-use":"এই ইমেইল আগেই ব্যবহার হয়েছে, লগইন করুন।","auth/weak-password":"পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন।","auth/invalid-email":"ইমেইল সঠিক নয়।"}[c] || "আবার চেষ্টা করুন।");
async function authDo(fn){
  $("aErr").textContent = "";
  try{
    await fn(auth, $("aEm").value.trim(), $("aPw").value);
    me = auth.currentUser; $("authBox").hidden = true;
    if(buying) openPay();
  }catch(e){ $("aErr").textContent = authMsg(e.code); }
}
$("doLogin").onclick = () => authDo(signInWithEmailAndPassword);
$("doReg").onclick = () => authDo(createUserWithEmailAndPassword);
onAuthStateChanged(auth, u => { me = u; $("loginBtn").textContent = u ? "লগআউট" : "লগইন"; loadMine(); });

async function loadMine(){
  bought = new Set(); pending = new Set();
  if(me){
    try{
      const [p, r] = await Promise.all([
        getDocs(query(collection(db,"purchases"), where("uid","==",me.uid))),
        getDocs(query(collection(db,"payment_requests"), where("uid","==",me.uid)))
      ]);
      p.forEach(d => bought.add(d.data().contentId));
      r.forEach(d => { const x = d.data(); if(x.status === "pending") pending.add(x.contentId); });
    }catch(e){}
  }
  render();
}

// ---------- পেমেন্ট অনুরোধ ----------
function openPay(){
  $("payTitle").textContent = buying.title + " – ৳" + buying.price;
  $("payNums").innerHTML = (cfg.bkash ? `বিকাশ (সেন্ড মানি): <b>${esc(cfg.bkash)}</b><br>` : "") + (cfg.nagad ? `নগদ (সেন্ড মানি): <b>${esc(cfg.nagad)}</b>` : "") || "পেমেন্ট নম্বর শিগগিরই দেওয়া হবে।";
  $("payBox").hidden = false;
}
$("payForm").onsubmit = async e => {
  e.preventDefault();
  const v = id => $(id).value.trim();
  try{
    await addDoc(collection(db,"payment_requests"), {
      uid: me.uid, contentId: buying.id, contentTitle: buying.title,
      name: v("pName"), phone: v("pPhone"), method: v("pMethod"), trxId: v("pTrx"),
      status: "pending", createdAt: serverTimestamp()
    });
    pending.add(buying.id); $("payBox").hidden = true; $("payForm").reset(); render();
    toast("অনুরোধ পাঠানো হয়েছে। যাচাই হলে কনটেন্ট খুলে যাবে।");
  }catch(err){ toast("পাঠানো যায়নি, আবার চেষ্টা করুন।"); }
};

// ---------- বিজ্ঞাপন ----------
function showAd(slot, a){
  const box = $("ad-" + slot);
  if(!box || !a.on) return;
  box.innerHTML = "";
  if(a.img){
    const l = document.createElement("a");
    l.href = safe(a.link); l.target = "_blank"; l.rel = "noopener sponsored";
    const i = document.createElement("img"); i.src = safe(a.img); i.alt = "বিজ্ঞাপন";
    l.appendChild(i); box.appendChild(l);
  }
  if(a.code){
    // বিজ্ঞাপনের কোড আলাদা সুরক্ষিত ফ্রেমে চলে, যাতে সাইটের পেজ বা ইউজারের লগইনে হাত দিতে না পারে
    const f = document.createElement("iframe");
    f.setAttribute("sandbox","allow-scripts allow-popups allow-popups-to-escape-sandbox");
    f.setAttribute("scrolling","no");
    f.style.cssText = "width:100%;border:0;display:block;height:" + (Number(a.height) || 260) + "px";
    const test = /[?&]adtest=1/.test(location.search);   // পরীক্ষার মোড: সাইটের ঠিকানার শেষে ?adtest=1 দিলে ফ্রেম লাল ডটেড দাগে দেখা যায়
    if(test) f.style.outline = "2px dashed red";
    f.srcdoc = '<!DOCTYPE html><html><body style="margin:0;text-align:center">' + (test ? '<div style="font:12px sans-serif;color:#b00;text-align:left">[adtest] ' + slot + '</div>' : '') + a.code + '</body></html>';
    box.appendChild(f);
  }
}

// ---------- সাইট সেটিংস ----------
function applySettings(){
  $("siteName").textContent = cfg.siteName || "সবার পাঠশালা";
  if(cfg.notice){ $("notice").textContent = cfg.notice; $("notice").hidden = false; }
  const links = [["whatsapp","হোয়াটসঅ্যাপ"],["facebook","ফেসবুক"],["youtube","ইউটিউব"]]
    .filter(([k]) => cfg[k]).map(([k,n]) => `<a href="${esc(k==="whatsapp" && !/^http/.test(cfg[k]) ? "https://wa.me/88" + cfg[k].replace(/\D/g,"") : safe(cfg[k]))}" target="_blank" rel="noopener">${n}</a>`);
  $("links").innerHTML = links.join(" · ");
}

// ---------- শুরু ----------
(async () => {
  try{ const s = await getDoc(doc(db,"settings","site")); if(s.exists()){ cfg = s.data(); applySettings(); } }catch(e){}
  try{ const a = await getDocs(collection(db,"ads")); a.forEach(d => showAd(d.id, d.data())); }catch(e){}
  try{
    const s = await getDocs(query(collection(db,"contents"), orderBy("createdAt","desc"), limit(300)));
    all = s.docs.map(d => ({id:d.id, ...d.data()}));
  }catch(e){ $("cards").innerHTML = `<p class="empty">কনটেন্ট লোড হয়নি। পরে আবার চেষ্টা করুন।</p>`; return; }
  try{
    const c = await getDocs(query(collection(db,"courses"), orderBy("createdAt","desc"), limit(100)));
    courses = c.docs.map(d => ({id:d.id, ...d.data()}));
  }catch(e){}
  render();
})();

/* Prairie Driver: online accounts (Firebase). Each driver signs in; entries and settings save to their account.
   Real routes, students and saved quick routes are NOT sent online: they stay on the phone.
   If config.js has no Firebase settings, the app runs on the phone only, as before. */
(function(){
const CFG=window.PD_FIREBASE;if(!CFG||!CFG.apiKey)return;
const V="10.14.1",B="https://www.gstatic.com/firebasejs/"+V+"/";
const load=src=>new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>no(new Error("load "+src));document.head.appendChild(s)});
let ready=(async()=>{await load(B+"firebase-app-compat.js");await Promise.all([load(B+"firebase-auth-compat.js"),load(B+"firebase-firestore-compat.js")]);
  firebase.initializeApp(CFG);const fs=firebase.firestore();
  try{fs.settings({ignoreUndefinedProperties:true,cacheSizeBytes:firebase.firestore.CACHE_SIZE_UNLIMITED,merge:true})}catch(e){}
  try{await fs.enablePersistence({synchronizeTabs:true})}catch(e){} /* works with no signal; syncs when back online */
  return{auth:firebase.auth(),fs}})();
/* ---- sign-in screen ---- */
function signInUI(auth){return new Promise(res=>{
  const d=document.createElement("div");d.id="signin";d.innerHTML=`<form id="siF" autocomplete="on">
  <h2>Prairie Driver</h2><p id="siSub">Sign in so your hours save to your account.</p>
  <div id="siNameW" hidden><label for="siName">Your name</label><input id="siName" autocomplete="name"></div>
  <label for="siEmail">Email</label><input id="siEmail" type="email" autocomplete="email" required>
  <label for="siPw">Password</label><input id="siPw" type="password" autocomplete="current-password" minlength="6" required>
  <p id="siErr"></p>
  <button class="btn y" id="siGo" type="submit">Sign in</button>
  <button class="linkbtn2" id="siMode" type="button">New driver? Create an account</button>
  <button class="linkbtn2" id="siForgot" type="button">Forgot password</button></form>`;document.body.appendChild(d);
  let create=false;const $=i=>document.getElementById(i),err=m=>$("siErr").textContent=m;
  const msg=e=>({"auth/invalid-credential":"Email or password is wrong.","auth/wrong-password":"Email or password is wrong.","auth/user-not-found":"No account with that email. Tap Create an account.","auth/email-already-in-use":"That email already has an account. Sign in instead.","auth/weak-password":"Password needs at least 6 characters.","auth/invalid-email":"That email doesn't look right.","auth/network-request-failed":"No internet. Try again when you have signal.","auth/too-many-requests":"Too many tries. Wait a minute and try again."}[e.code]||e.message);
  $("siMode").onclick=()=>{create=!create;$("siNameW").hidden=!create;$("siGo").textContent=create?"Create account":"Sign in";$("siMode").textContent=create?"Already have an account? Sign in":"New driver? Create an account";$("siPw").autocomplete=create?"new-password":"current-password";err("")};
  $("siForgot").onclick=async()=>{const em=$("siEmail").value.trim();if(!em)return err("Type your email first.");try{await auth.sendPasswordResetEmail(em);err("Reset email sent. Check your inbox.")}catch(e){err(msg(e))}};
  $("siF").onsubmit=async ev=>{ev.preventDefault();err("");$("siGo").disabled=true;const em=$("siEmail").value.trim(),pw=$("siPw").value;
    try{if(create){const c=await auth.createUserWithEmailAndPassword(em,pw);const nm=$("siName").value.trim();if(nm)await c.user.updateProfile({displayName:nm})}else await auth.signInWithEmailAndPassword(em,pw);d.remove();res()}
    catch(e){err(msg(e))}$("siGo").disabled=false}});}
const userP=ready.then(({auth})=>new Promise(res=>{let first=true;auth.onAuthStateChanged(async u=>{if(u){res(u);return}if(first){first=false;await signInUI(auth)}})}));
/* ---- the same small interface the app already uses (db + user) ---- */
function mapCol(p){const m=p.match(/^data\/users\/([^/]+)$/);if(m)return"users/"+m[1]+"/entries";if(/^data\/quick\//.test(p))return null;return p}
function mapDoc(p){const i=p.lastIndexOf("/");const c=mapCol(p.slice(0,i));return c?c+"/"+p.slice(i+1):null}
const local={onSnapshot(){return()=>{}},set:async()=>{},delete:async()=>{}};
function dbApi(fs){return{
  collection:p=>{const c=mapCol(p);return c?{onSnapshot:(cb,er)=>fs.collection(c).onSnapshot({includeMetadataChanges:false},cb,er)}:local},
  doc:p=>{const d=mapDoc(p);return d?{set:o=>fs.doc(d).set(JSON.parse(JSON.stringify(o))),delete:()=>fs.doc(d).delete(),get:async()=>{const s=await fs.doc(d).get();return s.exists?s.data():null}}:local}}}
async function isAdmin(fs){try{await fs.collection("adminCheck").limit(1).get();return true}catch(e){return false}}
const api={
  db:async()=>{const {fs}=await ready;await userP;return dbApi(fs)},
  user:async()=>{const u=await userP;const {fs}=await ready;return{id:async()=>u.uid,name:async()=>u.displayName||u.email,email:async()=>u.email,canEdit:()=>isAdmin(fs)}}};
window.claude={use:n=>api[n]?api[n]().catch(()=>null):Promise.resolve(null)};
window.PDCLOUD={signOut:async()=>{const {auth}=await ready;await auth.signOut();location.reload()},user:()=>userP,ready};
/* show who is signed in, with sign out */
userP.then(u=>{const w=document.getElementById("who");if(w){w.innerHTML="";const b=document.createElement("button");b.className="whob";b.textContent=(u.displayName||u.email).split(" ")[0]+" · Sign out";b.onclick=()=>{if(confirmSignOut())PDCLOUD.signOut()};w.appendChild(b)}});
function confirmSignOut(){return window.confirm?window.confirm("Sign out of Prairie Driver?"):true}
})();

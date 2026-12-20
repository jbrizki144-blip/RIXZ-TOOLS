import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
let mode = "login";
let selectedPlan = "weekly";
const prices = { weekly: 2000, monthly: 5000 };
const rupiah = n => new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n || 0);
const message = (id, text, error=false) => { $(id).textContent=text; $(id).style.color=error?"#ff9a9a":"#4de1d2"; };

document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>{
  mode=btn.dataset.tab;
  document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===btn));
  $("authTitle").textContent=mode==="login"?"Selamat datang":"Buat akun baru";
  $("authDesc").textContent=mode==="login"?"Masuk ke akun Rixz Hosting.":"Daftar dahulu untuk mulai memesan.";
  $("authSubmit").textContent=mode==="login"?"Masuk":"Daftar";
  message("authMessage","");
}));

$("authForm").addEventListener("submit",async e=>{
  e.preventDefault(); $("authSubmit").disabled=true;
  const email=$("email").value.trim(), password=$("password").value;
  const result=mode==="login"
    ? await supabase.auth.signInWithPassword({email,password})
    : await supabase.auth.signUp({email,password});
  $("authSubmit").disabled=false;
  if(result.error){message("authMessage",result.error.message,true);return;}
  if(mode==="register" && !result.data.session){
    message("authMessage","Pendaftaran berhasil. Cek email untuk verifikasi, lalu masuk.");
  } else { message("authMessage","Berhasil."); await loadApp(); }
});

async function loadApp(){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session){$("authView").classList.remove("hidden");$("appView").classList.add("hidden");$("logoutBtn").classList.add("hidden");return;}
  $("authView").classList.add("hidden");$("appView").classList.remove("hidden");$("logoutBtn").classList.remove("hidden");
  $("userEmail").textContent=session.user.email||"Akun";
  await refreshDashboard();
}
async function refreshDashboard(){
  const [{data:wallet,error:wErr},{data:orders,error:oErr}] = await Promise.all([
    supabase.from("wallets").select("balance").maybeSingle(),
    supabase.from("hosting_orders").select("id,customer_name,panel_name,plan,status,created_at").order("created_at",{ascending:false}).limit(20)
  ]);
  if(wErr) console.error(wErr);
  $("balance").textContent=rupiah(wallet?.balance||0);
  if(oErr){$("ordersList").textContent="Gagal memuat pesanan: "+oErr.message;return;}
  $("orderCount").textContent=orders?.length||0;
  $("ordersList").innerHTML=orders?.length?orders.map(o=>`
    <div class="order-row"><div><b>${escapeHtml(o.panel_name)}</b><div class="muted">${escapeHtml(o.customer_name)} • ${o.plan==="weekly"?"Mingguan":"Bulanan"} • ${new Date(o.created_at).toLocaleDateString("id-ID")}</div></div><span class="status">${escapeHtml(o.status)}</span></div>`).join(""):"Belum ada pesanan.";
}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
document.querySelectorAll(".nav-btn").forEach(btn=>btn.addEventListener("click",()=>{
  document.querySelectorAll(".nav-btn").forEach(x=>x.classList.toggle("active",x===btn));
  document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden"));
  $("page-"+btn.dataset.page).classList.remove("hidden");
}));
document.querySelectorAll("[data-plan]").forEach(btn=>btn.addEventListener("click",()=>{
  selectedPlan=btn.dataset.plan;$("plan").value=selectedPlan;
  document.querySelector('[data-page="buy"]').click();
  $("customerName").focus();
}));
$("plan").addEventListener("change",e=>selectedPlan=e.target.value);
$("depositForm").addEventListener("submit",async e=>{
  e.preventDefault();const amount=Number($("depositAmount").value);
  if(!Number.isInteger(amount)||amount<2000){message("depositMessage","Minimal isi saldo Rp2.000.",true);return;}
  const {error}=await supabase.from("deposit_requests").insert({amount,note:$("depositNote").value.trim()||null});
  if(error){message("depositMessage",error.message,true);return;}
  $("depositForm").reset();message("depositMessage","Permintaan saldo terkirim. Menunggu verifikasi admin.");
});
$("orderForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const customer_name=$("customerName").value.trim(), whatsapp=$("whatsapp").value.trim(), panel_name=$("panelName").value.trim(), plan=$("plan").value;
  if(panel_name.length<5){message("orderMessage","Nama panel minimal 5 karakter.",true);return;}
  if(!/^[0-9+() -]{8,20}$/.test(whatsapp)){message("orderMessage","Nomor WhatsApp tidak valid.",true);return;}
  const {data,error}=await supabase.rpc("place_hosting_order",{p_customer_name:customer_name,p_whatsapp:whatsapp,p_panel_name:panel_name,p_plan:plan});
  if(error){message("orderMessage",error.message,true);return;}
  $("orderForm").reset();$("plan").value="weekly";selectedPlan="weekly";
  message("orderMessage","Pesanan berhasil dibuat. ID pesanan: "+data);
  await refreshDashboard();
});
$("refreshBtn").addEventListener("click",refreshDashboard);
$("logoutBtn").addEventListener("click",async()=>{await supabase.auth.signOut();await loadApp();});
supabase.auth.onAuthStateChange(()=>{loadApp();});
loadApp();

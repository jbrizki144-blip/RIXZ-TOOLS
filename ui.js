export function showLoader() { document.getElementById("loader")?.classList.remove("hidden"); }
export function hideLoader() { document.getElementById("loader")?.classList.add("hidden"); }
export function toast(msg, type = "info") {
  const t = document.createElement("div");
  t.textContent = msg;
  t.style.cssText = `position:fixed;top:20px;right:20px;padding:14px 20px;border-radius:12px;z-index:99999;
    background:${type === "err" ? "#ef4444" : type === "ok" ? "#22c55e" : type === "warn" ? "#f59e0b" : "#3b82f6"};
    color:#fff;box-shadow:0 10px 30px rgba(0,0,0,.5);animation:fade .3s;font-size:14px;max-width:320px`;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}
export function toggleSidebar() { document.querySelector(".sidebar")?.classList.toggle("open"); }

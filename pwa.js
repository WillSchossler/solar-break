// The game also runs directly from disk, without an install flow.
if (location.protocol === "https:" || ["localhost","127.0.0.1"].includes(location.hostname)) {
  const install = document.getElementById("installApp");
  const notice = document.getElementById("updateNotice");
  const apply = document.getElementById("applyUpdate");
  const standalone = matchMedia("(display-mode: standalone)");
  let promptEvent, applying = false, pending = null;

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    promptEvent = event;
    install.hidden = standalone.matches;
  });
  window.addEventListener("appinstalled", () => {
    promptEvent = null;
    install.hidden = true;
  });
  install.onclick = async () => {
    if (!promptEvent) return;
    const event = promptEvent;
    promptEvent = null;
    install.hidden = true;
    try {
      await event.prompt();
      await event.userChoice;
    } catch (error) {
      console.warn("Install prompt unavailable", error);
    }
  };

  if ("serviceWorker" in navigator && window.isSecureContext) {
    const workers = navigator.serviceWorker;
    let controlled = !!workers.controller;
    function showUpdate(worker) {
      pending = worker;
      notice.hidden = false;
    }
    workers.addEventListener("controllerchange", () => {
      // Never reload another tab's match or an immersive session.
      if (controlled) {
        if (applying && !window.horizon && !document.getElementById("home").hidden)
          location.reload();
        else showUpdate(null);
      }
      controlled = true;
    });
    document.getElementById("laterUpdate").onclick = () => {notice.hidden = true};
    apply.onclick = () => {
      if (window.horizon || document.getElementById("home").hidden) return;
      if (!pending || pending.state !== "installed") return location.reload();
      applying = true;
      pending.postMessage("apply-update");
    };
    workers.register("./sw.js", {scope:"./",updateViaCache:"none"}).then(reg => {
      if (reg.waiting && workers.controller) showUpdate(reg.waiting);
      function watch(worker) {
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed" && workers.controller) showUpdate(worker);
        });
      }
      watch(reg.installing);
      reg.addEventListener("updatefound", () => watch(reg.installing));
      const check = () => {
        if (navigator.onLine && !document.hidden && !reg.installing && !reg.waiting)
          reg.update().catch(() => {});
      };
      window.addEventListener("online",check);
      document.addEventListener("visibilitychange",check);
      setInterval(check, 3600000);
    }).catch(error => console.warn("Offline cache unavailable", error));
  }
}

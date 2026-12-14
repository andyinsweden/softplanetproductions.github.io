(function () {
  "use strict";
  const key = "softplanet_analytics_consent_v1";
  const id = "GTM-TBPSGRW9";
  let choice = null;
  try { choice = localStorage.getItem(key); } catch (_) {}
  let loaded = false;
  function start() {
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    function gtag(){ window.dataLayer.push(arguments); }
    gtag("consent","default",{analytics_storage:"granted",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"});
    window.dataLayer.push({"gtm.start":Date.now(),event:"gtm.js"});
    const tag = document.createElement("script");
    tag.async = true;
    tag.src = "https://www.googletagmanager.com/gtm.js?id=" + id;
    document.head.appendChild(tag);
    document.addEventListener("click",function(e){
      const link = e.target.closest && e.target.closest("a[href]");
      if (!link) return;
      try {
        const url = new URL(link.href);
        if (link.dataset.instrument && url.hostname === "europe.yamaha.com") {
          window.dataLayer.push({event:"equipment_click",product_model:link.dataset.instrument,link_type:"manufacturer",link_url:url.origin+url.pathname,page_path:location.pathname,page_language:document.documentElement.lang});
        }
        if (url.hostname === "www.udemy.com" && url.pathname.startsWith("/course/modern-piano-improvisation-2026/")) {
          window.dataLayer.push({event:"udemy_click",link_url:url.origin+url.pathname,page_path:location.pathname});
        }
      } catch (_) {}
    });
  }
  function save(value) {
    choice = value;
    try { localStorage.setItem(key,value); } catch (_) {}
  }
  if (choice === "accepted") start();
  function ui() {
    const panel = document.createElement("section");
    panel.setAttribute("aria-label","Analytics privacy preferences");
    panel.style.cssText = "position:fixed;bottom:1rem;left:1rem;right:1rem;max-width:34rem;z-index:10000;background:#20242a;color:#fff;padding:1rem;border-radius:.65rem;box-shadow:0 3px 15px #0005;font:inherit";
    const text = document.createElement("p");
    text.textContent = "Allow optional Google Analytics to help us improve our website? Advertising cookies are not enabled by this choice. You can change your preference at any time.";
    panel.appendChild(text);
    const buttons = document.createElement("div");
    buttons.style.cssText="display:flex;gap:.6rem;flex-wrap:wrap;margin-top:.75rem";
    function button(label,fn) {
      const b=document.createElement("button");b.type="button";b.textContent=label;
      b.style.cssText="padding:.55rem .85rem;border:1px solid #ccc;border-radius:.35rem;background:#fff;color:#171717;cursor:pointer;font:inherit";
      b.addEventListener("click",fn);return b;
    }
    const accept=button("Accept analytics",function(){save("accepted");start();panel.hidden=true;});
    const reject=button("Reject analytics",function(){const wasAccepted=choice==="accepted";save("rejected");panel.hidden=true;if(wasAccepted){window.dataLayer.push(["consent","update",{analytics_storage:"denied",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"}]);document.cookie.split(";").forEach(function(c){const n=c.split("=")[0].trim();if(/^_ga($|_)|^_gid$|^_gat/.test(n)){["", ";domain="+location.hostname,";domain=.softplanetproductions.com"].forEach(function(d){document.cookie=n+"=;Max-Age=0;path=/"+d;});}});location.reload();}});
    buttons.append(accept,reject);panel.appendChild(buttons);
    panel.hidden=choice==="accepted"||choice==="rejected";
    const prefs=button("Analytics preferences",function(){panel.hidden=!panel.hidden;});
    prefs.style.cssText+=";font-size:.8rem;margin:.75rem auto;display:block;";
    (document.querySelector("footer")||document.body).appendChild(prefs);
    document.body.appendChild(panel);
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",ui);else ui();
})();
(() => {
  'use strict';
  const api = {
    'https://wizardshowdown.com':'https://ws.wizardshowdown.com',
    'http://127.0.0.1:8050':'http://127.0.0.1:8787',
    'http://localhost:8050':'http://localhost:8787'
  }[location.origin];
  if (!api || window.top !== window || !crypto.randomUUID) return;
  const path = location.pathname.replace(/index\.html$/, '');
  const settings = document.getElementById('analytics-settings');
  const consent = 'wsd.analytics', tab = 'wsd.visit', association = 'wsd.includeWizard';
  let event, started, generation, panel, choice;
  const random = () => crypto.randomUUID().replaceAll('-', '');
  const blocked = navigator.globalPrivacyControl || navigator.doNotTrack === '1';
  function source() {
    if (!document.referrer) return 'Direct';
    const domain = new URL(document.referrer).hostname;
    if (domain === location.hostname) return 'Internal';
    if (/(^|\.)(discord\.com|discord\.gg)$/.test(domain)) return 'Discord';
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(domain)) return 'YouTube';
    if (/(^|\.)(google|bing|duckduckgo|yahoo)\./.test(domain)) return 'Search';
    if (/(^|\.)(x|facebook|reddit|instagram|twitter)\.com$/.test(domain)) return 'Social';
    return 'Other';
  }
  function measure() {
    if (!event || started == null) return;
    const now = performance.now();
    event.visible = Math.min(86400000, event.visible + Math.round(now-started));
    started = now;
    const span = document.documentElement.scrollHeight-innerHeight;
    if (span > 0) event.depth = Math.max(event.depth || 0, Math.min(100,Math.round(100*scrollY/span)));
    const ms = Math.round(performance.getEntriesByType('navigation')[0]?.loadEventEnd);
    if (ms > 0 && ms <= 300000) event.load = ms;
  }
  function send() {
    if (!event || started == null || blocked || localStorage.getItem(consent) !== 'yes') return;
    measure();
    sessionStorage.setItem(tab, JSON.stringify({id:event.visit, at:Date.now()}));
    fetch(api+'/v1/site_event', {
      credentials:event.session ? 'include':'omit', method:'POST', redirect:'error',
      cache:'no-store', keepalive:true, referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'}, body:JSON.stringify(event)
    }).catch(() => {});
  }
  function start() {
    if (document.hidden || blocked || event || localStorage.getItem(consent) !== 'yes') return;
    let previous;
    try { previous = JSON.parse(sessionStorage.getItem(tab)); } catch {}
    const visit = previous && Date.now()-previous.at < 1800000 ? previous.id : random();
    // Association lasts only for the explicit sign-in in this tab. The server
    // checks the HttpOnly session too. A new login cannot inherit the opt-in.
    const linked = generation && sessionStorage.getItem(association) === generation;
    event = {path, source:source(), visit, view:random(), session:linked ? generation:null,
      visible:0, load:null, depth:null, windows:0, mac:0, linux:0, plays:0};
    started = performance.now();
    send();
  }
  function select(enabled) {
    panel.hidden = true;
    event = null;
    sessionStorage.removeItem(tab);
    sessionStorage.removeItem(association);
    if (enabled && generation && choice.checked) sessionStorage.setItem(association,generation);
    localStorage.setItem(consent,enabled?'yes':'no');
    start();
  }
  function show() {
    if (!panel) {
      panel = document.createElement('aside');
      panel.id = 'usage-choice';
      panel.setAttribute('aria-label','Website analytics');
      panel.innerHTML = '<strong>Help improve Wizard Showdown?</strong>'+
        '<p>Share pages visited, visible time, scroll depth, load time, referral category and clicks on Play and downloads. <a draggable="false" href="/privacy/#analytics">Privacy</a></p>'+
        '<label><input type="checkbox"> Include my wizard name for this sign-in in this tab</label>'+
        '<div><button>No thanks</button><button>Allow analytics</button></div>';
      document.body.append(panel);
      choice = panel.querySelector('input');
      panel.querySelector('button').onclick = () => select(false);
      panel.querySelector('button:last-child').onclick = () => select(true);
    }
    choice.parentElement.hidden = !generation;
    choice.checked = !!generation && sessionStorage.getItem(association) === generation;
    panel.hidden = false;
  }
  try {
    if (blocked || !localStorage || !sessionStorage) return;
    if (settings) {
      settings.hidden = false;
      settings.onclick = show;
      if (!localStorage.getItem(consent)) show();
    }
    if (!settings || !sessionStorage.getItem(association)) start();
  } catch { return; }
  addEventListener('portal-ready', e => {
    generation = e.detail;
    if (panel && !panel.hidden) show();
    start();
  });
  addEventListener('storage', e => {
    if (e.key === consent || !e.key) {
      event = null;
      sessionStorage.removeItem(tab);
      sessionStorage.removeItem(association);
      if (panel) panel.hidden = true;
      start();
    }
  });
  addEventListener('load', () => setTimeout(send, 10));
  let scrollFrame = false;
  addEventListener('scroll', () => {
    if (event && !scrollFrame) {
      scrollFrame = true;
      requestAnimationFrame(() => { scrollFrame=false; measure(); });
    }
  }, {passive:true});
  document.addEventListener('click', e => {
    const link = e.target.closest('a');
    if (!link || !event || e.defaultPrevented) return;
    const key = {Windows:'windows',macOS:'mac',Linux:'linux'}[link.dataset.platform] ||
      (link.origin === location.origin && link.pathname === '/play/' ? 'plays':null);
    if (key) { event[key] = Math.min(100,event[key]+1); send(); }
  });
  function hide() { send(); started = null; }
  function resume() {
    if (document.hidden || started != null) return;
    if (event && Date.now()-JSON.parse(sessionStorage.getItem(tab)||'{}').at >= 1800000) event=null;
    if (event) started = performance.now();
    else start();
  }
  document.addEventListener('visibilitychange', () => document.hidden ? hide() : resume());
  addEventListener('pagehide', hide);
  addEventListener('pageshow', e => { if (e.persisted) resume(); });
  setInterval(send, 30000);
})();

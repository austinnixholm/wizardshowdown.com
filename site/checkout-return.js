(() => {
  'use strict';
  const target = location.hash;
  const message = document.getElementById('message');
  if (target === '#desktop') {
    document.getElementById('shop').hidden = true;
    const link = document.getElementById('desktop');
    link.hidden = false;
    message.textContent = 'Allow your browser to open Wizard Showdown Launcher to bring your game forward. If it stays in the background, switch back to your game window.';
    // Some browsers require a fresh click to open an installed app.
    location.href = link.href;
    return;
  }
  if (target !== '#web') return;
  try {
    const key = 'wsd-checkout-window';
    const id = sessionStorage.getItem(key);
    if (!id || !/^[a-f0-9-]{36}$/.test(id)) return;
    sessionStorage.removeItem(key);
    const channel = new BroadcastChannel('wsd-checkout-' + id);
    channel.onmessage = ({data}) => {
      if (data !== 'found') return;
      channel.postMessage('closing');
      channel.close();
      message.textContent = 'Your original tab is still open. You can close this one.';
      window.close();
    };
    channel.postMessage('return');
    setTimeout(() => channel.close(), 3000);
  } catch { /* Leave a manual way back when storage is unavailable. */ }
})();

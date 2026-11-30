// Observe the site's own detail request. No signature algorithm or login data is exported.
(() => {
  if (window !== window.top) return;
  const expected = __YINGQU_VIDEO_ID__;
  let finished = false;
  let rejectedResponses = 0;
  const stop = reason => {
    finished = true;
    location.href = 'https://yingqu-public-page.invalid/' + reason;
  };
  const detailRequest = input => {
    try {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input?.url, location.href);
      return url.hostname === 'www.douyin.com'
        && url.pathname === '/aweme/v1/web/aweme/detail/'
        && url.searchParams.get('aweme_id') === expected;
    } catch { return false; }
  };
  const receive = text => {
    if (finished || text.length > 700000) return;
    let payload;
    try { payload = JSON.parse(text); } catch {}
    const detail = payload?.aweme_detail;
    if (detail && detail.aweme_id !== expected) return;
    if (Array.isArray(detail?.images) && detail.images.length) { stop('unsupported'); return; }
    if (!detail || !detail.video) {
      if (payload?.status_code === 0 && payload.aweme_detail === null
        && payload.filter_detail && typeof payload.filter_detail === 'object') stop('unavailable');
      else if (++rejectedResponses >= 3) stop('blocked');
      return;
    }
    try {
      const bytes = new TextEncoder().encode(JSON.stringify({ detail, user_agent: navigator.userAgent }));
      if (bytes.length > 710000) return;
      let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 8192) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
      }
      finished = true;
      location.href = 'https://yingqu-public-page.invalid/detail#' + btoa(binary);
    } catch { /* Invalid/blocked responses remain subject to the bounded native timeout. */ }
  };
  const originalFetch = window.fetch;
  window.fetch = function (...args) {
    const response = originalFetch.apply(this, args);
    if (detailRequest(args[0])) response.then(value => value.clone().text()).then(receive).catch(() => {});
    return response;
  };
  const open = XMLHttpRequest.prototype.open;
  const send = XMLHttpRequest.prototype.send;
  const urls = new WeakMap();
  XMLHttpRequest.prototype.open = function (method, url, ...args) {
    urls.set(this, url);
    return open.call(this, method, url, ...args);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    if (detailRequest(urls.get(this))) this.addEventListener('load', () => {
      try { receive(this.responseType === 'json' ? JSON.stringify(this.response) : this.responseText); } catch {}
    }, { once: true });
    return send.apply(this, args);
  };
  // Keep an invisible page silent, including audio started after initial load.
  const hush = media => {
    if (!media.muted) media.muted = true;
    if (media.volume !== 0) media.volume = 0;
  };
  const mute = node => {
    if (node instanceof HTMLMediaElement) hush(node);
    node.querySelectorAll?.('video,audio').forEach(hush);
  };
  for (const type of ['loadstart', 'playing', 'volumechange']) {
    document.addEventListener(type, event => { if (event.target instanceof HTMLMediaElement) hush(event.target); }, true);
  }
  new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(mute)))
    .observe(document, { childList: true, subtree: true });
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) { this.muted = true; this.volume = 0; return play.apply(this, args); };
  for (const key of ['AudioContext', 'webkitAudioContext']) {
    const Original = window[key];
    if (Original) window[key] = class extends Original { constructor(...args) { super(...args); void this.suspend(); } resume() { return Promise.resolve(); } };
  }
})();

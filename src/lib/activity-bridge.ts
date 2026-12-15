/**
 * Bridge script injected into every activity HTML document we serve.
 *
 * Activity content runs in an opaque-origin sandbox (no allow-same-origin), so
 * the parent page can no longer reach into `iframe.contentWindow.H5P`. This
 * script runs inside the activity and:
 *   - forwards H5P xAPI events to the parent with postMessage,
 *   - answers `solvead:request-result` by reporting each H5P instance's state,
 *   - shims localStorage / sessionStorage / document.cookie, which throw in an
 *     opaque origin and would otherwise crash content that touches them.
 *
 * It is inserted directly after the doctype (or at the very start). That
 * position can never be inside a <script> block, unlike a string replace of
 * "</head>", which broke H5P bundles that embed "</head>" in JS strings.
 */
export const ACTIVITY_BRIDGE_SCRIPT = `(function () {
  var memStore = function () {
    var data = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); },
      removeItem: function (k) { delete data[k]; },
      clear: function () { data = {}; },
      key: function (i) { return Object.keys(data)[i] || null; },
      get length() { return Object.keys(data).length; }
    };
  };
  ["localStorage", "sessionStorage"].forEach(function (name) {
    try { var s = window[name]; if (s) { void s.length; } }
    catch (e) { try { Object.defineProperty(window, name, { value: memStore(), configurable: true }); } catch (_) {} }
  });
  try { void document.cookie; }
  catch (e) {
    try { Object.defineProperty(document, "cookie", { get: function () { return ""; }, set: function () {}, configurable: true }); } catch (_) {}
  }

  var parentWindow = window.parent;
  if (!parentWindow || parentWindow === window) { return; }
  var send = function (message) { try { parentWindow.postMessage(message, "*"); } catch (e) {} };
  var plain = function (value) { try { return JSON.parse(JSON.stringify(value)); } catch (e) { return null; } };

  var attached = null;
  var onXapi = function (event) {
    var statement = event && event.data && event.data.statement ? event.data.statement : event;
    var copy = plain(statement);
    if (copy) { send({ type: "solvead:xapi", statement: copy }); }
  };
  var attach = function () {
    try {
      var dispatcher = window.H5P && window.H5P.externalDispatcher;
      if (dispatcher && dispatcher !== attached) { dispatcher.on("xAPI", onXapi); attached = dispatcher; }
    } catch (e) {}
  };
  var fast = setInterval(attach, 250);
  setTimeout(function () { clearInterval(fast); setInterval(attach, 2000); }, 15000);

  window.addEventListener("message", function (event) {
    if (event.source !== parentWindow) { return; }
    var data = event.data || {};
    if (data.type !== "solvead:request-result") { return; }
    attach();
    try {
      var instances = (window.H5P && window.H5P.instances) || [];
      for (var i = 0; i < instances.length; i++) {
        var state = instances[i] && instances[i].getXAPIData ? instances[i].getXAPIData() : null;
        var copy = state ? plain(state.statement || state) : null;
        if (copy) { send({ type: "solvead:xapi", statement: copy }); }
      }
    } catch (e) {}
  });
})();`;

const DOCTYPE_PATTERN = /^﻿?\s*<!doctype[^>]*>/i;

export function injectActivityBridge(html: string): string {
  const tag = `<script data-solvead-bridge>${ACTIVITY_BRIDGE_SCRIPT}</script>`;
  const match = html.match(DOCTYPE_PATTERN);
  if (match) {
    return html.slice(0, match[0].length) + tag + html.slice(match[0].length);
  }
  return tag + html;
}

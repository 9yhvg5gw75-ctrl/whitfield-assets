/* Return button for every interactive.
   Sends the reader back to the WA Publishing page they launched the interactive from.
   1. If the interactive opened in a new tab, close that tab (the launch page is underneath).
   2. Otherwise, go back one page.
   3. If neither is possible, fall back to the address on the button (the WA Publishing homepage). */
(function () {
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href^="https://wapublishing.co.uk"]');
    if (!a) return;
    e.preventDefault();
    var fallback = a.href;
    try { window.close(); } catch (err) {}
    setTimeout(function () {
      if (window.closed) return;
      if (window.history.length > 1) { window.history.back(); }
      else { window.location.href = fallback; }
    }, 300);
  }, true);
})();

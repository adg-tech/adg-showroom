/* ADG showroom tracker — add one line to each brand page, just before </body>:
   <script src="https://showroom-analytics.vercel.app/t.js" data-brand="envision"></script>
   The data-brand value is what shows up on the dashboard. */
(function () {
  var self =
    document.currentScript ||
    (function () {
      var s = document.getElementsByTagName('script');
      return s[s.length - 1];
    })();

  var brand = (self && self.getAttribute('data-brand')) || '';
  if (!brand) return;

  var endpoint =
    (self && self.getAttribute('data-endpoint')) ||
    self.src.replace(/\/t\.js.*$/, '') + '/api/track';

  function send(payload) {
    payload.brand = brand;
    var body = JSON.stringify(payload);
    try {
      // text/plain keeps it a simple request — no CORS preflight
      if (navigator.sendBeacon) {
        navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain' }));
        return;
      }
      fetch(endpoint, {
        method: 'POST',
        body: body,
        headers: { 'Content-Type': 'text/plain' },
        keepalive: true,
        mode: 'no-cors',
      });
    } catch (e) {
      /* never let tracking break the page */
    }
  }

  // One page view per load
  send({ type: 'view' });

  // Link and button clicks, labelled by their visible text
  document.addEventListener(
    'click',
    function (e) {
      var el = e.target && e.target.closest && e.target.closest('a');
      if (!el) return;
      var label = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!label) {
        label = el.getAttribute('aria-label') || el.getAttribute('href') || 'Link';
      }
      send({ type: 'click', label: label });
    },
    true
  );
})();

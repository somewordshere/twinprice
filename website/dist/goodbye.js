// The goodbye page's reason buttons. One press sends the reason, the browser
// family and the page's language to /api/feedback, and nothing else. Every
// translated copy of the page loads this file; the words it shows come from the
// section's data-text-* attributes, so they stay in the page's language.
(function () {
  var section = document.getElementById('what-went-wrong');
  if (!section || !window.fetch) return;
  var status = section.querySelector('.feedback-status');

  function browserFamily() {
    var ua = navigator.userAgent || '';
    var brands = (navigator.userAgentData && navigator.userAgentData.brands) || [];
    var vivaldi = false;
    for (var i = 0; i < brands.length; i++) if (brands[i].brand === 'Vivaldi') vivaldi = true;
    return /\bOPR\/|\bOpera\b/.test(ua) ? 'opera'
      : /\bEdg(e|A|iOS)?\//.test(ua) ? 'edge'
      : /\bFirefox\/|\bFxiOS\//.test(ua) ? 'firefox'
      : !/\bChrome\/|\bCriOS\//.test(ua) ? 'other'
      : navigator.brave ? 'brave'
      : /\bVivaldi\//.test(ua) || vivaldi ? 'vivaldi'
      : 'chrome';
  }

  function say(attribute) {
    if (!status) return;
    status.textContent = section.getAttribute(attribute) || '';
    status.setAttribute('data-state', attribute === 'data-text-failed' ? 'error' : 'sent');
  }

  function send(button) {
    if (button.disabled || button.getAttribute('aria-pressed') === 'true') return;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reason: button.getAttribute('data-reason'),
        browser: browserFamily(),
        language: document.documentElement.lang || null
      })
    }).then(function (response) {
      if (!response.ok) throw new Error('feedback ' + response.status);
      button.setAttribute('aria-pressed', 'true');
      say('data-text-sent');
    }).catch(function () {
      button.disabled = false;
      say('data-text-failed');
    }).then(function () {
      button.removeAttribute('aria-busy');
      if (button.getAttribute('aria-pressed') === 'true') button.disabled = true;
    });
  }

  var buttons = section.querySelectorAll('[data-reason]');
  for (var i = 0; i < buttons.length; i++) {
    buttons[i].addEventListener('click', function (event) { send(event.currentTarget); });
  }
})();

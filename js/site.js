(function () {
  document.getElementById('y').textContent = new Date().getFullYear();

  // Dossier accordions
  document.querySelectorAll('.dossier-row').forEach(function (row) {
    var trigger = row.querySelector('.dossier-trigger');
    trigger.addEventListener('click', function () {
      var isOpen = row.getAttribute('data-open') === 'true';
      row.setAttribute('data-open', String(!isOpen));
      trigger.setAttribute('aria-expanded', String(!isOpen));
    });
  });

  // Spec Inspector
  var specs = {
    '1': {
      code: 'SYSTEMS',
      title: 'End-to-End Production',
      desc: 'Physical and computational layers engineered as one coherent whole.'
    },
    '2': {
      code: 'PRECISION',
      title: 'Deterministic Engineering',
      desc: 'Predictable, verifiable systems held to strict mathematical and cryptographic standards.'
    },
    '3': {
      code: 'HORIZON',
      title: 'Terrestrial to Orbital',
      desc: 'Long-horizon programs scaling methodically from terrestrial maturity to orbital capability.'
    }
  };

  var triggers = document.querySelectorAll('.spec-trigger');
  var inspCode = document.getElementById('insp-code');
  var inspTitle = document.getElementById('insp-title');
  var inspDesc = document.getElementById('insp-desc');

  function setSpec(id) {
    var s = specs[id];
    if (!s) return;
    triggers.forEach(function (t) { t.setAttribute('data-active', String(t.dataset.spec === id)); });
    inspCode.textContent = s.code;
    inspTitle.textContent = s.title;
    inspDesc.textContent = s.desc;
  }

  triggers.forEach(function (t) {
    t.addEventListener('mouseenter', function () { setSpec(t.dataset.spec); });
    t.addEventListener('click', function () { setSpec(t.dataset.spec); });
  });

  // Static Masthead -> Celestial Star-Zip Top-Center Tab + Single-Active Scroll-Spy
  var masthead = document.getElementById('masthead');
  var mastheadBrand = document.getElementById('masthead-brand');
  var starTransit = document.getElementById('star-transit');
  var starNav = document.getElementById('star-nav');
  var starTab = document.getElementById('star-tab');
  var spyLinks = document.querySelectorAll('[data-spy]');
  var sections = Array.prototype.slice.call(document.querySelectorAll('[data-section]'));
  var tabVisible = false;
  var transitTimer = null;
  var scrollTick = false;

  function setMenuOpen(open) {
    starNav.setAttribute('data-open', String(open));
    starTab.setAttribute('aria-expanded', String(open));
  }

  function fireStarZip(dir) {
    if (!starTransit) return;
    var originX = mastheadBrand ? Math.round(mastheadBrand.getBoundingClientRect().left + 9) : 79;
    var dist = Math.max(60, Math.round(window.innerWidth / 2 - originX));
    starTransit.style.setProperty('--zip-start', originX + 'px');
    starTransit.style.setProperty('--zip-dist', dist + 'px');
    starTransit.classList.remove('is-in', 'is-out');
    void starTransit.offsetWidth;
    starTransit.classList.add(dir === 'in' ? 'is-in' : 'is-out');
    if (transitTimer) clearTimeout(transitTimer);
    transitTimer = setTimeout(function () {
      starTransit.classList.remove('is-in', 'is-out');
    }, 520);
  }

  function updateNavState(allowZip) {
    var threshold = masthead ? masthead.offsetHeight + 28 : 88;
    var shouldShow = window.scrollY > threshold;

    if (shouldShow !== tabVisible) {
      tabVisible = shouldShow;
      starNav.setAttribute('data-visible', String(tabVisible));
      if (!tabVisible) setMenuOpen(false);
      if (allowZip) fireStarZip(tabVisible ? 'in' : 'out');
    }

    // Single active section determination
    var activeId = '';
    var nearBottom = (window.innerHeight + window.scrollY) >= (document.documentElement.scrollHeight - 40);
    if (nearBottom) {
      activeId = 'contact';
    } else {
      var probeY = window.innerHeight * 0.35;
      for (var i = 0; i < sections.length; i++) {
        var rect = sections[i].getBoundingClientRect();
        if (rect.top <= probeY) activeId = sections[i].id || '';
      }
    }

    spyLinks.forEach(function (a) {
      a.setAttribute('data-active', String(a.getAttribute('data-spy') === activeId));
    });
  }

  window.addEventListener('scroll', function () {
    if (scrollTick) return;
    scrollTick = true;
    window.requestAnimationFrame(function () {
      scrollTick = false;
      updateNavState(true);
    });
  }, { passive: true });

  starTab.addEventListener('click', function (e) {
    e.stopPropagation();
    setMenuOpen(starNav.getAttribute('data-open') !== 'true');
  });

  document.querySelectorAll('[data-star-link]').forEach(function (link) {
    link.addEventListener('click', function () { setMenuOpen(false); });
  });

  document.addEventListener('click', function (e) {
    if (starNav.getAttribute('data-open') === 'true' && !starNav.contains(e.target)) {
      setMenuOpen(false);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && starNav.getAttribute('data-open') === 'true') {
      setMenuOpen(false);
      starTab.focus();
    }
  });

  updateNavState(false);

  // Contact form
  var form = document.getElementById('contact-form');
  var sendBtn = document.getElementById('send-btn');
  var status = document.getElementById('form-status');
  var msgField = document.getElementById('f-msg');
  var sendTimers = [];
  if (msgField) {
    msgField.addEventListener('input', function () {
      msgField.style.height = 'auto';
      msgField.style.height = msgField.scrollHeight + 'px';
    });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = document.getElementById('f-name');
    var email = document.getElementById('f-email');
    var msg = document.getElementById('f-msg');
    var ok = true;
    [
      [name, 'e-name', name.value.trim() ? '' : 'Enter your name.'],
      [email, 'e-email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()) ? '' : 'Enter a valid email address.'],
      [msg, 'e-msg', msg.value.trim() ? '' : 'Add a brief note about your inquiry.']
    ].forEach(function (c) {
      document.getElementById(c[1]).textContent = c[2];
      c[0].classList.toggle('invalid', !!c[2]);
      if (c[2]) ok = false;
    });
    if (!ok) { status.textContent = ''; return; }
    sendTimers.forEach(clearTimeout);
    sendTimers = [];
    var body = msg.value.trim() + '\n\n' + name.value.trim() + '\n' + email.value.trim();
    var rcpt = String.fromCharCode(100,97,109,105,101,110,64,108,97,115,116,101,108,108,101,46,97,105);
    var mailUrl = 'mai' + 'lto:' + rcpt + '?subject=' + encodeURIComponent('Inquiry from ' + name.value.trim()) + '&body=' + encodeURIComponent(body);
    if (sendBtn) {
      sendBtn.classList.remove('is-sending', 'is-sent');
      void sendBtn.offsetWidth;
      sendBtn.classList.add('is-sending');
      sendTimers.push(setTimeout(function () {
        sendBtn.classList.remove('is-sending');
        sendBtn.classList.add('is-sent');
        status.textContent = 'Opening your email client.';
      }, 720));
      sendTimers.push(setTimeout(function () {
        window.location.href = mailUrl;
      }, 980));
      sendTimers.push(setTimeout(function () {
        sendBtn.classList.remove('is-sent');
      }, 3400));
    } else {
      window.location.href = mailUrl;
      status.textContent = 'Opening your email client.';
    }
  });
})();

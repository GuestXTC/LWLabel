/* LWLabel official website — interactions */
(function () {
  document.documentElement.classList.add('js');
  var hd = document.getElementById('hd');
  if (hd) {
    var onScroll = function () { hd.classList.toggle('scrolled', window.scrollY > 8); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  var els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    els.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    els.forEach(function (el) { io.observe(el); });
  }

  // Mark active language tile
  document.querySelectorAll('.lang-grid a').forEach(function (a) {
    try {
      var here = location.pathname.split('/').pop() || 'index.html';
      var target = a.getAttribute('href');
      if (target === here) a.classList.add('on');
    } catch (e) {}
  });
})();
/* LWLabel official website — interactions (progressive enhancement only) */
(function () {
  document.documentElement.classList.add('js');
  var hd = document.getElementById('hd');
  var burger = document.getElementById('navBurger');
  if (hd) {
    var onScroll = function () {
      var y = window.scrollY || window.pageYOffset || 0;
      hd.classList.toggle('scrolled', y > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    if (burger) {
      var setOpen = function (open) {
        hd.classList.toggle('menu-open', open);
        burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      };
      burger.addEventListener('click', function () {
        setOpen(!hd.classList.contains('menu-open'));
      });
      hd.querySelectorAll('.nav-links a').forEach(function (a) {
        a.addEventListener('click', function () { setOpen(false); });
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') setOpen(false);
      });
      document.addEventListener('click', function (e) {
        if (!hd.contains(e.target)) setOpen(false);
      });
    }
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
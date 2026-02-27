// Scroll-triggered fade-in animations
(function () {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('lc-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15, rootMargin: '0px 0px -40px 0px' }
  );

  function initAnimations() {
    document.querySelectorAll('.lc-fade-in:not(.lc-visible)').forEach((el) => {
      observer.observe(el);
    });
  }

  // Expose globally so LayerCraft can re-init after adding group items
  window.initAnimations = initAnimations;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAnimations);
  } else {
    initAnimations();
  }
})();

(function (window) {
  'use strict';

  function init() {
    window.addEventListener('online', function () {
      if (window.SIATMA_TOAST) window.SIATMA_TOAST.success('Koneksi kembali pulih');
    });

    window.addEventListener('offline', function () {
      if (window.SIATMA_TOAST) window.SIATMA_TOAST.warning('Anda sedang offline');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);

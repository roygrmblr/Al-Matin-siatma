(function (window) {
  'use strict';

  function init() {
    if (window.SIATMA_NETWORK_STATUS_INITIALIZED) return;
    window.SIATMA_NETWORK_STATUS_INITIALIZED = true;

    window.addEventListener('online', function () {
      if (window.SIATMA_TOAST) window.SIATMA_TOAST.success('Koneksi internet kembali pulih.');
    });

    window.addEventListener('offline', function () {
      if (window.SIATMA_TOAST) window.SIATMA_TOAST.warning('Koneksi internet terputus. Beberapa fitur mungkin tidak tersedia.');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);

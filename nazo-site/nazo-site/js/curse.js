// ホラー演出を見たスマホを覚えておき、どのページも不気味な見た目にする。
// URLの末尾に ?reset を付けて開くと元に戻る（テスト用）。
(function () {
  'use strict';
  var KEY = 'nazo_cursed';

  function get() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function set() { try { localStorage.setItem(KEY, '1'); } catch (e) {} }
  function clear() { try { localStorage.removeItem(KEY); } catch (e) {} }

  try {
    if (new URLSearchParams(location.search).has('reset')) {
      clear();
      history.replaceState(null, '', location.pathname);
    }
  } catch (e) {}

  if (get()) document.documentElement.classList.add('cursed');

  window.NazoCurse = { isCursed: get, set: set, clear: clear };
})();

/**
 * Guest entry flow: reload.html → index.html → menu.html
 * sessionStorage keys keep order for the current browser tab/session.
 */
(function (global) {
  var RELOAD = "nl_reload_ok";
  var INDEX = "nl_index_ok";

  function markReload() {
    try {
      sessionStorage.setItem(RELOAD, "1");
    } catch (e) { /* ignore */ }
  }

  function markIndex() {
    try {
      sessionStorage.setItem(INDEX, "1");
    } catch (e) { /* ignore */ }
  }

  function allowAdminBypass() {
    try {
      var q = new URLSearchParams(global.location.search);
      if (q.get("from") === "admin") {
        markReload();
        markIndex();
        return true;
      }
    } catch (e) { /* ignore */ }
    return false;
  }

  function has(key) {
    try {
      return sessionStorage.getItem(key) === "1";
    } catch (e) {
      return false;
    }
  }

  /** Call on reload.html before leaving to index */
  function passReload() {
    markReload();
  }

  /** Call early on index.html */
  function guardIndex() {
    allowAdminBypass();
    if (!has(RELOAD)) {
      global.location.replace("reload.html");
      return false;
    }
    markIndex();
    return true;
  }

  /** Call early on menu.html */
  function guardMenu() {
    allowAdminBypass();
    if (!has(RELOAD)) {
      global.location.replace("reload.html");
      return false;
    }
    if (!has(INDEX)) {
      global.location.replace("index.html");
      return false;
    }
    return true;
  }

  global.NLFlow = {
    passReload: passReload,
    guardIndex: guardIndex,
    guardMenu: guardMenu,
  };
})(window);

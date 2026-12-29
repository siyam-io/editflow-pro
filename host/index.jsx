/**
 * EditFlow Pro — Unified ExtendScript Entry Point
 * Bulletproof ES3 loader for Adobe Premiere Pro 2026 & After Effects 2026.
 * Note: hostBridge.ts also ensures json2.jsx + host script are loaded via getExtensionPath()
 * in case CEP skips or fails relative #include resolution.
 */

$.global.EditFlow = $.global.EditFlow || {};
var EditFlow = $.global.EditFlow;

(function () {
  function normPath(p) {
    return decodeURI(String(p || '').replace(/^file:\/{2,3}/i, '')).replace(/\\/g, '/');
  }

  function safeEval(path) {
    var f = new File(normPath(path));
    if (f.exists) {
      $.evalFile(f);
      return true;
    }
    return false;
  }

  try {
    var thisFile = new File($.fileName);
    var hostFolder = thisFile && thisFile.parent ? normPath(thisFile.parent.fsName) : '';
    if (hostFolder !== '') {
      safeEval(hostFolder + '/json2.jsx');

      var btName = (typeof BridgeTalk !== 'undefined' && BridgeTalk.appName)
        ? String(BridgeTalk.appName).toLowerCase()
        : '';
      var appName = (typeof app !== 'undefined' && app && app.name)
        ? String(app.name).toLowerCase()
        : '';

      if (btName.indexOf('premiere') !== -1 || appName.indexOf('premiere') !== -1 || (typeof app !== 'undefined' && app && typeof app.enableQE === 'function')) {
        safeEval(hostFolder + '/premiere.jsx');
      } else if (btName.indexOf('aftereffects') !== -1 || appName.indexOf('after effects') !== -1 || (typeof CompItem !== 'undefined')) {
        safeEval(hostFolder + '/aftereffects.jsx');
      }
    }
  } catch (e) {
    // hostBridge.ts will explicitly load the right engine with the CEP extension path.
  }
})();

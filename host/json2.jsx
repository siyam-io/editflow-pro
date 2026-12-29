/**
 * EditFlow Pro — Minimal ES3-safe JSON serializer/parser for Adobe ExtendScript.
 * Used when global JSON is unavailable in older CEP/ExtendScript contexts.
 */
if (typeof $.global.JSON !== 'object') {
  $.global.JSON = {};
}
var JSON = $.global.JSON;

(function () {
  function quote(str) {
    return (
      '"' +
      String(str)
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\r/g, '\\r')
        .replace(/\n/g, '\\n')
        .replace(/\t/g, '\\t') +
      '"'
    );
  }

  if (typeof JSON.stringify !== 'function') {
    JSON.stringify = function (value) {
      var t = typeof value;
      if (value === null || value === undefined) return 'null';
      if (t === 'number') return isFinite(value) ? String(value) : 'null';
      if (t === 'boolean') return value ? 'true' : 'false';
      if (t === 'string') return quote(value);
      if (value instanceof Array) {
        var arr = [];
        for (var i = 0; i < value.length; i++) {
          arr.push(JSON.stringify(value[i]));
        }
        return '[' + arr.join(',') + ']';
      }
      if (t === 'object') {
        var props = [];
        for (var k in value) {
          if (value.hasOwnProperty(k) && typeof value[k] !== 'function' && typeof value[k] !== 'undefined') {
            props.push(quote(k) + ':' + JSON.stringify(value[k]));
          }
        }
        return '{' + props.join(',') + '}';
      }
      return 'null';
    };
  }

  if (typeof JSON.parse !== 'function') {
    JSON.parse = function (text) {
      if (typeof text !== 'string' || text === '') {
        return {};
      }
      return eval('(' + text + ')');
    };
  }
})();

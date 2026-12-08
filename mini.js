/* Kleine Laufzeit für die Entwurfsseiten: füllt die Vorlage mit den Werten aus renderVals()
   und aktualisiert nur, was sich geändert hat. */
(function () {
  'use strict';
  var tpl = document.getElementById('dc-tpl').content;
  var root = document.getElementById('dc-root');
  var XHTML = 'http://www.w3.org/1999/xhtml';
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g, ONE = /^\{\{\s*([^}]+?)\s*\}\}$/;

  function get(scope, path) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    var v = scope, keys = path.split('.');
    for (var i = 0; i < keys.length; i++) { if (v == null) return undefined; v = v[keys[i]]; }
    return v;
  }
  function sub(str, scope) {
    var m = ONE.exec(str);
    if (m) return get(scope, m[1]);
    return str.replace(HOLE, function (_, p) { var v = get(scope, p); return v == null ? '' : v; });
  }
  function build(node, scope, out) {
    if (node.nodeType === 3) {
      var s = node.nodeValue;
      if (s.indexOf('{{') >= 0) { var t = sub(s, scope); s = t == null ? '' : String(t); }
      out.push({ t: s });
      return;
    }
    if (node.nodeType !== 1) return;
    var tag = node.localName, i, kids = node.childNodes;
    if (tag === 'sc-for') {
      var list = sub(node.getAttribute('list'), scope) || [], as = node.getAttribute('as');
      list.forEach(function (item) {
        var inner = Object.create(scope); inner[as] = item;
        for (var k = 0; k < kids.length; k++) build(kids[k], inner, out);
      });
      return;
    }
    if (tag === 'sc-if') {
      if (sub(node.getAttribute('value'), scope)) for (i = 0; i < kids.length; i++) build(kids[i], scope, out);
      return;
    }
    var v = { tag: tag, ns: node.namespaceURI, a: {}, on: {}, c: [] };
    for (i = 0; i < node.attributes.length; i++) {
      var at = node.attributes[i], val = sub(at.value, scope), aria = at.name.indexOf('aria-') === 0;
      if (/^on[a-z]+$/.test(at.name)) {
        var ev = at.name.slice(2);
        if (ev === 'change' && (tag === 'input' || tag === 'textarea')) ev = 'input';
        if (typeof val === 'function') v.on[ev] = val;
        continue;
      }
      if (val === false || val == null) { if (aria) v.a[at.name] = 'false'; continue; }
      v.a[at.name] = val === true ? (aria ? 'true' : '') : String(val);
    }
    for (i = 0; i < kids.length; i++) build(kids[i], scope, v.c);
    out.push(v);
  }
  function create(v) {
    if (v.t !== undefined) return document.createTextNode(v.t);
    var el = v.ns === XHTML ? document.createElement(v.tag) : document.createElementNS(v.ns, v.tag), k;
    for (k in v.a) el.setAttribute(k, v.a[k]);
    for (k in v.on) el['on' + k] = v.on[k];
    v.c.forEach(function (c) { el.appendChild(create(c)); });
    if ('value' in v.a && 'value' in el) el.value = v.a.value;
    return el;
  }
  function patch(parent, olds, news) {
    var kids = parent.childNodes, i, k;
    for (i = 0; i < news.length; i++) {
      var n = news[i], o = olds[i], dom = kids[i];
      if (!o || !dom) { parent.appendChild(create(n)); continue; }
      if ((n.t !== undefined) !== (o.t !== undefined) || n.tag !== o.tag) { parent.replaceChild(create(n), dom); continue; }
      if (n.t !== undefined) { if (n.t !== o.t) dom.nodeValue = n.t; continue; }
      for (k in n.a) if (o.a[k] !== n.a[k]) dom.setAttribute(k, n.a[k]);
      for (k in o.a) if (!(k in n.a)) dom.removeAttribute(k);
      for (k in o.on) if (!(k in n.on)) dom['on' + k] = null;
      for (k in n.on) dom['on' + k] = n.on[k];
      patch(dom, o.c, n.c);
      if ('value' in n.a && 'value' in dom && dom.value !== n.a.value) dom.value = n.a.value;
    }
    while (kids.length > news.length) parent.removeChild(parent.lastChild);
  }

  var prev = [], comp = null, mounted = false;
  function render() {
    var out = [], vals = comp.renderVals(), kids = tpl.childNodes;
    for (var i = 0; i < kids.length; i++) build(kids[i], vals, out);
    patch(root, prev, out);
    prev = out;
    if (mounted && comp.componentDidUpdate) comp.componentDidUpdate();
  }
  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (p) {
    var next = typeof p === 'function' ? p(this.state) : p, k;
    for (k in next) this.state[k] = next[k];
    if (comp) render();
  };
  var Component = window.__dcSrc(DCLogic);
  comp = new Component({});
  render();
  mounted = true;
  if (comp.componentDidMount) comp.componentDidMount();

  /* Platzhalter-Links haben im Entwurf noch kein Ziel. */
  var toast = null, timer = null;
  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[data-ph]') : null;
    if (!a) return;
    e.preventDefault();
    if (!toast) { toast = document.createElement('div'); toast.className = 'draft-toast'; toast.setAttribute('role', 'status'); document.body.appendChild(toast); }
    toast.textContent = 'Im Entwurf noch ohne Ziel: ' + a.getAttribute('data-ph');
    toast.style.opacity = '1';
    clearTimeout(timer);
    timer = setTimeout(function () { toast.style.opacity = '0'; }, 2600);
  });
})();

(function () {
  'use strict';

  // Runtime compatibility for legacy /CasinProject/* URLs on the custom-domain root.
  // This file performs no network requests, database queries, logging, or auth changes.
  var LEGACY_PREFIX = '/CasinProject';
  var ATTRS = ['src', 'href', 'poster', 'action', 'formaction', 'style'];

  function rewriteUrl(value) {
    if (typeof value !== 'string' || value.indexOf(LEGACY_PREFIX) === -1) return value;
    try {
      var url = new URL(value, window.location.href);
      if (url.origin !== window.location.origin) return value;
      if (url.pathname === LEGACY_PREFIX) url.pathname = '/';
      else if (url.pathname.indexOf(LEGACY_PREFIX + '/') === 0) {
        url.pathname = url.pathname.slice(LEGACY_PREFIX.length) || '/';
      } else return value;

      var result = url.pathname + url.search + url.hash;
      return /^(https?:)?\/\//i.test(value) ? url.origin + result : result;
    } catch (_) {
      return value;
    }
  }

  function rewriteCss(value) {
    if (typeof value !== 'string' || value.indexOf(LEGACY_PREFIX + '/') === -1) return value;
    return value.replace(/url\((\s*)(["']?)\/CasinProject\//g, 'url($1$2/');
  }

  function updateElement(element) {
    if (!element || element.nodeType !== 1) return;
    for (var i = 0; i < ATTRS.length; i += 1) {
      var name = ATTRS[i];
      if (!element.hasAttribute(name)) continue;
      var before = element.getAttribute(name);
      var after = name === 'style' ? rewriteCss(before) : rewriteUrl(before);
      if (after !== before) {
        if (name === 'href' && element.tagName === 'A') element.__customDomainLegacyHref = true;
        element.setAttribute(name, after);
      }
    }
  }

  function scan(root) {
    if (!root) return;
    if (root.nodeType === 1) updateElement(root);
    if (root.querySelectorAll) {
      var nodes = root.querySelectorAll('[src],[href],[poster],[action],[formaction],[style]');
      for (var i = 0; i < nodes.length; i += 1) updateElement(nodes[i]);
    }
  }

  // Catch URLs assigned by React and other client-side code after this script runs.
  if (window.Element && Element.prototype.setAttribute) {
    var originalSetAttribute = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) {
      var key = String(name).toLowerCase();
      var next = value;
      if (key === 'style') next = rewriteCss(String(value));
      else if (key === 'src' || key === 'href' || key === 'poster' || key === 'action' || key === 'formaction') {
        next = rewriteUrl(String(value));
        if (key === 'href' && this.tagName === 'A' && next !== String(value)) {
          this.__customDomainLegacyHref = true;
        }
      }
      return originalSetAttribute.call(this, name, next);
    };
  }

  function patchUrlProperty(proto, property, attribute) {
    if (!proto) return;
    var descriptor;
    try { descriptor = Object.getOwnPropertyDescriptor(proto, property); } catch (_) { return; }
    if (!descriptor || !descriptor.get || !descriptor.set || !descriptor.configurable) return;
    try {
      Object.defineProperty(proto, property, {
        configurable: descriptor.configurable,
        enumerable: descriptor.enumerable,
        get: function () { return descriptor.get.call(this); },
        set: function (value) {
          var next = rewriteUrl(String(value));
          if (attribute === 'href' && this.tagName === 'A' && next !== String(value)) {
            this.__customDomainLegacyHref = true;
          }
          descriptor.set.call(this, next);
        }
      });
    } catch (_) {}
  }

  patchUrlProperty(window.HTMLImageElement && HTMLImageElement.prototype, 'src', 'src');
  patchUrlProperty(window.HTMLAnchorElement && HTMLAnchorElement.prototype, 'href', 'href');
  patchUrlProperty(window.HTMLSourceElement && HTMLSourceElement.prototype, 'src', 'src');
  patchUrlProperty(window.HTMLVideoElement && HTMLVideoElement.prototype, 'src', 'src');
  patchUrlProperty(window.HTMLVideoElement && HTMLVideoElement.prototype, 'poster', 'poster');
  patchUrlProperty(window.HTMLAudioElement && HTMLAudioElement.prototype, 'src', 'src');
  patchUrlProperty(window.HTMLScriptElement && HTMLScriptElement.prototype, 'src', 'src');
  patchUrlProperty(window.HTMLLinkElement && HTMLLinkElement.prototype, 'href', 'href');

  // Next.js Link handlers retain their original prop value. Intercept only links
  // identified as having carried the legacy prefix and navigate to the corrected URL.
  document.addEventListener('click', function (event) {
    var node = event.target;
    while (node && node !== document && node.tagName !== 'A') node = node.parentNode;
    if (!node || node === document || !node.__customDomainLegacyHref) return;
    var corrected = rewriteUrl(node.getAttribute('href') || node.href);
    if (!corrected) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    window.location.assign(corrected);
  }, true);

  function patchStylesheets() {
    var sheets = document.styleSheets || [];
    for (var i = 0; i < sheets.length; i += 1) {
      var rules;
      try { rules = sheets[i].cssRules; } catch (_) { continue; }
      if (!rules) continue;
      for (var j = 0; j < rules.length; j += 1) {
        var rule = rules[j];
        if (rule.style) {
          for (var k = 0; k < rule.style.length; k += 1) {
            var property = rule.style[k];
            var oldValue = rule.style.getPropertyValue(property);
            var newValue = rewriteCss(oldValue);
            if (newValue !== oldValue) {
              try { rule.style.setProperty(property, newValue, rule.style.getPropertyPriority(property)); } catch (_) {}
            }
          }
        }
        if (rule.cssRules) {
          // Nested rules are handled by the browser's own stylesheet list when available.
          try {
            for (var n = 0; n < rule.cssRules.length; n += 1) {
              var nested = rule.cssRules[n];
              if (!nested.style) continue;
              for (var p = 0; p < nested.style.length; p += 1) {
                var nestedProperty = nested.style[p];
                var nestedOld = nested.style.getPropertyValue(nestedProperty);
                var nestedNew = rewriteCss(nestedOld);
                if (nestedNew !== nestedOld) nested.style.setProperty(nestedProperty, nestedNew, nested.style.getPropertyPriority(nestedProperty));
              }
            }
          } catch (_) {}
        }
      }
    }
  }

  scan(document);
  patchStylesheets();

  if (window.MutationObserver && document.documentElement) {
    var observer = new MutationObserver(function (records) {
      var stylesheetChanged = false;
      for (var i = 0; i < records.length; i += 1) {
        var record = records[i];
        if (record.type === 'attributes') {
          updateElement(record.target);
        } else {
          if (record.target && record.target.tagName === 'STYLE') stylesheetChanged = true;
          for (var j = 0; j < record.addedNodes.length; j += 1) {
            var node = record.addedNodes[j];
            scan(node);
            if (node.nodeType === 1 &&
                (node.tagName === 'STYLE' || node.tagName === 'LINK' ||
                 (node.querySelector && node.querySelector('style,link[rel="stylesheet"]')))) {
              stylesheetChanged = true;
            }
          }
        }
      }
      // Only inspect CSSOM when a stylesheet is inserted or its contents change.
      // Ordinary React DOM updates no longer trigger a full stylesheet scan.
      if (stylesheetChanged) patchStylesheets();
    });
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ATTRS
    });
  }

  window.addEventListener('load', function () {
    scan(document);
    patchStylesheets();
  });
})();

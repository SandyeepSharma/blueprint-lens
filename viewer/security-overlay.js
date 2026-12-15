    /* ============================================================
       Blueprint Lens: Security overlay — a viewer-only reading of authored
       security metadata. Node exposure and data classification come from
       component details; encryption and data on relationships come from
       connection details. The overlay badges sensitive or internet-facing
       nodes, draws unencrypted relationships as red dashed copies, and lists
       findings. Nothing here enters canonical exports.
       ============================================================ */
    BlueprintLens.securityOverlay = (function () {
      var html = document.documentElement;
      var container = document.querySelector('.diagram-container');
      var svg = container ? container.querySelector(':scope > svg') : null;
      var trigger = document.getElementById('btn-security-overlay');
      var panel = document.getElementById('security-overlay');
      var closeBtn = document.getElementById('security-overlay-close');
      var coverage = document.getElementById('security-overlay-coverage');
      var findingsRoot = document.getElementById('security-overlay-findings');
      var namespace = 'http://www.w3.org/2000/svg';
      var SENSITIVE = { confidential: 2, restricted: 3 };
      var RANK = { public: 0, internal: 1, confidential: 2, restricted: 3 };
      var opener = trigger;

      function nodeDetails(id) {
        return BlueprintLens.explanations && typeof BlueprintLens.explanations.details === 'function' ? BlueprintLens.explanations.details(id) : null;
      }
      function connectionFor(id) {
        return BlueprintLens.connections && typeof BlueprintLens.connections.edge === 'function' ? BlueprintLens.connections.edge(id) : null;
      }
      function classLabel(value) { return viewerText('viewer.security.class.' + value); }
      function nodesById() {
        var byId = Object.create(null);
        if (!svg) return byId;
        Array.prototype.forEach.call(svg.querySelectorAll('[data-node-id]'), function (node) {
          var id = node.getAttribute('data-node-id');
          if (id && !byId[id] && !node.closest('[data-security-overlay]')) byId[id] = node;
        });
        return byId;
      }
      function nodeLabel(id, byId) {
        var node = byId[id];
        return (node && (node.getAttribute('data-node-label') || node.getAttribute('aria-label'))) || id;
      }
      function securityOf(id) {
        var details = nodeDetails(id);
        if (!details) return null;
        var exposure = typeof details.exposure === 'string' ? details.exposure : null;
        var data = typeof details.dataClassification === 'string' && RANK[details.dataClassification] !== undefined ? details.dataClassification : null;
        return exposure || data ? { exposure: exposure, data: data } : null;
      }
      function relationships() {
        var groups = Object.create(null);
        if (!svg) return [];
        Array.prototype.forEach.call(svg.querySelectorAll('[data-edge-from][data-edge-to]'), function (edge) {
          if (edge.closest('[data-security-overlay], [data-relationship-hit-overlay], [data-semantic-lens-overlay]')) return;
          var from = edge.getAttribute('data-edge-from');
          var to = edge.getAttribute('data-edge-to');
          var id = edge.getAttribute('data-edge-id') || '';
          var key = id || edge.getAttribute('data-edge-key') || [from, to, edge.getAttribute('data-edge-label') || ''].join('\u0000');
          if (!groups[key]) groups[key] = { key: key, id: id || null, from: from, to: to, members: [] };
          groups[key].members.push(edge);
        });
        return Object.keys(groups).map(function (key) { return groups[key]; });
      }
      function strongest(values) {
        var best = null;
        values.forEach(function (value) {
          if (value && RANK[value] !== undefined && (best === null || RANK[value] > RANK[best])) best = value;
        });
        return best;
      }
      /* Pure analysis over the rendered relationships and authored metadata.
         A relationship without its own classification inherits the strongest
         classification of its two endpoints. */
      function analyze() {
        var byId = nodesById();
        var nodes = Object.keys(byId).map(function (id) { return { id: id, security: securityOf(id) }; });
        var security = Object.create(null);
        nodes.forEach(function (node) { if (node.security) security[node.id] = node.security; });
        var findings = [];
        var edges = relationships();
        var declared = 0;
        var plaintext = [];
        nodes.forEach(function (node) {
          var s = node.security;
          if (s && s.exposure === 'internet' && SENSITIVE[s.data]) {
            findings.push({ kind: 'internetSensitive', severity: s.data === 'restricted' ? 3 : 2, node: node.id,
              text: viewerText('viewer.security.finding.internetSensitive', { node: nodeLabel(node.id, byId), data: classLabel(s.data) }) });
          }
        });
        edges.forEach(function (edge) {
          var connection = edge.id ? connectionFor(edge.id) : null;
          var from = security[edge.from] || {};
          var to = security[edge.to] || {};
          var data = (connection && connection.dataClassification) || strongest([from.data, to.data]);
          edge.encryption = connection && connection.encryption ? connection.encryption : null;
          if (edge.encryption) declared += 1;
          if (edge.encryption === 'none') {
            plaintext.push(edge);
            if (SENSITIVE[data]) {
              findings.push({ kind: 'plaintext', severity: SENSITIVE[data] + 1, edge: edge.id, node: edge.from,
                text: viewerText('viewer.security.finding.plaintext', { from: nodeLabel(edge.from, byId), to: nodeLabel(edge.to, byId), data: classLabel(data) }) });
            }
          }
          if (from.exposure === 'internet' && to.exposure !== 'internet' && to.data === 'restricted') {
            findings.push({ kind: 'internetDirect', severity: 2, edge: edge.id, node: edge.to,
              text: viewerText('viewer.security.finding.internetDirect', { from: nodeLabel(edge.from, byId), to: nodeLabel(edge.to, byId), data: classLabel(to.data) }) });
          }
        });
        findings.sort(function (a, b) { return b.severity - a.severity; });
        return { byId: byId, security: security, edges: edges, plaintext: plaintext, declared: declared, findings: findings };
      }
      function hasMetadata() {
        if (BlueprintLens.connections && typeof BlueprintLens.connections.count === 'function' && BlueprintLens.connections.count() > 0) return true;
        var byId = nodesById();
        return Object.keys(byId).some(function (id) { return !!securityOf(id); });
      }
      function edgeShapes(edge) {
        if (/^(path|line|polyline)$/i.test(edge.tagName || '')) return [edge];
        return Array.prototype.slice.call(edge.querySelectorAll('path:not([data-ambient-flow-overlay]), line, polyline'));
      }
      function plaintextCopy(shape) {
        var clone = document.createElementNS(namespace, shape.tagName.toLowerCase());
        ['d', 'x1', 'y1', 'x2', 'y2', 'points'].forEach(function (name) {
          if (shape.hasAttribute(name)) clone.setAttribute(name, shape.getAttribute(name));
        });
        if (shape.getAttribute('data-motion-path')) clone.setAttribute('d', shape.getAttribute('data-motion-path'));
        clone.setAttribute('class', 'security-plaintext-edge');
        return clone;
      }
      function relativeMatrix(node) {
        try {
          var nodeMatrix = node.getScreenCTM();
          var rootMatrix = svg.getScreenCTM();
          if (!nodeMatrix || !rootMatrix) return null;
          return rootMatrix.inverse().multiply(nodeMatrix);
        } catch (_) { return null; }
      }
      function badge(node, security) {
        var box;
        try { box = node.getBBox(); } catch (_) { return null; }
        if (!box || !Number.isFinite(box.x) || !box.width) return null;
        var matrix = relativeMatrix(node);
        var parts = [];
        if (security.exposure === 'internet') parts.push(viewerText('viewer.security.exposure.internet'));
        if (security.data && SENSITIVE[security.data]) parts.push(classLabel(security.data));
        if (!parts.length) return null;
        var group = document.createElementNS(namespace, 'g');
        group.setAttribute('class', 'security-badge');
        group.setAttribute('data-security-level', security.data === 'restricted' || security.exposure === 'internet' ? 'high' : 'medium');
        if (matrix) group.setAttribute('transform', 'matrix(' + [matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f].join(' ') + ')');
        var label = parts.join(' · ');
        var width = Math.max(40, label.length * 5.4 + 12);
        var rect = document.createElementNS(namespace, 'rect');
        rect.setAttribute('x', String(box.x + box.width - width + 6));
        rect.setAttribute('y', String(box.y - 9));
        rect.setAttribute('width', String(width));
        rect.setAttribute('height', '15');
        rect.setAttribute('rx', '7.5');
        var text = document.createElementNS(namespace, 'text');
        text.setAttribute('x', String(box.x + box.width - width / 2 + 6));
        text.setAttribute('y', String(box.y + 1.6));
        text.setAttribute('text-anchor', 'middle');
        text.textContent = label;
        group.appendChild(rect);
        group.appendChild(text);
        return group;
      }
      function removeOverlay() {
        if (!svg) return;
        Array.prototype.forEach.call(svg.querySelectorAll('[data-security-overlay]'), function (element) { element.remove(); });
        Array.prototype.forEach.call(svg.querySelectorAll('[data-security-flag], [data-security-edge]'), function (element) {
          element.removeAttribute('data-security-flag');
          element.removeAttribute('data-security-edge');
        });
        svg.removeAttribute('data-security-active');
      }
      function renderOverlay(result) {
        removeOverlay();
        svg.setAttribute('data-security-active', 'true');
        var overlay = document.createElementNS(namespace, 'g');
        overlay.setAttribute('class', 'security-overlay-layer');
        overlay.setAttribute('data-security-overlay', '');
        overlay.setAttribute('aria-hidden', 'true');
        result.edges.forEach(function (edge) {
          if (!edge.encryption) return;
          edge.members.forEach(function (member) {
            member.setAttribute('data-security-edge', edge.encryption === 'none' ? 'plaintext' : 'encrypted');
          });
        });
        result.plaintext.forEach(function (edge) {
          var member = edge.members[0];
          var wrapper = document.createElementNS(namespace, 'g');
          var matrix = relativeMatrix(member);
          if (matrix) wrapper.setAttribute('transform', 'matrix(' + [matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f].join(' ') + ')');
          edgeShapes(member).forEach(function (shape) { wrapper.appendChild(plaintextCopy(shape)); });
          if (wrapper.childNodes.length) overlay.appendChild(wrapper);
        });
        Object.keys(result.security).forEach(function (id) {
          var node = result.byId[id];
          var security = result.security[id];
          if (!node) return;
          if (security.exposure === 'internet' || SENSITIVE[security.data]) node.setAttribute('data-security-flag', security.exposure === 'internet' ? 'internet' : 'sensitive');
          var mark = badge(node, security);
          if (mark) overlay.appendChild(mark);
        });
        svg.appendChild(overlay);
      }
      function renderFindings(result) {
        findingsRoot.textContent = '';
        coverage.textContent = viewerText('viewer.security.coverage', { declared: result.declared, total: result.edges.length });
        if (!result.findings.length) {
          var empty = document.createElement('li');
          empty.className = 'security-overlay-empty';
          empty.textContent = viewerText('viewer.security.none');
          findingsRoot.appendChild(empty);
          return;
        }
        result.findings.forEach(function (finding) {
          var item = document.createElement('li');
          var button = document.createElement('button');
          button.type = 'button';
          button.className = 'security-overlay-finding';
          button.setAttribute('data-finding-kind', finding.kind);
          button.setAttribute('data-severity', String(finding.severity));
          button.textContent = finding.text;
          button.addEventListener('click', function () {
            if (!BlueprintLens.focus) return;
            if (finding.edge && typeof BlueprintLens.focus.inspectRelationshipById === 'function'
              && BlueprintLens.focus.inspectRelationshipById(finding.edge, { toggle: false })) return;
            if (finding.node && typeof BlueprintLens.focus.set === 'function') BlueprintLens.focus.set(finding.node, { toggle: false });
          });
          item.appendChild(button);
          findingsRoot.appendChild(item);
        });
      }
      function isOpen() { return !!panel && !panel.hidden; }
      function open(options) {
        options = options || {};
        if (!svg || !panel || html.getAttribute('data-embed') === 'true') return false;
        opener = options.opener || trigger;
        if (BlueprintLens.semanticLens && BlueprintLens.semanticLens.isOpen && BlueprintLens.semanticLens.isOpen()) BlueprintLens.semanticLens.close({ restoreFocus: false });
        if (BlueprintLens.finder && BlueprintLens.finder.isOpen && BlueprintLens.finder.isOpen()) BlueprintLens.finder.close({ restoreFocus: false });
        if (BlueprintLens.guide && BlueprintLens.guide.isOpen && BlueprintLens.guide.isOpen()) BlueprintLens.guide.close({ restoreFocus: false });
        var result = analyze();
        renderOverlay(result);
        renderFindings(result);
        panel.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        trigger.setAttribute('aria-pressed', 'true');
        requestAnimationFrame(function () { if (closeBtn) closeBtn.focus(); });
        return true;
      }
      function close(options) {
        options = options || {};
        if (!panel) return false;
        panel.hidden = true;
        removeOverlay();
        trigger.setAttribute('aria-expanded', 'false');
        trigger.setAttribute('aria-pressed', 'false');
        if (options.restoreFocus !== false && opener && typeof opener.focus === 'function') opener.focus();
        return false;
      }
      function toggle() { return isOpen() ? close() : open({ opener: trigger }); }

      if (trigger && panel && svg) {
        trigger.hidden = !hasMetadata();
        trigger.addEventListener('click', toggle);
        if (closeBtn) closeBtn.addEventListener('click', function () { close(); });
        panel.addEventListener('keydown', function (event) {
          if (event.key === 'Escape') { event.preventDefault(); close(); }
        });
      }

      return {
        open: open,
        close: close,
        toggle: toggle,
        isOpen: isOpen,
        available: hasMetadata,
        analyze: function () {
          var result = analyze();
          return {
            declared: result.declared,
            total: result.edges.length,
            plaintext: result.plaintext.map(function (edge) { return edge.id || edge.key; }),
            findings: result.findings.map(function (finding) {
              return { kind: finding.kind, severity: finding.severity, node: finding.node || null, edge: finding.edge || null, text: finding.text };
            })
          };
        }
      };
    })();

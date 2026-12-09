const AtlasKnowledgeMap = (() => {
  const kinds = {
    models: {group: 'Methods', label: 'Method', color: '#176b59', tint: '#edf7f1'},
    tasks: {group: 'Tasks', label: 'Task', color: '#365e92', tint: '#eef3fa'},
    datasets: {group: 'Data', label: 'Dataset', color: '#116f7d', tint: '#eaf5f5'},
    benchmarks: {group: 'Benchmarks', label: 'Benchmark', color: '#685591', tint: '#f4f0fa'},
    evaluations: {group: 'Evaluations', label: 'Evaluation', color: '#8d4a58', tint: '#faeff2'},
    evidence: {group: 'Evidence', label: 'Evidence', color: '#8b5523', tint: '#fcf4e8'},
    papers: {group: 'Publications', label: 'Publication', color: '#5c6477', tint: '#f0f2f6'},
  };

  const relationships = {
    paper_id: ['Source publication', 'Record linked to this publication'],
    task_ids: ['Related task', 'Record linked to this task'],
    task_id: ['Evaluation task', 'Evaluation for this task'],
    subject_id: ['Subject of this evidence', 'Evidence about this record'],
    related_ids: ['Related evidence', 'Related evidence'],
    dataset_id: ['Evaluation dataset', 'Evaluation on this dataset'],
    dataset_ids: ['Benchmark dataset', 'Benchmark using this dataset'],
    benchmark_id: ['Benchmark study', 'Evaluation in this benchmark'],
    scores: ['Scored method', 'Evaluation with this method'],
    parent_id: ['Parent dataset', 'Dataset subset'],
  };

  const pageSize = 8;
  const networkStarts = {
    models: 'm-cellot', tasks: 't-transfer', datasets: 'd-kang', benchmarks: 'b-atlas-kang',
    evaluations: 'x-atlas-kang-lodo', evidence: 'e-cellot-patient', papers: 'p-cellot',
  };
  const startingPoints = Object.values(networkStarts);
  const normalize = value => value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase();

  function searchRank(entry, search, terms) {
    if (!search) return 0;
    if (entry.titles.includes(search) || entry.identifiers.includes(search)) return 3;
    if (entry.titles.some(title => title.startsWith(search))) return 2;
    return entry.titles.some(title => terms.every(word => title.includes(word))) ? 1 : 0;
  }

  function buildConnections(index) {
    const adjacency = new Map([...index.keys()].map(id => [id, new Map()]));
    function connect(from, to, label) {
      const links = adjacency.get(from);
      if (!links.has(to)) links.set(to, new Set());
      links.get(to).add(label);
    }
    for (const {row} of index.values()) {
      for (const [field, [forward, reverse]] of Object.entries(relationships)) {
        const value = row[field];
        const ids = field === 'scores' ? (value || []).map(score => score.model_id) :
          Array.isArray(value) ? value : [value];
        for (const id of ids) {
          if (!index.has(id) || id === row.id) continue;
          connect(row.id, id, forward);
          connect(id, row.id, reverse);
        }
      }
    }
    return adjacency;
  }

  function shortestPaths(adjacency, source) {
    const paths = new Map([[source, {parent: null, distance: 0}]]);
    const queue = [source];
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i];
      for (const next of adjacency.get(id).keys()) {
        if (paths.has(next)) continue;
        paths.set(next, {parent: id, distance: paths.get(id).distance + 1});
        queue.push(next);
      }
    }
    return paths;
  }

  function pathTo(paths, target) {
    if (!paths.has(target)) return [];
    const ids = [];
    for (let id = target; id !== null; id = paths.get(id).parent) ids.push(id);
    return ids.reverse();
  }

  function groupsOfType(ids, adjacency, index, kind, source, paths) {
    const remaining = new Set(ids);
    const groups = [];
    for (const anchor of [source, ...ids]) {
      if (!remaining.has(anchor)) continue;
      const connected = anchor === source ? paths : shortestPaths(adjacency, anchor);
      const members = [...connected.keys()].filter(id => index.get(id).key === kind);
      for (const id of members) remaining.delete(id);
      if (members.length > 1 || anchor === source) groups.push({anchor, size: members.length});
    }
    return groups.sort((left, right) => right.size - left.size);
  }

  function positions(width, height, ids, focus) {
    const compact = width < 520;
    const nodeWidth = compact ? (width - 36) / 2 : Math.min(172, (width - 74) / 3);
    const focusWidth = Math.min(190, nodeWidth + 22);
    const focusY = !compact || !ids.length ? height / 2 : ids.length <= 2 ? height * .34 : 51;
    const points = new Map([[focus, {x: width / 2, y: focusY, width: focusWidth, height: 78}]]);
    const left = nodeWidth / 2 + 12;
    const right = width - left;
    if (compact) {
      ids.forEach((id, index) => {
        const x = ids.length === 1 ? width / 2 : index % 2 ? right : left;
        const y = ids.length <= 2 ? height * .66 : 136 + Math.floor(index / 2) * ((height - 178) / 3);
        points.set(id, {x, y, width: nodeWidth, height: 64});
      });
      return points;
    }

    const orbit = [
      [width / 2, 55], [right, 83], [right, height / 2], [right, height - 83],
      [width / 2, height - 55], [left, height - 83], [left, height / 2], [left, 83],
    ];
    const order = [[], [2], [2, 6], [0, 3, 5], [1, 3, 5, 7], [0, 1, 3, 5, 7],
      [0, 1, 3, 4, 5, 7], [0, 1, 3, 4, 5, 6, 7], [0, 1, 2, 3, 4, 5, 6, 7]];
    ids.forEach((id, index) => {
      const [x, y] = orbit[order[ids.length][index]];
      points.set(id, {x, y, width: nodeWidth, height: 64});
    });
    return points;
  }

  function rim(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const scale = Math.min(from.width / (2 * Math.abs(dx)), from.height / (2 * Math.abs(dy)));
    return [from.x + dx * scale, from.y + dy * scale];
  }

  function networkLayout(viewWidth, viewHeight, ids, paths) {
    const layers = [];
    for (const id of ids) {
      const distance = paths.get(id).distance;
      (layers[distance] ??= []).push(id);
    }
    const points = new Map();
    if (viewWidth < 520) {
      const nodeWidth = Math.min(174, (viewWidth - 38) / 2);
      let top = 50;
      for (const layer of layers) {
        layer.forEach((id, i) => {
          const lone = i === layer.length - 1 && i % 2 === 0;
          const x = lone ? viewWidth / 2 : viewWidth * (i % 2 ? .75 : .25);
          points.set(id, {x, y: top + Math.floor(i / 2) * 77, width: nodeWidth, height: 64});
        });
        top += Math.ceil(layer.length / 2) * 77 + 22;
      }
      return {width: viewWidth, height: Math.max(viewHeight, top - 20), points};
    }
    const width = Math.max(viewWidth, layers.length * 178 + 24);
    const height = Math.max(viewHeight, Math.max(...layers.map(layer => layer.length)) * 76 + 28);
    const columnWidth = width / layers.length;
    const nodeWidth = Math.min(172, columnWidth - 28);
    layers.forEach((layer, column) => {
      layer.forEach((id, i) => points.set(id, {
        x: (column + .5) * columnWidth, y: height / 2 + (i - (layer.length - 1) / 2) * 76,
        width: nodeWidth, height: 64,
      }));
    });
    return {width, height, points};
  }

  function drawConnections(canvas, dimensions, points, adjacency, index, focus, active, zoom, paths, traced) {
    const {width, height} = dimensions;
    const density = Math.min(3, (window.devicePixelRatio || 1) * zoom);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(density, 0, 0, density, 0, 0);
    const ids = [...points.keys()];
    function line(from, to, color, strong, secondary) {
      const start = rim(points.get(from), points.get(to));
      const end = rim(points.get(to), points.get(from));
      ctx.globalAlpha = secondary ? .30 : strong ? .88 : .52;
      ctx.strokeStyle = color;
      ctx.lineWidth = strong ? 2.3 : 1.35;
      ctx.setLineDash(secondary ? [4, 5] : []);
      ctx.beginPath();
      ctx.moveTo(...start);
      ctx.lineTo(...end);
      ctx.stroke();
    }
    const primary = [];
    ids.forEach((id, i) => {
      for (const other of ids.slice(i + 1)) {
        if (!adjacency.get(id).has(other)) continue;
        if (paths ? paths.get(id).parent === other || paths.get(other).parent === id : id === focus) {
          const child = paths?.get(id).parent === other ? id : other;
          primary.push([id, other, child]);
        } else {
          line(id, other, '#627f86', false, true);
        }
      }
    });
    for (const [id, other, child] of primary) {
      line(id, other, kinds[index.get(child).key].color, traced || id === active || other === active, false);
    }
  }

  function mount(root, {index, route, name, esc, recordHref, saveParams}) {
    const t = AtlasLocale.text;
    const show = (text, values) => esc(t(text, values));
    const parameters = new URLSearchParams(route.params);
    const network = Object.hasOwn(kinds, parameters.get('network')) ? parameters.get('network') : '';
    const entriesPerPage = network ? 6 : pageSize;
    const requested = index.has(route.id) ? route.id : 'm-cellot';
    const focus = network && index.get(requested).key !== network ? networkStarts[network] : requested;
    const current = index.get(focus);
    const adjacency = buildConnections(index);
    const connections = adjacency.get(focus);
    const paths = network ? shortestPaths(adjacency, focus) : null;
    const target = paths && index.has(parameters.get('to')) && parameters.get('to') !== focus ? parameters.get('to') : '';
    const routeIds = target ? pathTo(paths, target) : [];
    const localized = texts => texts.filter(Boolean).map(String).flatMap(text =>
      Object.hasOwn(ZH, text) ? [text, ZH[text]] : [text]);
    const collator = new Intl.Collator(AtlasLocale.language);
    const compareNames = (left, right) => collator.compare(t(name(left)), t(name(right)));
    const choices = [...index.values()].map(({key, row}) => ({
      id: row.id, key, row,
      titles: localized([name(row)]).map(normalize),
      identifiers: [row.id, row.doi, row.accession].filter(Boolean).map(value => normalize(String(value))),
      matches: normalize(localized([
        name(row), row.id, row.accession, row.doi, row.pmid, row.citation, row.family, row.context,
        row.estimand, row.readout, row.scope, row.finding, kinds[key].label, kinds[key].group,
      ]).join(' ')),
    })).sort((left, right) => compareNames(left.row, right.row));
    const byId = new Map(choices.map(choice => [choice.id, choice]));
    const typed = network ? choices.filter(choice => choice.key === network).map(choice => choice.id) : [];
    const networks = network ? groupsOfType(typed, adjacency, index, network, focus, paths) : [];
    const networkTargets = network ? typed.filter(id => id !== focus && paths.has(id)).sort((left, right) =>
      paths.get(left).distance - paths.get(right).distance) : [];
    const groups = Object.entries(kinds).map(([key, kind]) => ({
      key, kind, ids: [...connections.keys()].filter(id => index.get(id).key === key)
        .sort((left, right) => compareNames(index.get(left).row, index.get(right).row)),
    })).filter(group => group.ids.length);
    const all = [];
    for (let i = 0; i < Math.max(0, ...groups.map(group => group.ids.length)); i++) {
      for (const group of groups) if (group.ids[i]) all.push(group.ids[i]);
    }

    function mapHref(id, changes) {
      const next = new URLSearchParams(parameters);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return `#map/${id}${next.size ? `?${next.toString()}` : ''}`;
    }
    const focusHref = id => id === focus ? mapHref(id, {}) :
      mapHref(id, {links: '', page: '', to: '', network: network ? index.get(id).key : ''});
    const pathHref = id => mapHref(focus, {to: id});
    const networkHref = kind => mapHref(!kind || current.key === kind ? focus : networkStarts[kind],
      {network: kind, page: '', links: '', to: ''});
    const relationBetween = (from, to) => [...adjacency.get(from).get(to)].map(label => t(label)).join(' · ');
    const relation = id => relationBetween(focus, id);
    const nodeRelation = id => paths ? relationBetween(paths.get(id).parent, id) : relation(id);
    const styleFor = kind => `--map-color:${kind.color};--map-tint:${kind.tint}`;
    const typeName = key => show(kinds[key].label);
    const countText = count => t(count === 1 ? '{count} result' : '{count} results', {count});
    const pathPanel = target ? `<section class="map-path" aria-labelledby="map-path-title">
      <div class="map-path-header">
        <h2 id="map-path-title">${show('Connection path')}</h2>
        <a data-map-path="" href="${esc(pathHref(''))}">${show('Back to network')}</a>
      </div>
      ${routeIds.length ? `<ol>${routeIds.map((id, i) => `<li style="${styleFor(kinds[index.get(id).key])}">
        ${i ? `<small>${esc(relationBetween(routeIds[i - 1], id))}</small>` : ''}
        <a href="${esc(recordHref(id))}">${show(name(index.get(id).row))}</a></li>`).join('')}</ol>` :
        `<p>${show('No recorded path connects {source} and {target}.', {
          source: t(name(current.row)), target: t(name(index.get(target).row)),
        })}</p>`}
      <a data-map-target="${esc(target)}" href="${esc(focusHref(target))}">${show('Start from this result')}</a>
    </section>` : '';
    root.innerHTML = `<section class="panel map-lookup" aria-label="${show('Find a record')}">
      <form id="map-search">
        <label class="field" for="map-query">${show('Find a record')}
          <input id="map-query" type="search" maxlength="160" autocomplete="off" value="${esc(parameters.get('q'))}" placeholder="${show('Name, keyword, DOI or accession')}"></label>
        <label class="field" for="map-kind">${show('Record type')}
          <select id="map-kind"><option value="">${show('All types')}</option>${Object.entries(kinds).map(([key, kind]) =>
            `<option value="${key}"${parameters.get('type') === key ? ' selected' : ''}>${show(kind.group)}</option>`).join('')}</select>
        </label>
      </form>
      <p id="map-match-count" class="map-match-count" role="status"></p>
      <div id="map-choices" class="map-choices"></div>
      <button class="button map-more" id="map-more" type="button" hidden>${show('Show more results')}</button>
    </section>
    <section class="map-board"${target ? ` data-map-route="${routeIds.length ? 'path' : 'unconnected'}"` : ''}
      aria-label="${show('Related records')}">
      <div class="map-network-tools">
        <div class="map-modes" role="group" aria-label="${show('Map mode')}">
          <a class="map-chip" data-map-network="" href="${esc(networkHref(''))}"${network ? '' : ' aria-current="true"'}>${show('Direct connections')}</a>
          <a class="map-chip" data-map-network="${current.key}" href="${esc(networkHref(current.key))}"${network ? ' aria-current="true"' : ''}>${show('Networks by type')}</a>
        </div>
        ${network ? `<div class="map-network-kinds" role="group" aria-label="${show('Network type')}">
          ${Object.entries(kinds).map(([key, kind]) => `<a class="map-chip" data-map-network="${key}" style="${styleFor(kind)}"
            href="${esc(networkHref(key))}"${key === network ? ' aria-current="true"' : ''}>
            <span class="map-dot" aria-hidden="true"></span>${show(kind.group)}</a>`).join('')}
        </div>
        <div class="map-network-context">
          <span>${show('{count} of {total} records of this type in this group', {count: networkTargets.length + 1, total: typed.length})}</span>
          ${networks.length > 1 ? `<label class="map-network-group">${show('Connected group')}
            <select id="map-network-group">${networks.map(({anchor, size}) => `<option value="${esc(anchor)}"${anchor === focus ? ' selected' : ''}>
              ${show('{record} · {count} in group', {record: t(name(index.get(anchor).row)), count: size})}</option>`).join('')}</select></label>` : ''}
        </div>` : ''}
      </div>
      <div class="map-board-tools">
        ${network ? (target ? '' : `<p class="map-context">${show('Select a network node or use “Show path” on a search result.')}</p>`) :
          `<div class="map-kinds" role="group" aria-label="${show('Filter connections')}">
          <button class="map-chip" type="button" data-map-kind="">${show('All connections')} <span>${connections.size}</span></button>
          ${groups.map(({key, kind, ids}) => `<button class="map-chip" style="${styleFor(kind)}" type="button" data-map-kind="${key}">
            <span class="map-dot" aria-hidden="true"></span>${show(kind.group)} <span>${ids.length}</span></button>`).join('')}
        </div>`}
        <div class="map-zoom" role="group" aria-label="${show('Map zoom')}">
          <button type="button" data-map-zoom="-1" aria-label="${show('Zoom out')}" title="${show('Zoom out')}" disabled>−</button>
          <button type="button" data-map-zoom="0" aria-label="${show(network ? 'Reset zoom' : 'Fit to view')}" disabled>${show(network ? 'Reset' : 'Fit')}</button>
          <button type="button" data-map-zoom="1" aria-label="${show('Zoom in')}" title="${show('Zoom in')}">+</button>
        </div>
      </div>
      <div class="map-viewport" tabindex="0" role="region" aria-label="${show('Map view')}">
        <div class="map-extent"><div class="map-plane">
          <canvas aria-hidden="true"></canvas><div id="map-nodes"></div>
        </div></div>
      </div>
      ${pathPanel}
      <div class="map-footer">
        <p id="map-context" class="map-context">${show('Select a node to follow its connections.')}</p>
        <div class="map-pager" id="map-pager" hidden>
          <button type="button" data-map-page="-1" aria-label="${show('Previous connections')}">‹</button>
          <span id="map-page-count" role="status"></span>
          <button type="button" data-map-page="1" aria-label="${show('Next connections')}">›</button>
        </div>
      </div>
      ${connections.size ? `<details class="map-related"><summary>${show(network ? 'View {count} direct links from the start' :
        'View all {count} connected records', {count: connections.size})}</summary>
        <div class="map-related-groups">${groups.map(({kind, ids}) => `<section>
          <h3 style="${styleFor(kind)}"><span class="map-dot" aria-hidden="true"></span>${show(kind.group)}</h3>
          <ul>${ids.map(id => `<li><a data-map-target="${esc(id)}" href="${esc(focusHref(id))}">${show(name(index.get(id).row))}</a>
            <small>${esc(relation(id))}</small></li>`).join('')}</ul></section>`).join('')}</div>
      </details>` : ''}
    </section>`;

    const query = root.querySelector('#map-query');
    const searchKind = root.querySelector('#map-kind');
    const optionList = root.querySelector('#map-choices');
    const count = root.querySelector('#map-match-count');
    const more = root.querySelector('#map-more');
    const viewport = root.querySelector('.map-viewport');
    const extent = root.querySelector('.map-extent');
    const plane = root.querySelector('.map-plane');
    const canvas = plane.querySelector('canvas');
    const nodes = root.querySelector('#map-nodes');
    const context = root.querySelector('#map-context');
    const pager = root.querySelector('#map-pager');
    const chips = [...root.querySelectorAll('[data-map-kind]')];
    const arrows = [...root.querySelectorAll('[data-map-page]')];
    const zoomButtons = [...root.querySelectorAll('[data-map-zoom]')];

    let limit = pageSize;
    const selectedGroup = groups.find(group => group.key === parameters.get('links'));
    const savedPage = Math.floor(Number(parameters.get('page'))) || 1;
    let selectedKind = selectedGroup?.key || '';
    const initialCount = network ? networkTargets.length : (selectedGroup?.ids.length ?? all.length);
    let page = Math.max(0, Math.min(savedPage, Math.ceil(initialCount / entriesPerPage)) - 1);
    let zoom = 1;
    let hovered = null;
    let shown = [];
    let points;
    let dimensions;

    const defaultContext = () => network ? '' :
      t(connections.size ? 'Select a node to follow its connections.' : 'This record has no linked entries.');

    function paintChoices() {
      const search = normalize(query.value.trim());
      const terms = search.split(/\s+/).filter(Boolean);
      const featured = !search && !searchKind.value;
      const records = featured ? startingPoints.map(id => byId.get(id)).filter(Boolean) :
        choices.filter(entry => (!searchKind.value || entry.key === searchKind.value) && terms.every(word => entry.matches.includes(word)))
          .map(entry => ({...entry, rank: searchRank(entry, search, terms)}))
          .sort((left, right) => right.rank - left.rank);
      count.textContent = featured ? t('Suggested starting points') : countText(records.length);
      optionList.innerHTML = records.length ? `<ul>${records.slice(0, limit).map(({id, key, row}) => `<li>
        <a class="map-result" data-map-target="${esc(id)}" href="${esc(focusHref(id))}"${id === focus ? ' aria-current="true"' : ''} style="${styleFor(kinds[key])}">
          <span class="map-dot" aria-hidden="true"></span><span><strong>${show(name(row))}</strong>
          <small>${typeName(key)}${row.accession ? ` · ${esc(row.accession)}` : ''}</small></span></a>
        ${network && id !== focus ? `<a class="map-path-action" data-map-path="${esc(id)}" href="${esc(pathHref(id))}"
          aria-label="${show('Show path to {record}', {record: t(name(row))})}">${show('Show path')}</a>` : ''}</li>`).join('')}</ul>` :
        `<p class="map-empty">${show('No matching entries. Try a different term or clear the filter.')}</p>`;
      more.hidden = limit >= records.length;
    }

    function syncRoute() {
      for (const [key, value] of [
        ['q', query.value.trim()], ['type', searchKind.value], ['links', selectedKind], ['page', page ? String(page + 1) : ''],
      ]) {
        if (value) parameters.set(key, value);
        else parameters.delete(key);
      }
      saveParams(`map/${focus}`, parameters);
      for (const node of root.querySelectorAll('[data-map-target]')) {
        node.setAttribute('href', focusHref(node.dataset.mapTarget));
      }
      for (const node of root.querySelectorAll('[data-map-path]')) {
        node.setAttribute('href', pathHref(node.dataset.mapPath));
      }
      for (const node of root.querySelectorAll('[data-map-network]')) {
        node.setAttribute('href', networkHref(node.dataset.mapNetwork));
      }
    }

    function updateLookup() {
      limit = pageSize;
      syncRoute();
      paintChoices();
    }

    function paintLayout() {
      const box = viewport.getBoundingClientRect();
      const viewWidth = Math.max(280, Math.floor(box.width - 2));
      const viewHeight = Math.max(target ? 160 : 400, Math.floor(box.height - 2));
      const layout = network ? networkLayout(viewWidth, viewHeight, [focus, ...shown], paths) :
        {width: viewWidth, height: viewHeight, points: positions(viewWidth, viewHeight, shown, focus)};
      const {width, height} = layout;
      dimensions = {width, height};
      points = layout.points;
      viewport.classList.toggle('map-zoomed', zoom > 1 || width > viewWidth || height > viewHeight);
      plane.style.width = `${width}px`;
      plane.style.height = `${height}px`;
      plane.style.transform = `scale(${zoom})`;
      extent.style.width = `${Math.ceil(width * zoom)}px`;
      extent.style.height = `${Math.ceil(height * zoom)}px`;
      for (const node of nodes.children) {
        const point = points.get(node.dataset.mapNode);
        Object.assign(node.style, {left: `${point.x}px`, top: `${point.y}px`,
          width: `${point.width}px`, height: `${point.height}px`});
      }
      drawConnections(canvas, dimensions, points, adjacency, index, focus, hovered, zoom, paths, routeIds.length > 1);
    }

    function paintGraph() {
      const visible = network ? networkTargets : selectedKind ? groups.find(group => group.key === selectedKind).ids : all;
      const pageEntries = visible.slice(page * entriesPerPage, (page + 1) * entriesPerPage);
      if (target) shown = routeIds.slice(1);
      else if (!network) shown = pageEntries;
      else if (pageEntries.length) shown = [...new Set(pageEntries.flatMap(id => pathTo(paths, id).slice(1)))];
      else shown = all.slice(0, pageSize);
      hovered = null;
      for (const chip of chips) chip.setAttribute('aria-pressed', String(chip.dataset.mapKind === selectedKind));
      nodes.innerHTML = `<a class="map-node map-center" id="map-center" data-map-node="${esc(focus)}"
          title="${show(name(current.row))}" href="${esc(recordHref(focus))}">
        <small>${typeName(current.key)}</small><strong>${show(name(current.row))}</strong><span>${show('Open record')}</span></a>
        ${shown.map(id => {
          const {key, row} = index.get(id);
          const action = network ? 'Show path to {record}' : 'Focus map on {record}';
          const annotation = nodeRelation(id);
          return `<a class="map-node${network && key !== network ? ' map-bridge' : ''}" style="${styleFor(kinds[key])}"
            data-map-node="${esc(id)}" ${network ? 'data-map-path' : 'data-map-target'}="${esc(id)}"
            href="${esc(network ? pathHref(id) : focusHref(id))}" title="${esc(`${t(name(row))} · ${annotation}`)}"
            aria-label="${show(action, {record: t(name(row))})}" aria-description="${esc(annotation)}">
            <small><span class="map-dot" aria-hidden="true"></span>${typeName(key)}</small>
            <strong>${show(key === 'papers' ? row.citation : name(row))}</strong></a>`;
        }).join('')}`;
      context.textContent = defaultContext();
      pager.hidden = !!target || visible.length <= entriesPerPage;
      root.querySelector('#map-page-count').textContent = t('{first}–{last} of {count}', {
        first: page * entriesPerPage + 1, last: page * entriesPerPage + pageEntries.length, count: visible.length,
      });
      arrows[0].disabled = page === 0;
      arrows[1].disabled = (page + 1) * entriesPerPage >= visible.length;
      paintLayout();
    }

    function setZoom(value) {
      if (value === zoom) return;
      const x = (viewport.scrollLeft + viewport.clientWidth / 2) / zoom;
      const y = (viewport.scrollTop + viewport.clientHeight / 2) / zoom;
      zoom = value;
      paintLayout();
      viewport.scrollTo(x * zoom - viewport.clientWidth / 2, y * zoom - viewport.clientHeight / 2);
      zoomButtons[0].disabled = zoom <= 1;
      zoomButtons[1].disabled = zoom <= 1;
      zoomButtons[2].disabled = zoom >= 2;
    }

    function highlight(id) {
      hovered = id;
      context.textContent = id ? `${nodeRelation(id)} · ${t(name(index.get(id).row))}` : defaultContext();
      drawConnections(canvas, dimensions, points, adjacency, index, focus, hovered, zoom, paths, routeIds.length > 1);
    }

    query.addEventListener('input', updateLookup);
    searchKind.addEventListener('change', updateLookup);
    root.querySelector('#map-network-group')?.addEventListener('change', event => {
      location.hash = focusHref(event.target.value);
    });
    root.querySelector('#map-search').addEventListener('submit', event => {
      event.preventDefault();
      optionList.querySelector('a')?.click();
    });
    query.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        optionList.querySelector('a')?.focus();
      }
    });
    more.addEventListener('click', () => {
      const firstAdded = limit;
      limit += pageSize;
      paintChoices();
      optionList.querySelectorAll('a')[firstAdded]?.focus();
    });
    for (const chip of chips) chip.addEventListener('click', () => {
      selectedKind = chip.dataset.mapKind;
      page = 0;
      syncRoute();
      paintGraph();
      setZoom(1);
    });
    for (const arrow of arrows) arrow.addEventListener('click', () => {
      page += Number(arrow.dataset.mapPage);
      syncRoute();
      paintGraph();
      if (arrow.disabled) arrows.find(button => !button.disabled)?.focus();
    });
    for (const button of zoomButtons) button.addEventListener('click', () => {
      const direction = Number(button.dataset.mapZoom);
      setZoom(direction ? Math.min(2, Math.max(1, zoom + direction * .25)) : 1);
    });
    nodes.addEventListener('pointerover', event => {
      const node = event.target.closest('[data-map-node]');
      if (node?.id !== 'map-center' && node?.dataset.mapNode !== hovered) highlight(node?.dataset.mapNode || null);
    });
    nodes.addEventListener('pointerleave', () => highlight(null));
    nodes.addEventListener('focusin', event => highlight(event.target.id === 'map-center' ? null : event.target.dataset.mapNode));
    nodes.addEventListener('focusout', () => highlight(null));

    paintChoices();
    paintGraph();
    const resize = new ResizeObserver(paintLayout);
    resize.observe(viewport);
    return () => resize.disconnect();
  }

  return {mount};
})();

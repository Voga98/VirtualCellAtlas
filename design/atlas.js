(function () {
  'use strict';

  const catalog = DATA;
  const t = AtlasLocale.text;
  const show = (value, variables) => esc(t(value, variables));
  const inputNames = catalog.meta.inputs;
  const sections = {
    models: 'Methods', datasets: 'Data', tasks: 'Tasks', evidence: 'Evidence',
    benchmarks: 'Benchmarks', evaluations: 'Evaluations', papers: 'Publications',
  };

  const nav = [
    ['home', 'Home', []],
    ['database', 'Database', ['models', 'datasets', 'tasks', 'evidence']],
    ['map', 'Research map', []],
    ['analysis', 'Analysis & evaluation', ['benchmarks', 'evaluations', 'compare', 'finder', 'lab']],
    ['release', 'Resources', ['papers']],
  ];
  const kindNames = {
    author_computation: 'Author computational evaluation', author_experiment: 'Author experimental evidence',
    independent_evaluation: 'Independent benchmark', theory: 'Theory', reference: 'Resource documentation',
    atlas_evaluation: 'Atlas original benchmark',
  };
  const originNames = {
    independent: 'Independent benchmark', model_authors: 'Model author evaluation',
    evaluation_authors: 'Evaluation method study', atlas_original: 'Atlas original benchmark',
  };
  const index = new Map();
  for (const key of Object.keys(sections)) {
    for (const row of catalog[key]) index.set(row.id, {key, row});
  }
  const get = id => index.get(id)?.row;
  const name = row => row.name || row.title || row.claim;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));
  const words = values => values.map(show).join(t(', '));
  const safeUrl = value => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' ? url.href : '';
    } catch { return ''; }
  };
  const external = (value, label) => {
    const url = safeUrl(value);
    return url ? `<a href="${esc(url)}">${show(label)}</a>` : '';
  };
  const recordHref = id => {
    const {key} = index.get(id);
    return `#${key === 'tasks' ? 'finder' : key}/${id}`;
  };
  const link = (id, label) => {
    const entry = index.get(id);
    if (!entry) return show(label || id);
    return `<a href="${esc(recordHref(id))}">${show(label || name(entry.row))}</a>`;
  };
  const tags = values => values.map(label => `<span class="tag">${show(label)}</span>`).join('');
  const intro = (title, desc = '') => `<div class="intro"><h1 id="title">${show(title)}</h1>${desc ? `<p class="lede">${show(desc)}</p>` : ''}</div>`;
  const recordIntro = (record, desc = '') => `<div class="record-heading">
    ${intro(name(record), desc)}<a class="button" href="#map/${esc(record.id)}">${show('View on the map')}</a></div>`;
  const panel = (title, body) => `<section class="panel"><h2>${show(title)}</h2>${body}</section>`;
  const fields = pairs => `<dl>${pairs.map(([label, value]) => `<dt>${show(label)}</dt><dd>${value}</dd>`).join('')}</dl>`;
  const links = ids => `<ul class="links">${ids.map(id => `<li>${link(id)}</li>`).join('')}</ul>`;
  const empty = msg => `<p class="panel">${show(msg)}</p>`;
  const back = (section, label) => `<a class="breadcrumb" href="#${section}">‹ ${show(label)}</a>`;
  const related = (title, ids) => ids.length ? `<div class="section">${panel(title, links([...new Set(ids)]))}</div>` : '';
  const requested = new Set();
  const recordsPerPage = 18;
  const searchIndex = new Map();
  const main = document.getElementById('app');
  let route;
  let labPlayback;
  let unmountMap;

  function readRoute() {
    const [path, query = ''] = location.hash.slice(1).split('?');
    const [key, id] = path.split('/');
    return {key: key || 'home', id, params: new URLSearchParams(query)};
  }

  function saveParams(path, params) {
    const suffix = params.size ? `?${params}` : '';
    history.replaceState(null, '', `#${path}${suffix}`);
  }

  function catalogHref(key, query = '') {
    return `#${key}${query ? `?${new URLSearchParams({q: query})}` : ''}`;
  }

  function homeResearchPath() {
    const example = get('x-atlas-kang-lodo');
    const method = get('m-cellot');
    const task = get(example.task_id);
    const dataset = get(example.dataset_id);
    const node = (id, type, title, className) =>
      `<div class="home-node ${className}"><small>${show(type)}</small>${link(id, title)}</div>`;
    return `<section class="home-graph" aria-labelledby="home-path-title">
      <div class="home-graph-heading"><h2 id="home-path-title">${show('From task to evidence')}</h2>
        <a href="#map/${esc(task.id)}">${show('Open map')}<span aria-hidden="true"> ›</span></a></div>
      <div class="home-graph-nodes">
        ${node(task.id, 'Task', 'Transfer a response to a new context', 'home-task')}
        <div class="home-branches">
          ${node(method.id, 'Method', method.name, 'home-method')}
          <div class="home-study-branch">
            ${node(example.id, 'Evaluation', 'Kang donor holdout', 'home-evaluation')}
            ${node(dataset.id, 'Dataset', dataset.name, 'home-data')}
          </div>
        </div>
      </div>
    </section>`;
  }

  function home() {
    return `<section class="hero">
      <div class="hero-copy">
        <h1 id="title">${show('Explore the virtual cell landscape')}</h1>
        <p>${show('Find single-cell methods, datasets and tasks. Follow their results back to the experiments and publications.')}</p>
        <form class="home-search" id="home-search" role="search">
          <label class="sr-only" for="home-query">${show('Search the atlas')}</label>
          <div class="search-field"><span class="search-symbol" aria-hidden="true"></span>
            <input id="home-query" type="search" name="q" value="${esc(route.params.get('q'))}"
              placeholder="${show('Name, DOI or accession')}"></div>
          <button class="button primary" type="submit">${show('Search')}</button>
        </form>
      </div>${homeResearchPath()}
    </section>
    <div class="stats" aria-label="${show('Catalog counts')}">${[
      ['models', catalog.models.length, 'Research methods'],
      ['datasets', catalog.meta.source_counts.distinct_data_resources, 'Data studies'],
      ['tasks', catalog.tasks.length, 'Research tasks'],
    ].map(([key, count, label]) => `<a href="#${key}"><strong>${count}</strong><span>${show(label)}</span><span aria-hidden="true">›</span></a>`).join('')}</div>
    <section class="home-questions">
      <h2>${show('Start with a research question')}</h2>
      <div class="question-grid">${[
        ['finder', 'Which methods fit my task?', 'Match a goal to your available inputs.'],
        ['benchmarks/coverage', 'What was held out in testing?', 'Check evaluation datasets, splits and metrics.'],
        ['lab', 'Why do identical snapshots give opposite predictions?', 'Follow one perturbation through the dynamics animation.'],
      ].map(([path, title, desc]) => `<a href="#${path}" class="question-card">
        <h3>${show(title)}</h3><p>${show(desc)}</p><span aria-hidden="true">›</span></a>`).join('')}</div>
    </section>`;
  }

  function datasetContext(row) {
    if (!row.source) return show(row.context);
    const [species, tissues] = row.context.split(' · ');
    return tissues ? show(species) + ' · ' + words(tissues.split(', ')) : show(species);
  }

  function datasetDesign(row) {
    if (!row.source) return show(row.design);
    const [category, original] = row.design.split(/ · (.*)/s);
    return show(category) + (original && original !== row.name ? `<br><span lang="en">${esc(original)}</span>` : '');
  }

  const measurement = row => row.source ? words(row.readout.split(', ')) : show(row.readout);

  const listConfig = {
    models: {field: 'family', label: 'Model area', search: 'Search models', hint: row =>
      `${tags([row.family])}${row.depth === 'workflow' ? `<p>${show(row.output)}</p>` : ''}`},
    datasets: {field: 'kind', label: 'Data type', search: 'Search data', hint: row => `<small>${measurement(row)}</small><p>${datasetContext(row)}</p>`},
    benchmarks: {field: 'origin', label: 'Study origin', search: 'Search benchmarks', values: originNames,
      hint: row => `${tags([originNames[row.origin]])}<p>${show(row.design)}</p>`},
    evidence: {field: 'kind', label: 'Evidence type', search: 'Search evidence', values: kindNames,
      hint: row => tags([kindNames[row.kind]])},
    papers: {search: 'Search publications', hint: row => `<p>${esc(row.citation)}</p><small>${esc(row.doi)}</small>`},
    tasks: {search: 'Search tasks', hint: row => `<p>${show(row.estimand)}</p>`},
    evaluations: {search: 'Search evaluations', hint: row => `<p>${show(row.estimand)}</p>`},
  };

  function directory(key) {
    const config = listConfig[key] || {};
    const filters = config.field ? [...new Set(catalog[key].map(row => row[config.field]))]
      .sort((a, b) => t(config.values?.[a] || a).localeCompare(t(config.values?.[b] || b), AtlasLocale.language)) : [];
    const depth = route.params.get('depth');
    const query = route.params.get('q') || '';
    return intro(sections[key] || 'Database') + `<div class="catalog-layout">
      <aside class="catalog-sidebar">
        <nav id="catalog-nav" aria-label="${show('Catalog sections')}">
          ${[['database', 'All records', index.size], ...Object.entries(sections).map(([section, label]) =>
            [section, label, catalog[section].length])].map(([section, label, count]) =>
            `<a data-catalog-key="${section}" href="${esc(catalogHref(section, query))}"${section === key ? ' aria-current="page"' : ''}>
              <span>${show(label)}</span><small>${count}</small></a>`).join('')}
        </nav>
        ${config.field ? `<label class="field">${show(config.label)}<select id="filter"><option value="">${show('All')}</option>${filters.map(value =>
          `<option value="${esc(value)}"${route.params.get('f') === value ? ' selected' : ''}>${show(config.values?.[value] || value)}</option>`).join('')}</select></label>` : ''}
        ${key === 'models' ? `<label class="compare"><input type="checkbox" id="depth"${depth === 'workflow' ? ' checked' : ''}>
          ${show('With workflow details')}</label>
          ${depth === 'source_index' ? `<a id="clear-legacy-depth" href="#models">${show('Clear filters')}</a>` : ''}` : ''}
      </aside>
      <div class="catalog-body">
        <label class="search-field"><span class="sr-only">${show(config.search || 'Search the atlas')}</span>
          <span class="search-symbol" aria-hidden="true"></span>
          <input id="query" type="search" value="${esc(query)}" placeholder="${show('Name, task, DOI or accession')}"></label>
        <div class="catalog-tools">
          <p id="match-count" class="status-line" role="status"></p>
          ${key === 'models' ? `<div class="actions"><a class="button" id="open-compare" href="#compare">${show('Compare')}</a>
            <button class="button" id="clear-compare" type="button">${show('Clear selection')}</button></div>` : ''}
          ${key === 'benchmarks' || key === 'evaluations' ? `<a href="#benchmarks/coverage">${show('Evaluations by task')}</a>` : ''}
        </div>
        <div class="records" id="results"></div>
        <div class="catalog-pagination" id="catalog-pagination" hidden>
          <button class="button" id="catalog-previous" type="button">${show('Previous page')}</button>
          <span id="catalog-page"></span>
          <button class="button" id="catalog-next" type="button">${show('Next page')}</button>
        </div>
      </div></div>`;
  }

  function searchable(row) {
    if (!searchIndex.has(row.id)) {
      const context = [row, get(row.paper_id), get(row.subject_id), ...(row.task_ids || []).map(get)];
      const values = context.flatMap(record => Object.values(record || {}));
      if (row.source) values.push(...row.context.split(/ · |, /), ...row.readout.split(', '));
      const translations = values.filter(value => typeof value === 'string' && Object.hasOwn(ZH, value))
        .map(value => ZH[value]);
      searchIndex.set(row.id, {
        text: [JSON.stringify(context), ...translations].join(' ').toLowerCase(),
        titles: [name(row), Object.hasOwn(ZH, name(row)) && ZH[name(row)], row.accession, row.doi, row.id]
          .filter(Boolean).map(value => String(value).toLowerCase()),
      });
    }
    return searchIndex.get(row.id);
  }

  function populateDirectory() {
    const key = route.key;
    const config = listConfig[key] || {};
    const query = document.getElementById('query').value.trim().toLowerCase();
    const filter = document.getElementById('filter')?.value ?? '';
    const params = readRoute().params;
    const depth = params.get('depth');
    const filtersDepth = key === 'models' && (depth === 'workflow' || depth === 'source_index');
    const legacy = document.getElementById('clear-legacy-depth');
    if (legacy) legacy.hidden = depth !== 'source_index';
    const terms = query.split(/\s+/).filter(Boolean);
    const entries = key === 'database' ? [...index.values()] : catalog[key].map(row => index.get(row.id));
    const matches = entries.filter(({row}) => (!filter || row[config.field] === filter) &&
      (!filtersDepth || row.depth === depth) && terms.every(term => searchable(row).text.includes(term)));
    if (query) {
      const rank = row => {
        const titles = searchable(row).titles;
        if (titles.includes(query)) return 2;
        return Number(titles.some(title => title.includes(query)));
      };
      matches.sort((left, right) => rank(right.row) - rank(left.row));
    }
    const lastPage = Math.max(1, Math.ceil(matches.length / recordsPerPage));
    const page = Math.max(1, Math.min(lastPage, Number.parseInt(params.get('page'), 10) || 1));
    const visible = matches.slice((page - 1) * recordsPerPage, page * recordsPerPage);
    document.getElementById('results').innerHTML = visible.length ? visible.map(({key: type, row}) =>
      `<article class="record">
        ${key === 'database' ? `<small class="record-type">${show(sections[type])}</small>` : ''}
        <h2 class="record-title">${link(row.id)}</h2>
        ${row.paper_id ? `<small class="record-citation">${esc(get(row.paper_id).citation)}</small>` : ''}
        <div class="record-summary">${listConfig[type].hint(row)}</div>
        ${key === 'models' && row.depth === 'workflow' ? `<label class="compare"><input type="checkbox" data-compare="${esc(row.id)}"${requested.has(row.id) ? ' checked' : ''}>
          ${show('Select for comparison')}<span class="sr-only"> ${esc(row.name)}</span></label>` : ''}
      </article>`).join('') : empty('No matching entries. Try a different term or clear the filter.');
    document.getElementById('catalog-pagination').hidden = lastPage === 1;
    document.getElementById('catalog-page').textContent = t('Page {page} of {total}', {page, total: lastPage});
    const previous = document.getElementById('catalog-previous');
    const next = document.getElementById('catalog-next');
    previous.disabled = page <= 1;
    next.disabled = page >= lastPage;
    previous.dataset.catalogPage = page - 1;
    next.dataset.catalogPage = page + 1;
    updateDirectoryStatus(matches.length);
  }

  function updateDirectoryStatus(count) {
    const result = document.getElementById('match-count');
    result.dataset.count = count;
    const found = t(count === 1 ? '{count} result' : '{count} results', {count});
    result.textContent = route.key === 'models' && requested.size ?
      t('{results} · {selected} selected', {results: found, selected: requested.size}) : found;
    if (route.key === 'models') {
      document.getElementById('open-compare').href = `#compare?ids=${[...requested].join(',')}`;
      document.getElementById('clear-compare').disabled = requested.size === 0;
      for (const box of main.querySelectorAll('input[data-compare]')) box.disabled = requested.size === 3 && !box.checked;
    }
  }

  const requirements = groups => groups.map(group => group.map(id => show(inputNames[id])).join(t(' or '))).join('<br>');
  const modelRows = m => [
    ['Model area', show(m.family)],
    ...(m.depth === 'workflow' ? [
      ['Output', show(m.output)], ['Time', show(m.time)], ['Study context', show(m.scope)],
      ...(m.fit.length ? [['Training or reference data', requirements(m.fit)]] : []),
      ...(m.use.length ? [['Inputs for use', requirements(m.use)]] : []),
      ...(m.optional.length ? [['Additional inputs', words(m.optional.map(id => inputNames[id]))]] : []),
      ...(m.software ? [['Software version', show(m.software)]] : []),
    ] : []),
    ['Publication', link(m.paper_id)],
    ...(m.code ? [['Software', external(m.code, 'Visit project')]] : []),
  ];

  const evidenceFor = id => catalog.evidence.filter(row => row.subject_id === id).map(row => row.id);
  const subjectPaper = row => fields([
    ['Publication', link(row.paper_id)], ['Source location', show(row.locator)],
  ]);

  function model(m) {
    return back('models', 'All models') + recordIntro(m) + `<div class="two-col">
      ${panel('Method', fields(modelRows(m)))}
      ${m.task_ids.length ? panel('Tasks', links(m.task_ids)) : ''}
      </div>${related('Evidence', evidenceFor(m.id))}`;
  }

  function compare() {
    const ids = [...new Set((route.params.get('ids') || '').split(','))].filter(id => index.get(id)?.key === 'models' && get(id).depth === 'workflow').slice(0, 3);
    if (ids.length >= 2) {
      requested.clear();
      ids.forEach(id => requested.add(id));
    }
    return back('models', 'All models') + intro('Compare methods') +
      (ids.length < 2 ? empty('Select two or three models from the model atlas.') : `<div class="grid">${ids.map(id => {
        const m = get(id);
        return panel(m.name, fields(modelRows(m)) + `<h3 class="section">${show('Evidence')}</h3>${links(evidenceFor(m.id))}`);
      }).join('')}</div>`);
  }

  function dataset(row) {
    const evaluations = catalog.evaluations.filter(ev => ev.dataset_id === row.id).map(ev => ev.id);
    const studies = catalog.benchmarks.filter(b => b.dataset_ids.includes(row.id) &&
      !catalog.evaluations.some(ev => ev.benchmark_id === b.id && ev.dataset_id === row.id)).map(b => b.id);
    const components = catalog.datasets.filter(d => d.parent_id === row.id).map(d => d.id);
    return back('datasets', 'All data records') + recordIntro(row) + `<div class="two-col">
      ${panel('Study design', fields([
        ['Design', datasetDesign(row)], ['Species and context', datasetContext(row)], ['Measurement', measurement(row)],
        ...[['Experimental unit', row.unit], ['Control or reference', row.control], ['Sampling time', row.timing]]
          .filter(([, value]) => value).map(([label, value]) => [label, show(value)]),
        ...(row.source ? [['Cells', esc(row.source.cells)]] : []),
      ]))}
      ${panel('Data source', fields([
        ['Accession', external(row.url, row.accession)], ['Data use', show(row.license)],
        ...(row.source ? [['Collection', external('https://cellxgene.cziscience.com/collections/' + row.source.collection_id, 'CELLxGENE collection')]] : []),
        ['Publication', link(row.paper_id)], ...(row.parent_id ? [['Collection', link(row.parent_id)]] : []),
      ]))}</div>${related('Components', components)}${related('Evaluations', [...studies, ...evaluations])}
      ${related('Evidence', evidenceFor(row.id))}`;
  }

  function evaluationCoverage() {
    const rows = catalog.tasks.map(task => {
      const entries = catalog.evaluations.filter(ev => ev.task_id === task.id);
      return `<tr><th scope="row">${link(task.id)}</th><td>${entries.length ?
        links(entries.map(e => e.id)) : show('No evaluation yet')}</td></tr>`;
    });
    return back('benchmarks', 'All benchmarks') + intro('Evaluations by task') +
      `<div class="panel scroll-table" tabindex="0" role="region" aria-label="${show('Evaluations by task')}">
        <table><thead><tr><th scope="col">${show('Task')}</th><th scope="col">${show('Evaluation')}</th></tr></thead>
        <tbody>${rows.join('')}</tbody></table></div>`;
  }

  function benchmark(b) {
    const evaluations = catalog.evaluations.filter(ev => ev.benchmark_id === b.id);
    return back('benchmarks', 'All benchmarks') + recordIntro(b, b.design) + `<div class="two-col">
      ${panel('Study', fields([
        ['Origin', show(originNames[b.origin])], ['Publication', link(b.paper_id)], ['Comparator', show(b.baseline)],
        ['Finding', show(b.finding)], ['Source location', show(b.locator)],
        ...(b.code ? [['Study resources', external(b.code, 'Code and study materials')]] : []),
      ]))}
      ${panel('Linked data', links(b.dataset_ids))}</div>`
      + related('Evaluations', evaluations.map(ev => ev.id)) + related('Evidence', evidenceFor(b.id));
  }

  function donorPairedResults(run) {
    const pair = run.paired_mse_differences.find(row => row.method === 'cell_type_delta' && row.comparator === 'pooled_delta');
    const fmt = value => value.toFixed(6);
    return `<div class="section">${panel('Paired donor results',
      `<p>${show('The mean MSE difference (cell type minus pooled) is {mean}. Resampling the fixed paired differences across donors {draws} times gives 2.5th and 97.5th percentiles of {low} and {high}.', {
        mean: fmt(pair.mean_mse_difference), draws: run.bootstrap_draws.toLocaleString(AtlasLocale.language),
        low: fmt(pair.donor_resampling_percentiles[0]), high: fmt(pair.donor_resampling_percentiles[1]),
      })}</p>
      <div class="scroll-table" tabindex="0" role="region" aria-label="${show('Per-donor paired errors')}">
        <table><thead><tr><th scope="col">${show('Donor')}</th><th scope="col">${show('Scored groups')}</th>
        <th scope="col">${show('Pooled MSE')}</th><th scope="col">${show('Cell-type MSE')}</th><th scope="col">${show('Difference')}</th></tr></thead>
        <tbody>${run.folds.map((fold, i) => `<tr><th scope="row">${esc(fold.held_out_donor)}</th>
          <td>${fold.groups.filter(group => group.losses).length}</td>
          <td>${fmt(fold.losses.pooled_delta)}</td><td>${fmt(fold.losses.cell_type_delta)}</td>
          <td>${fmt(pair.by_donor[i])}</td></tr>`).join('')}</tbody></table></div>`)}</div>`;
  }

  function evaluation(ev) {
    const b = get(ev.benchmark_id);
    const s = ev.split;
    const m = ev.metric;
    const original = ev.origin === 'atlas_original';
    const kang = ev.id === 'x-atlas-kang-lodo' ? JSON.parse(EXPORTS['replay/kang-run.json']) : null;
    const groups = kang?.folds.flatMap(fold => fold.groups);
    const compoundHoldout = ev.id === 'x-perturbnet-sciplex';
    const scoreNotes = new Set(ev.scores.map(row => row.uncertainty));
    const distinctUncertainty = scoreNotes.size > 1;
    const sharedUncertainty = scoreNotes.size === 1 && !original && !compoundHoldout ? [...scoreNotes][0] : '';
    const resultNote = compoundHoldout ? 'Covariate-adjusted linear regression scored 0.964.' :
      ev.scores.length ? '' : ev.result_note;
    const result = ev.scores.length ? `<div class="scroll-table" tabindex="0" role="region" aria-label="${show('Estimates')}"><table>
        <thead><tr><th scope="col">${show('Model')}</th><th scope="col">${show('Estimate')}</th>
        ${distinctUncertainty ? `<th scope="col">${show('Uncertainty')}</th>` : ''}</tr></thead>
        <tbody>${ev.scores.map(row => `<tr><th scope="row">${row.model_id ? link(row.model_id) :
          show(row.model_label) + ' v' + esc(row.model_version)}</th><td>${esc(row.value)}</td>
          ${distinctUncertainty ? `<td>${show(row.uncertainty)}</td>` : ''}</tr>`).join('')}</tbody></table></div>` : '';
    return back('benchmarks/' + b.id, b.name) + recordIntro(ev, ev.estimand) + `<div class="two-col">
      ${panel('Dataset and holdout', fields([
        ['Dataset', link(ev.dataset_id)],
        ['Study subset', kang ? show('Original GEO batch 2. Predictions for {predicted} donor-by-cell-type groups, scores for {scored}.', {
          predicted: groups.length, scored: groups.filter(group => group.losses).length,
        }) : show(compoundHoldout ? 'GSM4150378, processed by the authors' : ev.data_slice)],
        ['Task', link(ev.task_id)],
        ['Held-out unit', kang ? show('One donor per fold, using GEO donor codes ({folds} folds).', {folds: kang.folds.length}) : show(s.unit)],
        ['Training data', show(s.train)],
        ['Test data', show(compoundHoldout ? 'Response conditions for held-out compounds' : s.test)],
        ...(s.pretraining === 'External feature coverage not specified here' ? [] : [['Pretraining', show(
          compoundHoldout ? 'Pretrained chemical representations' : s.pretraining)]]),
        ...(s.resource ? [['Source materials', external(s.resource, 'Study code or split artifact')]] : []),
      ]))}
      ${panel('Scoring', fields([
        ['Metric', show(m.name)], ['Scale and direction', words([m.scale, m.direction])],
        ['Features', show(compoundHoldout ? 'All genes retained by the authors' : m.features)],
        ...(kang ? [['Scoring eligibility', show(
          'A cell type needs at least {control} control cells from the held-out donor and paired profiles from at least {donors} training donors. Each training arm needs at least {training} cells. Scoring requires at least {treated} treated cells from the held-out donor.', {
            control: kang.coverage_rules.prediction_control_cells,
            donors: kang.minimum_training_donors_for_type,
            training: kang.coverage_rules.training_cells_per_arm,
            treated: kang.coverage_rules.scoring_treated_cells,
          })]] : []),
        ['Evaluation reference', show(m.reference)], ['Aggregation', show(m.aggregation)],
        ['Comparator', show(compoundHoldout ? 'Covariate-adjusted linear regression and other methods' : ev.comparator)],
        [original ? 'Data publication' : 'Publication', link(b.paper_id)],
        ['Source location', show(ev.locator)],
      ]))}</div>
      <div class="section">${panel(original ? 'Atlas original benchmark' : 'Published report',
        result + (sharedUncertainty ? `<p><small>${show(sharedUncertainty)}</small></p>` : '') +
        (resultNote ? `<p>${show(resultNote)}</p>` : ''))}</div>
      ${kang ? donorPairedResults(kang) : ''}
      ${ev.artifacts.length ? `<div class="section">${panel('Reproduce this result', `<ul class="links">${ev.artifacts.map(a =>
        `<li><a href="replay/${esc(a.file)}" download>${show(a.label)}</a></li>`).join('')}
        ${kang ? `<li><a href="replay/benchmark-guide.${AtlasLocale.language}.md" download>${show('Reproduction guide')}</a></li>` : ''}
        </ul>`)}</div>` : ''}`;
  }

  function evidence(e) {
    return back('evidence', 'All evidence') + recordIntro(e) + `<div class="two-col">
      ${panel('Study observation', fields([
        ['Record', link(e.subject_id)], ['Evidence type', show(kindNames[e.kind])],
        ['Study context', show(e.scope)], ['Result', show(e.observation)],
        ...(e.task_ids.length ? [['Tasks', links(e.task_ids)]] : []),
      ]))}
      ${panel('Source', subjectPaper(e))}</div>${related('Related evidence', e.related_ids)}`;
  }

  function publication(p) {
    const linked = [...index.values()].filter(({row}) => row.paper_id === p.id).map(({row}) => row.id);
    return back('papers', 'All publications') + recordIntro(p, p.citation) + panel('Publication', fields([
      ['Version', show(p.stage)], ['DOI', external(p.url, p.doi)],
      ...(p.pmid ? [['PubMed', external('https://pubmed.ncbi.nlm.nih.gov/' + p.pmid + '/', p.pmid)]] : []),
    ])) + related('Related records', linked);
  }

  function rankedCandidates(task, fit, use) {
    const missing = (groups, available) => groups.filter((group, i) => !group.some(id => available.has(id)) &&
      groups.findIndex(other => other.length === group.length && group.every(id => other.includes(id))) === i);
    const results = catalog.models.filter(m => m.task_ids.includes(task.id)).map(m => {
      const fitMissing = missing([...m.fit, ...task.fit_extras], fit);
      const useMissing = missing([...m.use, ...task.use_extras], use);
      const evidence = catalog.evidence.filter(e => e.subject_id === m.id && e.task_ids.includes(task.id));
      return {m, fitMissing, useMissing, evidence, count: fitMissing.length + useMissing.length};
    });
    return results.sort((a, b) => a.count - b.count || a.m.name.localeCompare(b.m.name, 'en'));
  }

  function finder() {
    const task = get(route.id || route.params.get('task'));
    const selected = catalog.tasks.includes(task) ? task : catalog.tasks[0];
    const fit = new Set((route.params.get('fit') || '').split(','));
    const use = new Set((route.params.get('use') || '').split(','));
    const chosen = Object.entries(inputNames);
    function options(label, key, set) {
      return `<fieldset><legend>${show(label)}</legend><div class="checks">${chosen.map(([id, value]) =>
        `<label><input type="checkbox" data-stage="${key}" value="${esc(id)}"${set.has(id) ? ' checked' : ''}> ${show(value)}</label>`).join('')}</div></fieldset>`;
    }
    return intro('Task finder') +
      `<label class="field">${show('Research task')}<select id="task">${catalog.tasks.map(t =>
        `<option value="${esc(t.id)}"${selected.id === t.id ? ' selected' : ''}>${show(t.name)}</option>`).join('')}</select></label>
      <div id="task-description" class="measurement"></div><details class="panel" id="finder-inputs"><summary>${show('Available inputs')}</summary>
      <div class="two-col section">${options('Training or reference data', 'fit', fit)}${options('Inputs for use', 'use', use)}</div></details>
      <div class="actions"><button class="button" type="button" id="download-plan">${show('Download task plan')}</button></div>
      <p id="finder-status" class="status-line section" role="status"></p><div id="finder-results" class="stack"></div>`;
  }

  function finderState() {
    const pick = stage => new Set([...main.querySelectorAll(`input[data-stage="${stage}"]:checked`)].map(node => node.value));
    const task = get(document.getElementById('task').value);
    const fit = pick('fit');
    const use = pick('use');
    return {task, fit, use, candidates: rankedCandidates(task, fit, use)};
  }

  function populateFinder(persist = false) {
    const {task, fit, use, candidates} = finderState();
    if (persist) {
      const params = new URLSearchParams();
      if (fit.size) params.set('fit', [...fit].join(','));
      if (use.size) params.set('use', [...use].join(','));
      saveParams(`finder/${task.id}`, params);
    }
    document.getElementById('task-description').innerHTML = `<p>${show(task.estimand)}</p><p>${show(task.measurement)}</p>`;
    const total = candidates.length;
    const ready = candidates.filter(row => !row.count && row.evidence.length).length;
    document.getElementById('finder-status').textContent = t(
      total === 1 ? '{total} match · {ready} with inputs and evidence' : '{total} matches · {ready} with inputs and evidence',
      {total, ready});
    const taskEvidence = catalog.evidence.filter(e => e.task_ids.includes(task.id) && index.get(e.subject_id).key !== 'models');
    const candidateCards = candidates.length ? candidates.map(c =>
      `<article class="panel"><h3>${link(c.m.id)}</h3>${c.count ? '' : tags(['Inputs available'])}
      <p>${show(c.m.scope)}</p>${fields([
        ...(c.fitMissing.length ? [['Missing training or reference data', requirements(c.fitMissing)]] : []),
        ...(c.useMissing.length ? [['Missing inputs for use', requirements(c.useMissing)]] : []),
        ...(c.evidence.length ? [['Evidence', links(c.evidence.map(e => e.id))]] : []),
      ])}</article>`).join('') : empty('No matching methods for this task.');
    document.getElementById('finder-results').innerHTML = candidateCards +
      (taskEvidence.length ? panel('Related evidence', links(taskEvidence.map(e => e.id))) : '');
  }

  function download(filename, text) {
    const types = {csv: 'text/csv', md: 'text/markdown; charset=utf-8', json: 'application/json'};
    const type = types[filename.split('.').at(-1)];
    const address = URL.createObjectURL(new Blob([text], {type}));
    const anchor = document.createElement('a');
    anchor.href = address;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(address), 1000);
  }

  const activeLab = () => Object.hasOwn(AtlasLab.labs, route.id) ? route.id : 'snapshot';
  const showLabStory = () => !route.id && !route.params.size;

  function lab() {
    if (showLabStory()) return intro('How can identical snapshots lead to opposite forecasts?') + AtlasLabStory.markup();

    const id = activeLab();
    const item = AtlasLab.labs[id];
    const values = {};
    for (const [key, control] of Object.entries(item.controls)) {
      const raw = route.params.get(key);
      if (typeof control.value === 'boolean') {
        values[key] = raw === '1' || (raw === null && control.value);
      } else {
        const number = raw === null || !raw.trim() ? NaN : Number(raw);
        const clipped = Number.isFinite(number) ? Math.min(control.max, Math.max(control.min, number)) : control.value;
        values[key] = Number((control.min + Math.round((clipped - control.min) / control.step) * control.step).toFixed(8));
      }
    }
    return back('lab', 'Back to the animation') + intro('Dynamics lab') +
      `<div class="actions lab-nav" aria-label="${show('Examples')}">${Object.entries(AtlasLab.labs).map(([key, e]) =>
        `<a class="button" href="#lab/${key}"${id === key ? ' aria-current="page"' : ''}>${show(e.name)}</a>`).join('')}</div>
      <div class="lab-layout"><section class="panel"><h2>${show(item.name)}</h2><p>${show(item.question)}</p><div id="lab-output"></div>
      <details><summary>${show('Equations and assumptions')}</summary><p class="formula">${show(item.formula)}</p></details></section>
      <section class="panel"><h2>${show('Controls')}</h2>${Object.entries(item.controls).map(([key, c]) => typeof c.value === 'boolean' ?
        `<p><label><input type="checkbox" data-knob="${key}"${values[key] ? ' checked' : ''}> ${show(c.label)}</label></p>` :
        `<div class="lab-control"><label for="knob-${key}">${show(c.label)}</label><output id="read-${key}" for="knob-${key}"></output>
        <input id="knob-${key}" type="range" data-knob="${key}" min="${c.min}" max="${c.max}" step="${c.step}" value="${values[key]}"></div>`).join('')}
      <p>${show(item.exercise)}</p><button class="button" id="reset-lab" type="button">${show('Reset controls')}</button></section></div>`;
  }

  function populateLab(persist = false) {
    const id = activeLab();
    const values = Object.fromEntries([...main.querySelectorAll('[data-knob]')].map(input =>
      [input.dataset.knob, input.type === 'checkbox' ? input.checked : input.valueAsNumber]));
    for (const [key, value] of Object.entries(values)) {
      const output = document.getElementById(`read-${key}`);
      if (output) output.value = String(value);
    }
    document.getElementById('lab-output').innerHTML = AtlasLab.labs[id].draw(values);
    if (persist) {
      saveParams(`lab/${id}`, new URLSearchParams(Object.entries(values).map(([key, value]) =>
        [key, typeof value === 'boolean' ? Number(value) : value])));
    }
  }

  function map() {
    return intro('Research map') + '<div id="knowledge-map" class="map-workspace"></div>';
  }

  function analysis() {
    const run = JSON.parse(EXPORTS['replay/kang-run.json']);
    const result = get(run.evaluation_id);
    const scores = [
      ['Matched control', run.mean_mse.observed_control],
      ['Donor-pooled response delta', run.mean_mse.pooled_delta],
      ['Cell-type response delta', run.mean_mse.cell_type_delta],
    ];
    const max = Math.max(...scores.map(([, value]) => value));
    const bars = `<p class="metric-caption">${show(result.metric.name)} · ${show(result.metric.direction)}</p>
      <ul class="analysis-bars">${scores.map(([label, value]) => `<li>
        <div><span>${show(label)}</span><strong>${value.toFixed(6)}</strong></div>
        <div class="bar-track" aria-hidden="true"><span style="width:${100 * value / max}%"></span></div>
      </li>`).join('')}</ul>
      <a href="${esc(recordHref(result.id))}">${show('View evaluation and split manifest')}</a>`;

    return intro('Analysis & evaluation') + `<div class="analysis-layout">
      <section class="panel analysis-feature"><div class="metric-source">${show('Atlas original benchmark')}</div>
        <h2>${show(get(result.benchmark_id).name)}</h2>${bars}</section>
      <div class="panel analysis-links">
        ${[
          ['benchmarks/coverage', 'Evaluations by task', 'Browse {count} evaluations by research task.', {count: catalog.evaluations.length}],
          ['models?depth=workflow', 'Compare methods', 'Select up to three methods and compare their inputs and outputs.'],
          ['finder', 'Task finder', 'Match a goal to your available inputs.'],
          ['lab', 'Dynamics lab', 'Follow one perturbation through the dynamics animation.'],
        ].map(([path, title, desc, values]) => `<a href="#${path}"><strong>${show(title)}</strong>
          <span>${show(desc, values)}</span><span aria-hidden="true">›</span></a>`).join('')}
      </div></div>
      <p class="section"><a href="#benchmarks">${show('All benchmarks')}</a></p>`;
  }

  function release() {
    const files = {
      'catalog.json': 'Complete catalog (JSON)', 'models.csv': 'Methods (CSV)', 'datasets.csv': 'Datasets (CSV)',
      'tasks.csv': 'Tasks (CSV)', 'benchmarks.csv': 'Benchmarks (CSV)', 'evaluations.csv': 'Evaluations (CSV)',
      'evidence.csv': 'Evidence (CSV)', 'papers.csv': 'Publications (CSV)', 'split-contexts.json': 'Evaluation setups (JSON)',
    };
    const artifacts = {
      'kang-donor-split.json': 'Kang donor splits',
      'kang-run.json': 'Kang benchmark results',
      'linear-source-reaggregation.json': 'Ahlmann-Eltze score re-aggregation',
      'source-x-linear-norman.json': 'Norman scored conditions',
      'source-x-linear-adamson.json': 'Adamson scored conditions',
      'source-x-linear-k562.json': 'Replogle K562 scored conditions',
      'source-x-linear-rpe.json': 'Replogle RPE1 scored conditions',
      'biolord-score-replay.json': 'biolord published-score summary',
    };
    const downloads = items => `<ul class="links">${Object.entries(items).map(([file, label]) =>
      `<li><a href="${file}" download>${show(label)}</a></li>`).join('')}</ul>`;
    const date = new Intl.DateTimeFormat(AtlasLocale.language, {dateStyle: 'long', timeZone: 'UTC'})
      .format(new Date(catalog.meta.date));
    return intro('Resources') +
      `<section class="panel release-info"><div><h2>${show('Citation and version')}</h2>
        <p>${show('Virtual Cell Atlas')} · ${show('Version')} ${esc(catalog.meta.version)} · <time datetime="${esc(catalog.meta.date)}">${esc(date)}</time></p></div>
        <div class="actions"><a class="button" href="#papers">${show('Browse publications')}</a>
          <a class="button" href="CITATION.cff" download>${show('Download citation')}</a>
          <a class="button" href="licenses.md" download>${show('Licenses and source credits')}</a>
          <a class="button" href="changelog.md" download>${show('Download version history')}</a></div></section>
      <div class="two-col section">${panel('Catalog', downloads(files))}
        ${panel('Benchmark downloads', downloads({
          'Predictive-Evidence-Assessment-Protocol.md': 'Predictive Evidence Assessment Protocol (Markdown)',
          ...Object.fromEntries(Object.entries(artifacts).map(([file, label]) => ['replay/' + file, label])),
          'split.schema.json': 'Split manifest schema (JSON)',
          [`replay/benchmark-guide.${AtlasLocale.language}.md`]: 'Reproduction guide',
        }))}</div>`;
  }

  const detailViews = {models: model, datasets: dataset, benchmarks: benchmark, evidence, papers: publication, evaluations: evaluation};
  const views = {home, compare, finder, lab, map, analysis, release};
  function render(moveFocus = false) {
    route = readRoute();
    if (route.key === 'app') {
      main.focus();
      return;
    }
    const playback = moveFocus ? null : labPlayback?.state();
    labPlayback?.stop();
    labPlayback = null;
    unmountMap?.();
    unmountMap = null;
    const {key, id} = route;
    document.documentElement.lang = AtlasLocale.language;
    document.querySelector('.skip').textContent = t('Skip to content');
    document.getElementById('brand-name').textContent = t('Virtual Cell Atlas');
    document.getElementById('language-label').textContent = t('Language');
    document.getElementById('language').value = AtlasLocale.language;
    document.querySelector('meta[name="description"]').content = t('Find models, data and the experiments behind their results.');
    const menu = document.getElementById('nav');
    menu.setAttribute('aria-label', t('Main navigation'));
    menu.innerHTML = nav.map(([path, label, children]) =>
      `<a href="#${path}"${path === key || children.includes(key) ? ' aria-current="page"' : ''}>${show(label)}</a>`).join('');
    const entry = index.get(id);
    if (key === 'benchmarks' && id === 'coverage') {
      main.innerHTML = evaluationCoverage();
    } else if (id && entry?.key === key && Object.hasOwn(detailViews, key)) {
      main.innerHTML = detailViews[key](entry.row);
    } else if (!id && (key === 'database' || Object.hasOwn(sections, key))) {
      main.innerHTML = directory(key);
      populateDirectory();
    } else if (Object.hasOwn(views, key)) {
      main.innerHTML = views[key]();
      if (key === 'finder') populateFinder();
      if (key === 'map') {
        unmountMap = AtlasKnowledgeMap.mount(document.getElementById('knowledge-map'), {
          index, route, name, esc, recordHref, saveParams,
        });
      }
      if (key === 'lab') {
        if (showLabStory()) labPlayback = AtlasLabStory.mount(main.querySelector('#lab-story'), playback);
        else populateLab();
      }
    } else {
      main.innerHTML = intro('Record unavailable') + `<a href="#home">${show('Atlas home')}</a>`;
    }
    const heading = document.getElementById('title').textContent;
    document.title = key === 'home' ? t('Virtual Cell Atlas') : `${heading} | ${t('Virtual Cell Atlas')}`;
    if (moveFocus) {
      window.scrollTo(0, 0);
      main.focus({preventScroll: true});
    }
  }

  main.addEventListener('input', event => {
    const node = event.target;
    if (node.id === 'home-query') {
      saveParams('home', node.value.trim() ? new URLSearchParams({q: node.value}) : new URLSearchParams());
    }
    if (node.id === 'query' || node.id === 'filter' || node.id === 'depth') {
      const params = new URLSearchParams();
      const query = document.getElementById('query').value.trim();
      const filter = document.getElementById('filter')?.value;
      if (query) params.set('q', query);
      if (filter) params.set('f', filter);
      if (document.getElementById('depth')?.checked) params.set('depth', 'workflow');
      else if (node.id !== 'depth' && readRoute().params.get('depth') === 'source_index') params.set('depth', 'source_index');
      saveParams(route.key, params);
      for (const tab of document.querySelectorAll('[data-catalog-key]')) tab.href = catalogHref(tab.dataset.catalogKey, query);
      populateDirectory();
    }
    if (node.dataset.compare) {
      if (node.checked) requested.add(node.dataset.compare);
      else requested.delete(node.dataset.compare);
      updateDirectoryStatus(Number(document.getElementById('match-count').dataset.count));
    }
    if (node.id === 'task' || node.dataset.stage) populateFinder(true);
    if (node.dataset.knob) populateLab(true);
  });

  main.addEventListener('submit', event => {
    if (event.target.id !== 'home-search') return;
    event.preventDefault();
    location.hash = catalogHref('database', new FormData(event.target).get('q').trim());
  });

  main.addEventListener('click', event => {
    const file = event.target.closest('a[download]')?.getAttribute('href');
    if (file && Object.hasOwn(EXPORTS, file)) {
      event.preventDefault();
      download(file.split('/').at(-1), EXPORTS[file]);
    }
    const id = event.target.id;
    if (event.target.dataset.catalogPage) {
      const params = readRoute().params;
      const page = event.target.dataset.catalogPage;
      if (page === '1') params.delete('page');
      else params.set('page', page);
      saveParams(route.key, params);
      populateDirectory();
      document.getElementById('query').focus();
    }
    if (id === 'clear-compare') {
      requested.clear();
      populateDirectory();
      document.getElementById('query').focus();
    }
    if (id === 'reset-lab') {
      saveParams(`lab/${activeLab()}`, new URLSearchParams());
      render();
      document.getElementById('reset-lab').focus();
    }
    if (id === 'download-plan') {
      const {task, fit, use, candidates} = finderState();
      download(`atlas-${task.id}.json`, JSON.stringify({
        catalog_version: catalog.meta.version, rules_version: catalog.meta.rules_version, task,
        available_fit: [...fit], available_use: [...use],
        candidates: candidates.map(c => ({id: c.m.id, missing_fit: c.fitMissing, missing_use: c.useMissing,
          evidence_ids: c.evidence.map(e => e.id)})),
      }, null, 2) + '\n');
    }
  });

  document.querySelector('.skip').addEventListener('click', event => {
    event.preventDefault();
    main.focus();
  });
  document.getElementById('language').addEventListener('change', event => {
    const detailsOpen = main.querySelector('details')?.open;
    AtlasLocale.set(event.target.value);
    render();
    if (detailsOpen) main.querySelector('details').open = true;
  });
  window.addEventListener('hashchange', () => {
    const refocusingMap = route?.key === 'map' && readRoute().key === 'map';
    render(!refocusingMap);
    if (refocusingMap) document.getElementById('map-center')?.focus();
  });
  render();
})();

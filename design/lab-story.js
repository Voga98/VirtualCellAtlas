(function () {
  'use strict';

  const {stepResponse, lag, dimension, normalCdf} = AtlasLab;
  const width = 520;
  const height = 260;
  const seconds = 6;
  const reference = '#076957';
  const forecast = '#a44c2b';
  const ink = '#203d40';
  const muted = '#52706f';
  const grid = '#d5e3df';
  const dash = [7, 5];
  const parameter = {a: 1, h: 1};
  const outcome = [stepResponse({...parameter, w: -1}, seconds).m2, stepResponse({...parameter, w: 1}, seconds).m2];
  const halfWidth = 1.96;
  const coveredCells = outcome.map(mean =>
    Math.round(100 * (normalCdf(mean + halfWidth - outcome[0]) - normalCdf(mean - halfWidth - outcome[0]))));
  const cloud = Array.from({length: 64}, (_, index) => {
    const radius = 23 * Math.sqrt(-2 * Math.log(1 - (index + .5) / 64));
    const angle = index * Math.PI * (3 - Math.sqrt(5));
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
  const interpolate = (from, to, fraction) => from + (to - from) * fraction;
  const signed = number => (number < -.005 ? '−' : number >= .005 ? '+' : '') + Math.abs(number).toFixed(2);
  const label = (key, values) => AtlasLocale.text(key, values);
  const display = (key, values) => label(key, values).replace(/[&<>"]/g, char =>
    ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[char]);
  const referenceName = 'Mechanism A';
  const forecastName = 'Mechanism B';

  function text(ctx, value, x, y, {align = 'left', color = ink, size = 16, weight = 550} = {}) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(label(value), x, y);
  }

  function trace(ctx, points, color, options = {}) {
    const {weight = 2, dashes = [], fill} = options;
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    if (fill) {
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.setLineDash(dashes);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function circle(ctx, x, y, radius, color, fill = color) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  function arrow(ctx, start, end, color) {
    const angle = Math.atan2(end[1] - start[1], end[0] - start[0]);
    trace(ctx, [start, end], color);
    const tip = offset => [end[0] - 7 * Math.cos(angle + offset), end[1] - 7 * Math.sin(angle + offset)];
    trace(ctx, [tip(.55), end, tip(-.55)], color);
  }

  function legend(ctx, x, y, options = {}) {
    const {alternate = forecastName, first = referenceName} = options;
    trace(ctx, [[x, y], [x + 23, y]], reference, {weight: 3});
    text(ctx, first, x + 30, y, {size: 17});
    trace(ctx, [[x + 205, y], [x + 228, y]], forecast, {weight: 3, dashes: dash});
    text(ctx, alternate, x + 235, y, {size: 17});
  }

  function axes(ctx, xRange, yRange, {xTicks, yTicks, xLabel, yLabel}) {
    const x = value => interpolate(60, 488, (value - xRange[0]) / (xRange[1] - xRange[0]));
    const y = value => interpolate(192, 48, (value - yRange[0]) / (yRange[1] - yRange[0]));
    yTicks.forEach(tick => {
      trace(ctx, [[60, y(tick)], [488, y(tick)]], tick === 0 ? muted : grid, {weight: 1});
      text(ctx, tick, 49, y(tick), {align: 'right', color: muted, size: 14});
    });
    xTicks.forEach(tick => {
      trace(ctx, [[x(tick), 48], [x(tick), 192]], grid, {weight: 1});
      text(ctx, tick, x(tick), 205, {align: 'center', color: muted, size: 14});
    });
    text(ctx, yLabel, 60, 24, {size: 17});
    text(ctx, xLabel, 488, 228, {align: 'right', size: 16});
    return {x, y};
  }

  function samples(max, makePoint) {
    return Array.from({length: 61}, (_, index) => makePoint(max * index / 60));
  }

  function snapshots(ctx, progress) {
    for (const [center, omega, name, color] of [[137, -1, referenceName, reference], [383, 1, forecastName, forecast]]) {
      text(ctx, name, center, 34, {align: 'center', size: 20, color});
      text(ctx, omega < 0 ? 'Clockwise flow' : 'Counterclockwise flow', center, 58, {align: 'center', color});
      trace(ctx, [[center - 77, 142], [center + 77, 142]], grid, {weight: 1});
      trace(ctx, [[center, 68], [center, 214]], grid, {weight: 1});
      circle(ctx, center, 142, 56, '#b1c7c1', null);
      for (const [x, y] of cloud) {
        circle(ctx, center + x, 142 - y, 2.2, '#547875');
      }
      const angle = omega * progress * 2 * Math.PI;
      for (const offset of [0, Math.PI]) {
        const theta = angle + offset;
        const start = [center + 66 * Math.cos(theta), 142 - 66 * Math.sin(theta)];
        const end = [start[0] - 21 * omega * Math.sin(theta), start[1] - 21 * omega * Math.cos(theta)];
        arrow(ctx, start, end, color);
      }
    }
    trace(ctx, [[260, 25], [260, 217]], grid);
    text(ctx, 'The same cell-state snapshot', 260, 237, {align: 'center', size: 17, color: muted});
    const n = progress < .5 ? 2 : 4;
    return [['Variables tracked', n], ['Rotation parameters still unknown', dimension({n, w: -1, s1: 1, s2: 1}).degrees]];
  }

  function response(ctx, fraction) {
    const time = seconds * fraction;
    const {x, y} = axes(ctx, [0, seconds], [-.65, .65], {
      xTicks: [0, 2, 4, 6], yTicks: [-.5, 0, .5], xLabel: 'Time after input', yLabel: 'Change in x₂',
    });
    const responses = [-1, 1].map(w => {
      const model = {...parameter, w};
      const color = w < 0 ? reference : forecast;
      trace(ctx, samples(time, t => [x(t), y(stepResponse(model, t).m2)]), color, {weight: 3.4, dashes: w > 0 ? dash : []});
      const value = stepResponse(model, time).m2;
      circle(ctx, x(time), y(value), 4.6, color);
      if (time >= 2) text(ctx, signed(value), x(time) - 7, y(value) + (w < 0 ? 18 : -18), {align: 'right', size: 19, color});
      return value;
    });
    legend(ctx, 62, 247, {first: 'Reference A', alternate: 'Forecast B'});
    return [
      ['Reference response A', signed(responses[0])],
      ['Forecast from B', signed(responses[1])],
      ['Forecast minus reference', signed(responses[1] - responses[0])],
    ];
  }

  function mixture(ctx, fraction) {
    const share = interpolate(.5, .85, fraction);
    const withinChange = outcome[0];
    const compositionChange = 2 * (share - .5);
    const pooledChange = withinChange + compositionChange;
    const x = value => interpolate(151, 489, (value + 1.7) / 3.4);
    text(ctx, 'Share of cells', 15, 23, {size: 17});
    text(ctx, 'Group 1', 151, 23, {size: 17});
    text(ctx, 'Group 2', 489, 23, {align: 'right', size: 17});
    for (const [name, y, group2] of [['Before', 47, .5], ['After', 73, share]]) {
      const group1 = 1 - group2;
      const group2Percent = Math.round(group2 * 100);
      const firstWidth = 338 * group1;
      text(ctx, name, 15, y, {size: 17});
      ctx.fillStyle = '#c5d8d5';
      ctx.fillRect(151, y - 9, firstWidth, 18);
      ctx.fillStyle = '#327d71';
      ctx.fillRect(151 + firstWidth, y - 9, 338 - firstWidth, 18);
      text(ctx, `${100 - group2Percent}%`, 151 + firstWidth / 2, y, {align: 'center', size: 14});
      text(ctx, `${group2Percent}%`, (151 + firstWidth + 489) / 2, y, {align: 'center', size: 14, color: '#fff'});
    }
    text(ctx, 'Mean x₂', 15, 103, {size: 16});
    circle(ctx, 285, 102, 3.3, muted, '#f4f8f6');
    text(ctx, 'Before', 296, 102, {size: 14, color: muted});
    circle(ctx, 390, 102, 3.3, reference);
    text(ctx, 'After', 401, 102, {size: 14, color: muted});
    for (const tick of [-1, 0, 1]) {
      trace(ctx, [[x(tick), 115], [x(tick), 223]], tick === 0 ? muted : grid, {weight: 1});
      text(ctx, tick, x(tick), 241, {align: 'center', color: muted});
    }
    const rows = [
      ['Group 1', 125, -1, -1 + withinChange],
      ['Group 2', 168, 1, 1 + withinChange],
      ['Pooled mean', 211, 0, pooledChange],
    ];
    for (const [name, y, before, after] of rows) {
      text(ctx, name, 15, y, {size: 17});
      trace(ctx, [[151, y], [489, y]], grid, {weight: 1});
      arrow(ctx, [x(before), y], [x(after), y], reference);
      circle(ctx, x(before), y, 4, muted, '#f4f8f6');
      circle(ctx, x(after), y, 4, reference);
    }
    return [
      ['Change within both groups', signed(withinChange)],
      ['Added by the shift in cell shares', signed(compositionChange)],
      ['Overall change', signed(pooledChange)],
    ];
  }

  function measurement(ctx, fraction) {
    const tau = interpolate(Math.PI, .8, fraction);
    const observations = [-1, 1].map(w => lag(1, w, tau));
    const {x, y} = axes(ctx, [0, 3.5], [-.4, .4], {
      xTicks: [0, .8, 2, 3.14], yTicks: [-.3, 0, .3], xLabel: 'Time between readings', yLabel: 'Relationship between x₁ and later x₂',
    });
    trace(ctx, samples(3.5, t => [x(t), y(lag(1, -1, t))]), reference, {weight: 3.4});
    trace(ctx, samples(3.5, t => [x(t), y(lag(1, 1, t))]), forecast, {weight: 3.4, dashes: dash});
    for (const marker of [.8, Math.PI]) {
      trace(ctx, [[x(marker), 48], [x(marker), 192]], '#9ab3ae', {weight: 1, dashes: [3, 4]});
    }
    trace(ctx, [[x(tau), 48], [x(tau), 192]], muted, {weight: 1.5, dashes: [3, 4]});
    circle(ctx, x(tau), y(observations[1]), 5.6, forecast, '#f4f8f6');
    circle(ctx, x(tau), y(observations[0]), 4, reference);
    legend(ctx, 62, 247);
    return [
      ['Time between readings', tau.toFixed(2)],
      ['Reference A / forecast B', `${signed(observations[0])} / ${signed(observations[1])}`],
      ['Models that fit the reading', Math.abs(observations[1] - observations[0]) <= .05 ? 'A and B' : 'A'],
    ];
  }

  function calibration(ctx, fraction) {
    const [after, before] = coveredCells;
    for (const [left, name, mean, cells, color, fill] of [
      [12, 'Before checking (B)', outcome[1], before, forecast, '#f8eee8'],
      [270, 'After checking (A)', outcome[0], after, reference, '#e8f4ef'],
    ]) {
      ctx.fillStyle = fill;
      ctx.fillRect(left, 12, 238, 220);
      text(ctx, name, left + 15, 33, {size: 19});
      text(ctx, `${mean > 0 ? '↑' : '↓'} ${signed(mean)}`, left + 15, 68, {size: 30, color, weight: 700});
      const x = value => left + 17 + 204 * (value + 3) / 6;
      trace(ctx, [[x(-3), 108], [x(3), 108]], '#9eb4ae', {weight: 1});
      trace(ctx, [[x(mean - halfWidth), 108], [x(mean + halfWidth), 108]], color, {weight: 5});
      trace(ctx, [[x(outcome[0]), 92], [x(outcome[0]), 121]], ink, {dashes: [3, 3]});
      circle(ctx, x(mean), 108, 4, color, '#fff');
      for (const tick of [-3, 0, 3]) text(ctx, tick, x(tick), 124, {align: 'center', size: 12, color: muted});
      for (let index = 0; index < 100; index++) {
        const dotX = left + 18 + (index % 10) * 8;
        const dotY = 143 + Math.floor(index / 10) * 8;
        ctx.globalAlpha = index >= before && index < cells ? .35 + .65 * fraction : 1;
        circle(ctx, dotX, dotY, 2.3, index < cells ? color : '#bdc9c5');
      }
      ctx.globalAlpha = 1;
      text(ctx, `≈${cells}`, left + 114, 166, {size: 30, color, weight: 700});
      text(ctx, '/ 100', left + 181, 168, {size: 16, color: muted});
      text(ctx, 'In the interval', left + 116, 192, {size: 16, color: muted});
    }
    text(ctx, 'Dashed marker = reference mean', 260, 247, {align: 'center', size: 16, color: muted});
    return [
      ['Reference mean change', signed(outcome[0])],
      ['Interval width in both forecasts', (halfWidth * 2).toFixed(2)],
      ['Extra cells covered per 100', `+${after - before}`],
    ];
  }

  const chapters = [
    {
      name: 'Snapshot',
      title: 'Same snapshot, opposite flows',
      note: 'Both panels show the same pattern of cell states. The arrows show opposite flows. Adding state variables leaves more possible flows that fit the snapshot.',
      draw: snapshots,
    },
    {
      name: 'Perturbation',
      title: 'The reference goes down. The forecast goes up.',
      note: 'Give both models the same input in x₁. Track x₂ to see what happens next. The dashed line shows the forecast from mechanism B.',
      draw: response,
    },
    {
      name: 'Population mix',
      title: 'Both groups go down. The overall mean goes up.',
      note: 'Group 2 starts higher. It grows from half the cells to 85%, which pulls the overall mean upward even as each group falls.',
      draw: mixture,
    },
    {
      name: 'Distinguishing measurement',
      title: 'At 0.80, the extra reading tells A and B apart',
      note: 'Wait 3.14 time units and both curves are near zero. With a gap of 0.80, one is negative and the other positive. The reading supports A.',
      draw: measurement,
    },
    {
      name: 'Forecast interval',
      title: 'The forecast changes from an increase to a decrease',
      note: 'The extra reading supports A. The two intervals have the same width. The dots show how many of 100 cells would be expected to fall inside each interval.',
      description: 'The forecast changes from {start} to {end}. Expected cells in range go from {before} to {after} per 100.',
      descriptionValues: {start: signed(outcome[1]), end: signed(outcome[0]), before: coveredCells[1], after: coveredCells[0]},
      draw: calibration,
    },
  ];
  const chapterMs = 6000;
  const duration = chapters.length * chapterMs;

  function markup() {
    return `<section class="panel lab-story" id="lab-story" aria-labelledby="story-title">
      <div class="story-stage">
        <div class="story-canvas"><canvas width="${width * 2}" height="${height * 2}" role="img"></canvas></div>
        <div class="story-copy" aria-live="polite">
          <h2 id="story-title"></h2><p id="story-note"></p>
        </div>
      </div>
      <div id="story-values" class="lab-results story-values"></div>
      <div class="story-player">
        <button class="button primary" id="story-play" type="button">${display('Play')}</button>
        <input id="story-progress" type="range" min="0" max="${duration}" value="0" step="any" aria-label="${display('Animation progress')}">
      </div>
      <div class="story-chapters" role="group" aria-label="${display('Animation chapters')}">${chapters.map((chapter, index) =>
        `<button type="button" class="button" data-chapter="${index}">${display(chapter.name)}</button>`).join('')}</div>
    </section>
    <details class="panel story-method">
      <summary>${display('Model and parameters')}</summary>
      <p>${display('The example uses a linear stochastic model. In each group, the centered state Z has drift −I + ωJ and diffusion 2I. J₁₂ = −1 and J₂₁ = 1. The two mechanisms use ω = −1 and +1.')}</p>
      <p>${display('A sustained unit input along x₁ starts at t = 0. Group baselines in x₂ are −1 and +1. The forecast interval is for x₂ at t = 6 after subtracting its group baseline. Its half-width is 1.96 for a within-group variance of 1.')}</p>
      <p>${display('The extra reading uses the lagged cross-covariance between x₁ now and x₂ later. A unit pulse in x₁ gives the same x₂ curve. A model fits the reading within a tolerance of 0.05.')}</p>
      <a href="#lab/snapshot">${display('Explore formulas and adjust parameters')}</a>
    </details>`;
  }

  function mount(root, previous) {
    const canvas = root.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    const title = root.querySelector('#story-title');
    const note = root.querySelector('#story-note');
    const values = root.querySelector('#story-values');
    const play = root.querySelector('#story-play');
    const slider = root.querySelector('#story-progress');
    const buttons = [...root.querySelectorAll('[data-chapter]')];
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let position = previous?.position ?? 0;
    let playing = previous?.playing ?? !motion.matches;
    let animationFrame = 0;
    let lastTime = null;
    let lastPaint = -Infinity;
    let active = -1;

    function paint() {
      const index = Math.min(chapters.length - 1, Math.floor(position / chapterMs));
      const chapter = chapters[index];
      if (index !== active) {
        active = index;
        title.textContent = label(chapter.title);
        note.textContent = label(chapter.note);
        canvas.setAttribute('aria-label', label(chapter.description ?? chapter.title, chapter.descriptionValues));
        slider.setAttribute('aria-valuetext', label(chapter.name));
        buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === active)));
      }
      const fraction = Math.min(1, Math.max(0, (position / chapterMs - index - .09) / .72));
      ctx.clearRect(0, 0, width, height);
      const data = chapter.draw(ctx, fraction);
      values.innerHTML = data.map(([name, value]) =>
        `<div><small>${display(name)}</small><strong>${display(value)}</strong></div>`).join('');
      slider.value = position;
      play.textContent = label(playing ? 'Pause' : position === duration ? 'Replay' : 'Play');
    }

    function tick(now) {
      position = Math.min(duration, position + (lastTime === null ? 0 : Math.min(now - lastTime, 100)));
      lastTime = now;
      playing = position < duration;
      if (now - lastPaint >= 36 || !playing) {
        paint();
        lastPaint = now;
      }
      animationFrame = playing ? requestAnimationFrame(tick) : 0;
    }

    function set(nextPosition, resume) {
      cancelAnimationFrame(animationFrame);
      position = nextPosition;
      playing = resume && position < duration;
      lastTime = null;
      lastPaint = -Infinity;
      paint();
      animationFrame = playing ? requestAnimationFrame(tick) : 0;
    }

    play.addEventListener('click', () => set(position === duration ? 0 : position, !playing));
    slider.addEventListener('input', () => set(slider.valueAsNumber, false));
    buttons.forEach((button, index) => button.addEventListener('click', () => {
      set((index + (motion.matches ? .86 : 0)) * chapterMs, !motion.matches);
    }));
    set(position, playing);
    return {
      state: () => ({position, playing}),
      stop: () => cancelAnimationFrame(animationFrame),
    };
  }

  globalThis.AtlasLabStory = {markup, mount};
})();

(function () {
  'use strict';

  const fixed = value => value.toFixed(3);
  const lag = (a, w, t) => Math.exp(-a * t) * Math.sin(w * t);

  function snapshot({a, w, h}) {
    const scale = h / (a * a + w * w);
    return {m1: a * scale, m2: w * scale};
  }

  function stepResponse(parameters, time) {
    const {a, w} = parameters;
    const {m1, m2} = snapshot(parameters);
    const decay = Math.exp(-a * time);
    const cosine = Math.cos(w * time);
    const sine = Math.sin(w * time);
    return {
      m1: m1 - decay * (m1 * cosine - m2 * sine),
      m2: m2 - decay * (m1 * sine + m2 * cosine),
    };
  }

  function selective({a, w, t, eps, useLag}) {
    const observed = lag(a, w, t);
    const retained = [-1, 0, 1].filter(candidate =>
      !useLag || Math.abs(lag(a, candidate, t) - observed) <= eps);
    const signs = new Set(retained.map(Math.sign));
    const result = !retained.length ? 'Empty candidate set' : signs.size > 1 ? 'Direction unresolved' :
      { '-1': 'Decrease', 0: 'Zero', 1: 'Increase' }[Math.sign(retained[0])];
    return {observed, retained, result};
  }

  function composition({p}) {
    const covariance = 4 * p * (1 - p);
    return {covariance, correlation: covariance / (1 + covariance)};
  }

  function dimension({n, w, s1, s2}) {
    const variance = [s1, s2, ...Array(n - 2).fill(1)];
    const drift = variance.map((_, i) => variance.map((v, j) => {
      const omega = i === 1 && j === 0 ? w : i === 0 && j === 1 ? -w : 0;
      return (omega - Number(i === j)) / v;
    }));
    const residual = drift.flatMap((row, i) => row.map((b, j) =>
      Math.abs(b * variance[j] + variance[i] * drift[j][i] + 2 * Number(i === j))));
    return {drift, residual: Math.max(...residual), degrees: n * (n - 1) / 2};
  }

  function normalCdf(x) {
    const z = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * z);
    const tail = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t
      + 0.254829592) * t * Math.exp(-z * z);
    return x < 0 ? tail / 2 : 1 - tail / 2;
  }

  function calibration({sd, half, bias}) {
    function forecast(mean, halfWidth) {
      return {
        rmse: Math.hypot(sd, mean),
        coverage: normalCdf((mean + halfWidth) / sd) - normalCdf((mean - halfWidth) / sd),
        width: 2 * halfWidth,
      };
    }
    return {a: forecast(0, half), b: forecast(bias, 1.96 * sd)};
  }

  function feedback({k, pulse, challenge}) {
    const ySteady = 1 / (1 + k);
    const step = .02;
    function simulate(loop) {
      const initial = challenge ? [ySteady + pulse, loop ? ySteady : 1] : [0, 0];
      const derivative = ([y, z]) => loop ? [1 - y - k * z, y - z] : [1 - y - k * ySteady * z, 1 - z];
      const add = (left, right, scale) => left.map((v, i) => v + scale * right[i]);
      const series = [initial];
      for (let i = 0; i < 300; i++) {
        const state = series[i];
        const a = derivative(state);
        const b = derivative(add(state, a, step / 2));
        const c = derivative(add(state, b, step / 2));
        const d = derivative(add(state, c, step));
        series.push(state.map((v, j) => v + step * (a[j] + 2 * b[j] + 2 * c[j] + d[j]) / 6));
      }
      return series;
    }
    return {loop: simulate(true), feed: simulate(false), endpoint: ySteady};
  }

  const caption = label => {
    const localized = typeof AtlasLocale === 'undefined' ? String(label) : AtlasLocale.text(label);
    return localized.replace(/[&<>"]/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[char]));
  };
  const knob = (label, value, min, max, step) => ({label, value, min, max, step});
  const stat = (label, value) => `<div><small>${caption(label)}</small><strong>${caption(value)}</strong></div>`;
  const stats = (...pairs) => `<div class="lab-results">${pairs.map(([label, value]) => stat(label, value)).join('')}</div>`;
  const plot = (alt, content) => `<svg class="plot" viewBox="0 0 440 210" role="img" aria-label="${caption(alt)}">
    <defs><marker id="vector-tip" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto">
    <path d="M0 0L5 2.5L0 5Z" fill="#075650"/></marker></defs>${content}</svg>`;
  const axis = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#9ab1ac"/>`;
  const axisText = (x, y, label) => `<text x="${x}" y="${y}" text-anchor="middle" fill="#344f54" font-size="13">${caption(label)}</text>`;
  const percent = value => `${(100 * value).toFixed(1)}%`;

  const labs = {
    snapshot: {
      name: 'Identical snapshots',
      type: 'Analytical example',
      question: 'How can two systems share the same stationary snapshots and respond differently to a sustained input?',
      controls: {
        w: knob('Rotational drift ω', 1, -3, 3, .1),
        a: knob('Relaxation a', 1, .2, 2, .1),
        h: knob('Input along x₁', 1, .1, 2, .1),
      },
      formula: 'dX = (BX + h e₁) dt + √(2a) dW. B = −aI + ωJ with J₁₂ = −1 and J₂₁ = 1. Before the input, Σ = I. Under sustained input, m∞ = h(a, ω)/(a² + ω²).',
      exercise: 'Compare ω = −1, 0 and +1. The contours stay fixed while the direction of m₂ changes.',
      draw(p) {
        const {m1, m2} = snapshot(p);
        const contour = [18, 34, 49, 64].map(r => `<circle cx="104" cy="96" r="${r}" fill="#9acbbe" fill-opacity=".18" stroke="#82aca4"/>`).join('');
        const arrows = p.w === 0 ? '' : Array.from({length: 10}, (_, i) => {
          const t = i * 2 * Math.PI / 10;
          const x = 104 + 51 * Math.cos(t);
          const y = 96 - 51 * Math.sin(t);
          return `<line x1="${x}" y1="${y}" x2="${x - 8 * p.w * Math.sin(t)}" y2="${y - 8 * p.w * Math.cos(t)}"
            stroke="#075650" stroke-width="2" marker-end="url(#vector-tip)"/>`;
        }).join('');
        const scale = 64 / Math.max(1, p.h / p.a);
        return plot('Stationary contours, probability current and forced mean vector', contour + arrows +
          axis(224, 96, 404, 96) + axis(307, 20, 307, 169) +
          `<line x1="307" y1="96" x2="${307 + scale * m1}" y2="${96 - scale * m2}" stroke="#075650" stroke-width="3" marker-end="url(#vector-tip)"/>` +
          axisText(104, 193, 'Probability current') + axisText(310, 193, 'Forced mean')) +
          stats(['Stationary covariance', 'I₂'], ['Mean m₁', fixed(m1)], ['Mean m₂', fixed(m2)]);
      },
    },
    selective: {
      name: 'Lag and ambiguity',
      type: 'Analytical example',
      question: 'When can lagged cross-covariance determine the sign of the steady transverse response?',
      controls: {
        w: knob('True drift ω', 1, -3, 3, .1),
        a: knob('Relaxation a', 1, .2, 2, .1),
        t: knob('Observation lag τ', .8, .1, 6.4, .01),
        eps: knob('Matching tolerance ε', .05, .01, .3, .01),
        useLag: {label: 'Use lagged cross-covariance', value: false},
      },
      formula: 'With Σ = I, [Cov(X(t+τ), X(t))]₂₁ = e^(−aτ) sin(ωτ). Retain ω′ ∈ {−1, 0, 1} when |lag(ω′) − lag(ω)| ≤ ε. For a positive input, the retained signs of ω′ give the possible signs of m₂.',
      exercise: 'Enable lagged cross-covariance at the default settings. Try ω = 2 and τ = 0.5 for an empty set, then ω = 1 and τ = 3.14 for aliasing.',
      draw(p) {
        const s = selective(p);
        return stats(['Model lagged cross-covariance', p.useLag ? fixed(s.observed) : 'Off'],
          ['Retained drift values', s.retained.join(', ') || 'Empty']) + `<p><strong>${caption(s.result)}</strong></p>`;
      },
    },
    composition: {
      name: 'Population mixtures',
      type: 'Analytical example',
      question: 'How does changing the mixture of two populations affect pooled correlation?',
      controls: {p: knob('Fraction in group B', .5, 0, 1, .01)},
      formula: 'Groups A and B have means (−1, −1) and (+1, +1), with covariance I inside each group. Total covariance is 4p(1−p). Pooled correlation is 4p(1−p)/(1 + 4p(1−p)).',
      exercise: 'Move the fraction from 0 to 0.5 to 1. Compare the pooled correlation with both within-group correlations.',
      draw(p) {
        const {covariance, correlation} = composition(p);
        const groups = [[112, 134, 1 - p.p], [323, 66, p.p]];
        return plot('Component distributions with opacity proportional to mixture fraction',
          axis(39, 172, 409, 172) + axis(39, 172, 39, 19) +
          groups.map(([x, y, weight]) => `<circle cx="${x}" cy="${y}" r="31" fill="#2f8378" opacity="${.1 + .6 * weight}"/>
            ${axisText(x, y + 5, percent(weight))}`).join('') +
          axisText(222, 194, 'Group A and B schematic')) +
          stats(['Within-group correlation', '0'], ['Pooled covariance', fixed(covariance)], ['Pooled correlation', fixed(correlation)]);
      },
    },
    dimension: {
      name: 'Higher-dimensional OU',
      type: 'Analytical example',
      question: 'How many antisymmetric directions can compatible linear drift matrices have when covariance and diffusion are fixed?',
      controls: {
        n: knob('Dimension', 4, 2, 12, 1),
        w: knob('Antisymmetric entry Ω₂₁', 1, -3, 3, .1),
        s1: knob('Variance in coordinate 1', 1, .3, 3, .1),
        s2: knob('Variance in coordinate 2', 2, .3, 3, .1),
      },
      formula: 'Σ is positive diagonal and Q = 2I. Choose Ω = −Ωᵀ and B = (−Q/2 + Ω)Σ⁻¹. Then BΣ + ΣBᵀ + Q = 0. The controls vary one pair in Ω out of n(n−1)/2 free parameters.',
      exercise: 'Increase dimension and change one variance. Inspect B₁₂ and B₂₁ while checking the Lyapunov residual.',
      draw(p) {
        const r = dimension(p);
        return stats(['Antisymmetric degrees of freedom', r.degrees], ['Max absolute residual', r.residual.toExponential(1)],
          ['Drift B₁₂', fixed(r.drift[0][1])], ['Drift B₂₁', fixed(r.drift[1][0])]);
      },
    },
    calibration: {
      name: 'Interval calibration',
      type: 'Gaussian reference example',
      question: 'Can a better point forecast give worse predictive interval coverage?',
      controls: {
        sd: knob('True outcome standard deviation', 1, .4, 2, .1),
        half: knob('Forecast A interval half-width', .7, .1, 4, .1),
        bias: knob('Forecast B mean offset', .25, 0, 1.5, .05),
      },
      formula: 'Y ∼ N(0, σ²). Forecast A is centred at zero. Forecast B is centred at b and has half-width 1.96σ. Analytic coverage is Φ((μ + width/2)/σ) − Φ((μ − width/2)/σ). RMSE is √(σ² + μ²).',
      exercise: 'Compare RMSE, width and coverage at the starting values. Widen interval A to about 1.96σ and observe what changes.',
      draw(p) {
        const {a, b} = calibration(p);
        return `<div class="scroll-table" role="region" aria-label="${caption('Forecast comparison')}" tabindex="0"><table>
          <thead><tr><th scope="col">${caption('Forecast')}</th><th scope="col">${caption('RMSE')}</th><th scope="col">${caption('Interval width')}</th><th scope="col">${caption('Coverage')}</th></tr></thead>
          <tbody>${[['A', a], ['B', b]].map(([name, s]) =>
            `<tr><th scope="row">${name}</th><td>${fixed(s.rmse)}</td><td>${fixed(s.width)}</td><td>${percent(s.coverage)}</td></tr>`).join('')}</tbody></table></div>`;
      },
    },
    feedback: {
      name: 'Feedback and feedforward',
      type: 'Deterministic simulation',
      question: 'Which measurement distinguishes two models with the same output endpoint?',
      controls: {
        k: knob('Feedback gain k', 1, .1, 2, .1),
        pulse: knob('Output pulse size', .8, .1, 1, .1),
        challenge: {label: 'Pulse the output at equilibrium', value: false},
      },
      formula: 'Feedback model y′ = u − y − kz, z′ = y − z. Feedforward model y′ = u − y − [k/(1+k)]z, z′ = u − z. Unit input gives y∞ = 1/(1+k) in both systems. The pulse shifts y at t = 0 with u and z held at their initial equilibrium values. RK4 step 0.02.',
      exercise: 'Switch from the unit step to the output pulse. The feedforward mediator stays at its initial value while the feedback mediator changes.',
      draw(p) {
        const r = feedback(p);
        const show = p.challenge ? 1 : 0;
        const path = rows => rows.filter((_, i) => i % 5 === 0)
          .map((point, i) => `${i ? 'L' : 'M'}${42 + i * 6},${167 - point[show] * 107}`).join(' ');
        return plot(p.challenge ? 'Mediator after an output pulse' : 'Output after a unit step',
          axis(42, 167, 406, 167) + axis(42, 167, 42, 20) +
          `<path d="${path(r.loop)}" fill="none" stroke="#075650" stroke-width="3"/>
          <path d="${path(r.feed)}" fill="none" stroke="#9b4b19" stroke-width="3" stroke-dasharray="7 4"/>` +
          axisText(220, 192, 'Time (0–6)') + axisText(221, 18, p.challenge ? 'Mediator z' : 'Output y')) +
          `<p><small>${caption('Solid teal, feedback. Dashed brown, feedforward.')}</small></p>` +
          stats(['Shared equilibrium output', fixed(r.endpoint)],
            ['Feedback Δz at t = 1', p.challenge ? fixed(r.loop[50][1] - r.loop[0][1]) : 'Pulse to measure'],
            ['Feedforward Δz at t = 1', p.challenge ? fixed(r.feed[50][1] - r.feed[0][1]) : 'Pulse to measure']);
      },
    },
  };

  globalThis.AtlasLab = {labs, snapshot, stepResponse, lag, normalCdf, selective, composition, dimension, calibration, feedback};
  if (typeof module !== 'undefined') module.exports = globalThis.AtlasLab;
})();

(function () {
  const assert = require('node:assert/strict');
  const { snapshot, stepResponse, selective, composition, dimension, calibration, feedback } = require('../design/lab.js');
  const near = (actual, expected, tolerance = 1e-9) =>
    assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≈ ${expected}`);

  for (const a of [.2, 1, 2]) {
    for (const w of [-3, -1, 0, 1, 3]) {
      const {m1, m2} = snapshot({a, w, h: 1});
      near(-a * m1 - w * m2 + 1, 0);
      near(w * m1 - a * m2, 0);
      assert.equal(Math.sign(m2), Math.sign(w));
    }
  }
  for (const w of [-1, 1]) {
    const parameters = {a: 1, w, h: 1};
    assert.deepEqual(stepResponse(parameters, 0), {m1: 0, m2: 0});
    const endpoint = stepResponse(parameters, 6);
    near(endpoint.m2, w * .5 * (1 - Math.exp(-6) * (Math.cos(6) + Math.sin(6))));
    assert.equal(Math.sign(endpoint.m2), Math.sign(w));
  }
  const sample = {a: 1, w: 1, t: .8, eps: .05};
  assert.deepEqual(selective({...sample, useLag: false}).retained, [-1, 0, 1]);
  assert.deepEqual(selective({...sample, useLag: true}).retained, [1]);
  assert.equal(selective({...sample, w: 2, t: .5, useLag: true}).retained.length, 0);
  assert.deepEqual(selective({...sample, t: Math.PI, useLag: true}).retained, [-1, 0, 1]);
  near(composition({p: 0}).correlation, 0);
  near(composition({p: .5}).correlation, .5);
  near(composition({p: 1}).correlation, 0);
  const result = dimension({n: 12, w: 3, s1: .7, s2: .3});
  assert.equal(result.degrees, 66);
  near(result.drift[0][1], -10);
  near(result.residual, 0);
  const {a, b} = calibration({sd: 1, half: .7, bias: .25});
  assert.ok(a.rmse < b.rmse && a.coverage < b.coverage);
  near(calibration({sd: 1, half: 1.96, bias: 0}).a.coverage, .95, .00001);
  for (const k of [.1, 1, 2]) {
    const step = feedback({k, pulse: .8, challenge: false});
    near(step.loop.at(-1)[0], step.endpoint, .01);
    near(step.feed.at(-1)[0], step.endpoint, .011);
    const pulse = feedback({k, pulse: .8, challenge: true});
    near(pulse.feed[50][1] - pulse.feed[0][1], 0);
    assert.ok(pulse.loop[50][1] - pulse.loop[0][1] > .1);
  }
  console.log('Six Dynamics Lab examples passed numerical checks.');
})();

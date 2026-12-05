import { describe, it as test } from 'node:test';
import { strict as assert } from 'node:assert';
import { getFitZoom, MAP_FIT_PADDING } from '../src/lib/fullMapFit';

describe('getFitZoom', () => {
  test('fits a large world into the window instead of opening at 100%', () => {
    // 1000x600 map inside a window 16px larger on each axis -> exactly 1.0
    const zoom = getFitZoom(1016, 616, 1000, 600);
    assert.equal(zoom, 1);
  });

  test('shrinks a world that is bigger than the window', () => {
    const zoom = getFitZoom(1008, 608, 2000, 600);
    assert.ok(zoom < 1, `expected zoom below 1, got ${zoom}`);
    // width is the limiting axis: (1008 - 16) / 2000
    assert.equal(zoom, (1008 - MAP_FIT_PADDING * 2) / 2000);
  });

  test('grows a world that is smaller than the window', () => {
    const zoom = getFitZoom(1008, 608, 100, 100);
    assert.ok(zoom > 1, `expected zoom above 1, got ${zoom}`);
    // height is the limiting axis: (608 - 16) / 100
    assert.equal(zoom, (608 - MAP_FIT_PADDING * 2) / 100);
  });

  test('stays inside the zoom limits', () => {
    assert.equal(getFitZoom(1008, 608, 100000, 100000), 0.25);
    assert.equal(getFitZoom(1008, 608, 2, 2), 12);
  });

  test('falls back to 100% when the window or map has no size yet', () => {
    assert.equal(getFitZoom(0, 608, 1000, 600), 1);
    assert.equal(getFitZoom(1008, 608, 0, 600), 1);
  });
});

import { describe, expect, it } from 'vitest';
import { block, connect, pointAlong } from './isometric';

// Expected paths are taken from the approved design.

describe('connect', () => {
  it('trims both ends of the segment between two centers', () => {
    expect(connect([100, 270], [290, 175], 40, 22).d).toBe('M135.8 252.1L270.3 184.8');
  });

  it('interpolates points along the trimmed segment', () => {
    const link = connect([0, 0], [100, 0], 10, 10);

    expect(pointAlong(link, 0)).toEqual([10, 0]);
    expect(pointAlong(link, 0.5)).toEqual([50, 0]);
    expect(pointAlong(link, 1)).toEqual([90, 0]);
  });
});

describe('block', () => {
  const shape = block([500, 70], 36, 18, 30);

  it('draws the three visible faces', () => {
    expect(shape.top).toBe('M464 70L500 52L536 70L500 88Z');
    expect(shape.left).toBe('M464 70L500 88L500 118L464 100Z');
    expect(shape.right).toBe('M500 88L536 70L536 100L500 118Z');
  });

  it('draws the silhouette, the inner edges, the highlight and the shadow', () => {
    expect(shape.outline).toBe('M464 70L500 52L536 70L536 100L500 118L464 100Z');
    expect(shape.edges).toBe('M464 70L500 88L536 70M500 88L500 118');
    expect(shape.highlight).toBe('M469 71L500 54.5L531 71');
    expect(shape.shadow).toBe('M464 100L500 118L536 100L500 82Z');
  });
});

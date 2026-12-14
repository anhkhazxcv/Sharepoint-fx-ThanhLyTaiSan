import { ROUTE_PATHS, createReturnLocationState, getReturnPath } from './routePaths';

describe('getReturnPath', () => {
  it('returns to the page that opened the order', () => {
    const state = createReturnLocationState(ROUTE_PATHS.adminPurchasedItems, '?q=1');

    expect(getReturnPath(state, ROUTE_PATHS.admin)).toBe('/san-pham-da-mua?q=1');
  });

  it('falls back when there is no usable state', () => {
    expect(getReturnPath(undefined, ROUTE_PATHS.admin)).toBe(ROUTE_PATHS.admin);
    expect(getReturnPath({}, ROUTE_PATHS.admin)).toBe(ROUTE_PATHS.admin);
    expect(getReturnPath({ returnTo: 42 }, ROUTE_PATHS.admin)).toBe(ROUTE_PATHS.admin);
  });

  it('ignores paths outside the app', () => {
    expect(getReturnPath({ returnTo: 'https://example.com' }, ROUTE_PATHS.admin)).toBe(ROUTE_PATHS.admin);
    expect(getReturnPath({ returnTo: '//example.com' }, ROUTE_PATHS.admin)).toBe(ROUTE_PATHS.admin);
  });
});

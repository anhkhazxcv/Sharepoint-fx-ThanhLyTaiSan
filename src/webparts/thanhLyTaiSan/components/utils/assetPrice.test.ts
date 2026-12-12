import { getAssetDiscount } from './assetPrice';

describe('getAssetDiscount', () => {
  it('calculates a 70 percent discount and the savings amount', () => {
    expect(getAssetDiscount(700000, 210000)).toEqual({
      percent: 70,
      savings: 490000
    });
  });

  it('calculates an 80 percent discount and the savings amount', () => {
    expect(getAssetDiscount(175000, 35000)).toEqual({
      percent: 80,
      savings: 140000
    });
  });

  it('hides the discount when the previous price is missing or not higher', () => {
    expect(getAssetDiscount(0, 150000)).toBeUndefined();
    expect(getAssetDiscount(150000, 150000)).toBeUndefined();
    expect(getAssetDiscount(100000, 150000)).toBeUndefined();
  });

  it('hides the discount when the liquidation price is free', () => {
    expect(getAssetDiscount(700000, 0)).toBeUndefined();
  });

  it('hides the discount when the rounded percent is zero', () => {
    expect(getAssetDiscount(100000, 99999)).toBeUndefined();
  });
});

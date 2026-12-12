export interface IAssetDiscount {
  percent: number;
  savings: number;
}

export function getAssetDiscount(priceBefore: number, price: number): IAssetDiscount | undefined {
  if (!(priceBefore > 0 && price > 0 && priceBefore > price)) {
    return undefined;
  }

  const percent: number = Math.round(((priceBefore - price) / priceBefore) * 100);

  if (percent < 1) {
    return undefined;
  }

  return {
    percent,
    savings: priceBefore - price
  };
}

import { useRef, useState } from 'react';
import { BUY_PRICES, MAX_KG, MAX_PRICE, computeYield, parseAmount, type YieldProduct } from '../logic/yield';
import { track } from '../../../core/analytics/track';

/** Stan kalkulatora „skup kontra Twoja cena” (/sprzedawaj). Wartości startowe = przykład. */
export const useYieldCalculator = () => {
  const [product, setProduct] = useState<YieldProduct>('jablka');
  const [kgText, setKgText] = useState('1000');
  const [priceText, setPriceText] = useState('2,50');
  const used = useRef(false);

  const markUsed = () => {
    if (used.current) return;
    used.current = true;
    track('lp_calculator_use', { product });
  };

  const kg = parseAmount(kgText, MAX_KG);
  const ownPrice = parseAmount(priceText, MAX_PRICE);
  const buy = BUY_PRICES[product];
  const result = computeYield(kg, ownPrice, buy.perKg);

  return {
    product,
    setProduct: (p: YieldProduct) => {
      setProduct(p);
      markUsed();
    },
    kgText,
    setKgText: (v: string) => {
      setKgText(v);
      markUsed();
    },
    priceText,
    setPriceText: (v: string) => {
      setPriceText(v);
      markUsed();
    },
    buyPricePerKg: buy.perKg,
    buySource: buy.source,
    result,
    valid: kg > 0 && ownPrice > 0,
  };
};

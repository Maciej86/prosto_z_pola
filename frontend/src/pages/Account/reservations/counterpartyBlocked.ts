/** Czy druga strona rezerwacji jest zablokowana (z perspektywy oglądającego). */
export const isCounterpartyBlocked = (
  perspective: 'farmer' | 'customer',
  r: { farmerBlocked: boolean; customerBlocked: boolean },
): boolean => (perspective === 'customer' ? r.farmerBlocked : r.customerBlocked);

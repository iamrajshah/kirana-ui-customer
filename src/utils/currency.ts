export const formatCurrency = (amount: number | null | undefined): string => {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return '₹0.00';
  }
  return `₹${Number(amount).toFixed(2)}`;
};

export const parseCurrency = (value: string): number => {
  return Number.parseFloat(value.replace(/[^0-9.-]+/g, '')) || 0;
};

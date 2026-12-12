import React, { createContext, useContext, useState } from 'react';
import { formatUgx } from '../utils/formatters';

type SupportedCurrency = 'UGX' | 'KES' | 'USD';

interface PrivacyContextValue {
  hideAmounts: boolean;
  toggleHideAmounts: () => void;
  formatMoney: (amount: number, currency?: SupportedCurrency) => string;
}

const PrivacyContext = createContext<PrivacyContextValue>({
  hideAmounts: false,
  toggleHideAmounts: () => {},
  formatMoney: (amount, currency = 'UGX') => formatUgx(amount, currency),
});

export const PrivacyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hideAmounts, setHideAmounts] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mukleinifi_hide_amounts') === '1';
    } catch {
      return false;
    }
  });

  const toggleHideAmounts = () => {
    setHideAmounts((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('mukleinifi_hide_amounts', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const formatMoney = (amount: number, currency: SupportedCurrency = 'UGX') =>
    hideAmounts ? `${currency} ••••••` : formatUgx(amount, currency);

  return (
    <PrivacyContext.Provider value={{ hideAmounts, toggleHideAmounts, formatMoney }}>
      {children}
    </PrivacyContext.Provider>
  );
};

export function usePrivacy() {
  return useContext(PrivacyContext);
}

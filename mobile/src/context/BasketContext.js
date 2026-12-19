import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../api/client';

const storageKey = '@daily_milk_marketplace_basket';
const oldWebKey = 'daily-milk-market-basket';
const BasketContext = createContext(null);
export const linesFor = items => items.map(({ variantId, quantity }) => ({ variantId, quantity }));

export function BasketProvider({ children }) {
  const [items, setItems] = useState([]);
  const [ready, setReady] = useState(false);
  const current = useRef([]);
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKey).then(async value => {
      if (value === null) {
        const oldBasket = await AsyncStorage.getItem(oldWebKey);
        if (oldBasket !== null) {
          value = oldBasket;
          await AsyncStorage.setItem(storageKey, oldBasket).catch(() => {});
        }
      }
      const saved = JSON.parse(value || '[]');
      if (!active || !Array.isArray(saved)) return;
      current.current = saved.filter(line => typeof line?.variantId === 'string' && Number.isInteger(line.quantity) && line.quantity > 0);
      setItems(current.current);
    }).catch(() => {}).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  const change = useCallback(update => {
    const operation = queue.current.then(async () => {
      const next = await update(current.current);
      current.current = next;
      setItems(next);
      // Keep the active basket usable when device storage is temporarily unavailable.
      await AsyncStorage.setItem(storageKey, JSON.stringify(next)).catch(() => {});
      return next;
    });
    queue.current = operation.catch(() => {});
    return operation;
  }, []);

  const add = useCallback((product, variant, quantity = 1) => change(async existing => {
    const found = existing.find(row => row.variantId === variant.id);
    const next = found
      ? existing.map(row => row === found ? { ...row, quantity: row.quantity + quantity } : row)
      : [...existing, { variantId: variant.id, name: product.name, label: variant.label, image: product.image, quantity }];
    const quote = await api.quoteMarket(linesFor(next));
    const issue = quote.issues.find(row => row.variantId === variant.id);
    if (issue) throw new Error(issue.message);
    return next;
  }), [change]);

  const count = items.reduce((total, row) => total + row.quantity, 0);
  return <BasketContext.Provider value={{ items, count, ready, add, change }}>{children}</BasketContext.Provider>;
}

export const useBasket = () => useContext(BasketContext);

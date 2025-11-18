import { useState, useCallback } from 'react';

/**
 * A custom hook to manage a persistent, ordered, and size-limited history array in localStorage.
 * @param key The localStorage key to use for this history.
 * @param maxSize The maximum number of items to store in the history.
 * @returns An object with the history array, an addToHistory function, and a clearHistory function.
 */
export const useHistoryStorage = (key: string, maxSize: number) => {
  const [history, setHistory] = useState<string[]>(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : [];
    } catch (error) {
      console.error(`Error reading from localStorage key “${key}”:`, error);
      return [];
    }
  });

  const addToHistory = useCallback((item: string) => {
    if (!item) return;

    setHistory(prevHistory => {
      // Remove the item if it already exists to move it to the front
      const newHistory = prevHistory.filter(h => h !== item);
      // Add the new item to the front
      newHistory.unshift(item);
      // Ensure the history does not exceed the max size
      const slicedHistory = newHistory.slice(0, maxSize);

      try {
        window.localStorage.setItem(key, JSON.stringify(slicedHistory));
      } catch (error) {
        console.error(`Error writing to localStorage key “${key}”:`, error);
      }

      return slicedHistory;
    });
  }, [key, maxSize]);

  const clearHistory = useCallback(() => {
    try {
      window.localStorage.removeItem(key);
      setHistory([]);
    } catch (error) {
      console.error(`Error clearing localStorage key “${key}”:`, error);
    }
  }, [key]);

  return { history, addToHistory, clearHistory };
};

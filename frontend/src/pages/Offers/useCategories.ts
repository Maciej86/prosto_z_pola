import { useEffect, useState } from 'react';
import { getPublicCategories } from '../../api/offers';
import type { Category } from '../../types/models';

// Kategorie do panelu filtrów katalogu — osobne, niepaginowane zapytanie publiczne.
export const useCategories = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const cats = await getPublicCategories();
        if (!cancelled) setCategories(cats);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { categories, loading };
};

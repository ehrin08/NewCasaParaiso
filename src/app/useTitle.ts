import { useEffect } from 'react';
import { BUSINESS_NAME, pageTitle } from './text.ts';

/** Sets the browser title. Without a page name it is the business name alone. */
export function useTitle(page?: string) {
  useEffect(() => {
    document.title = page ? pageTitle(page) : BUSINESS_NAME;
  }, [page]);
}

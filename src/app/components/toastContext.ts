import { createContext, useContext } from 'react';

export const ToastContext = createContext<((message: string) => void) | null>(null);

/** Shows a short message at the top of the screen, also across a page change. */
export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast needs a ToastProvider around it.');
  return show;
}

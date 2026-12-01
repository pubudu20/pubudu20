import { useEffect, useState } from 'react';

const read = () => location.hash.replace(/^#\/?/, '') || 'add';

export const navigate = (r: string) => {
  location.hash = `/${r}`;
};

/** Tiny hash router: #/add, #/month, #/edit/<id> … (hash routing needs no server config). */
export function useHashRoute(): string {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}

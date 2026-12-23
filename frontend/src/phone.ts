import { useEffect, useState } from 'react';

const PHONE = window.matchMedia('(max-width: 600px)');

/** Op een telefoon passen geen zeven kolommen naast elkaar. */
export function usePhone(): boolean {
  const [phone, setPhone] = useState(PHONE.matches);
  useEffect(() => {
    const on = () => setPhone(PHONE.matches);
    PHONE.addEventListener('change', on);
    return () => PHONE.removeEventListener('change', on);
  }, []);
  return phone;
}

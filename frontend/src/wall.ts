import { api } from './api';
import type { Profile } from './types';

/** Tokens van gezinsleden zonder pincode, zodat niet elke tik een nieuwe sessie maakt. */
const tokens = new Map<number, string>();

/** Voer op het gezinsscherm iets uit namens een gezinslid, zonder het scherm in te loggen. */
export async function asMember<T>(profile: Profile, pin: string | undefined, fn: (token: string) => Promise<T>): Promise<T> {
  try {
    let token = tokens.get(profile.id);
    if (!token) {
      token = (await api.login(profile.id, pin)).token;
      if (!profile.hasPin) tokens.set(profile.id, token);
    }
    return await fn(token);
  } catch (e) {
    tokens.delete(profile.id);
    throw e;
  }
}

const WALL_KEY = 'planner.wall';

/** Vast gezinsscherm: dit apparaat opent altijd met Vandaag. Staat alleen op het apparaat zelf. */
export function isWallDevice(): boolean {
  try { return localStorage.getItem(WALL_KEY) === '1'; } catch { return false; }
}
export function setWallDevice(on: boolean) {
  try { if (on) localStorage.setItem(WALL_KEY, '1'); else localStorage.removeItem(WALL_KEY); } catch { /* prive-modus */ }
}

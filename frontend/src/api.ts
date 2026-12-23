import { getSession, setSession } from './session';
import type { Approvals, Card, Chore, DayChore, DayPart, FamilyWeek, Goal, Overview, Profile, Recurrence, Redemption, Reward, TutorConversation, TutorMessage, TutorSettings, TutorStatus, WeekView } from './types';

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function call<T>(method: string, path: string, body?: unknown, as?: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = as ?? getSession()?.token;
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (res.status === 401 && token && !as) setSession(null);
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Er ging iets mis');
  return data as T;
}

export const api = {
  login: (profileId: number, pin?: string) => call<{ token: string; profile: Profile }>('POST', '/login', { profileId, pin }),
  profiles: () => call<Profile[]>('GET', '/profiles'),
  createProfile: (p: Partial<Profile> & { pin?: string | null }) => call<Profile>('POST', '/profiles', p),
  updateProfile: (id: number, p: Partial<Profile> & { pin?: string | null }) => call<Profile>('PATCH', `/profiles/${id}`, p),
  deleteProfile: (id: number) => call<void>('DELETE', `/profiles/${id}`),

  week: (kidId: number, start: string) => call<WeekView>('GET', `/kids/${kidId}/week?start=${start}`),
  createCard: (c: CardInput) => call<Card>('POST', '/cards', c),
  updateCard: (id: number, c: Partial<CardInput> | { icon: string } | { points: number; scope: 'title' | 'once' }) => call<Card>('PATCH', `/cards/${id}`, c),
  moveCard: (id: number, plannedDate: string | null, dayPart: DayPart | null) => call<Card>('PATCH', `/cards/${id}`, { plannedDate, dayPart }),
  deleteCard: (id: number) => call<void>('DELETE', `/cards/${id}`),
  done: (id: number, as?: string) => call<Card & { needsApproval: boolean }>('POST', `/cards/${id}/done`, undefined, as),
  undone: (id: number, as?: string) => call<Card>('POST', `/cards/${id}/undone`, undefined, as),
  approveCard: (id: number) => call<Card>('POST', `/cards/${id}/approve`),
  rejectCard: (id: number) => call<Card>('POST', `/cards/${id}/reject`),
  setFamilyHidden: (title: string, hidden: boolean) => call<void>('POST', '/family-hidden', { title, hidden }),
  approveExternal: (doneId: number) => call<void>('POST', `/external-done/${doneId}/approve`),
  rejectExternal: (doneId: number) => call<void>('POST', `/external-done/${doneId}/reject`),

  recurrences: (profileId?: number) => call<Recurrence[]>('GET', `/recurrences${profileId ? `?profileId=${profileId}` : ''}`),
  createRecurrence: (r: RecurrenceInput) => call<Recurrence>('POST', '/recurrences', r),
  updateRecurrence: (id: number, r: Partial<RecurrenceInput>) => call<Recurrence>('PATCH', `/recurrences/${id}`, r),
  deleteRecurrence: (id: number) => call<void>('DELETE', `/recurrences/${id}`),

  chores: () => call<Chore[]>('GET', '/chores'),
  createChore: (c: ChoreInput) => call<Chore>('POST', '/chores', c),
  updateChore: (id: number, c: Partial<ChoreInput>) => call<Chore>('PATCH', `/chores/${id}`, c),
  deleteChore: (id: number) => call<void>('DELETE', `/chores/${id}`),
  dayChores: (kidId: number, date: string) => call<DayChore[]>('GET', `/kids/${kidId}/chores?date=${date}`),
  planChore: (kidId: number, choreId: number, date: string, shown: boolean) => call<DayChore[]>('PUT', `/kids/${kidId}/chores/${choreId}/plan`, { date, shown }),
  tickChore: (kidId: number, choreId: number, date: string, done: boolean, as?: string) => call<DayChore[]>('PUT', `/kids/${kidId}/chores/${choreId}`, { date, done }, as),

  rewards: () => call<Reward[]>('GET', '/rewards'),
  createReward: (r: Omit<Reward, 'id' | 'active'> & { active?: boolean }) => call<Reward>('POST', '/rewards', r),
  updateReward: (id: number, r: Partial<Omit<Reward, 'id' | 'active'>> & { active?: boolean }) => call<Reward>('PATCH', `/rewards/${id}`, r),
  deleteReward: (id: number) => call<void>('DELETE', `/rewards/${id}`),
  redemptions: (profileId: number) => call<{ balance: number; reserved: number; available: number; goal: Goal | null; items: Redemption[] }>('GET', `/redemptions?profileId=${profileId}`),
  setGoal: (kidId: number, rewardId: number | null) => call<{ goal: Goal | null }>('PUT', `/kids/${kidId}/goal`, { rewardId }),
  requestRedemption: (rewardId: number) => call<Redemption>('POST', '/redemptions', { rewardId }),
  cancelRedemption: (id: number) => call<void>('DELETE', `/redemptions/${id}`),
  approveRedemption: (id: number) => call<Redemption>('POST', `/redemptions/${id}/approve`),
  denyRedemption: (id: number) => call<Redemption>('POST', `/redemptions/${id}/deny`),
  approvals: () => call<Approvals>('GET', '/approvals'),

  tutorStatus: () => call<TutorStatus>('GET', '/tutor/status'),
  tutorSettings: (kidId: number) => call<TutorSettings>('GET', `/tutor/settings/${kidId}`),
  updateTutorSettings: (kidId: number, p: { enabled?: boolean; dailyCap?: number; engine?: 'claude' | 'codex'; extraPrompt?: string; voice?: boolean }) => call<TutorSettings>('PATCH', `/tutor/settings/${kidId}`, p),
  tutorConversations: (kidId: number) => call<TutorConversation[]>('GET', `/tutor/${kidId}/conversations`),
  startTutorConversation: (kidId: number, cardId?: number) => call<TutorConversation>('POST', `/tutor/${kidId}/conversations`, cardId ? { cardId } : {}),
  tutorConversation: (id: number) => call<TutorConversation & { messages: TutorMessage[] }>('GET', `/tutor/conversations/${id}`),
  sendTutorMessage: (id: number, text: string) => call<{ kid: TutorMessage; tutor: TutorMessage; usedToday: number; dailyCap: number }>('POST', `/tutor/conversations/${id}/messages`, { text }),
  requestMoreTutor: (kidId: number) => call<{ id: number }>('POST', `/tutor/${kidId}/more`),
  approveTutorRequest: (id: number) => call<void>('POST', `/tutor/requests/${id}/approve`),
  denyTutorRequest: (id: number) => call<void>('POST', `/tutor/requests/${id}/deny`),
  overview: (date: string) => call<Overview>('GET', `/overview?date=${date}`),
  syncStatus: () => call<SyncStatus>('GET', '/sync/status'),
  syncNow: () => call<SyncStatus>('POST', '/sync/now'),
  familyWeek: (start: string) => call<FamilyWeek>('GET', `/family-week?start=${start}`),
};

export interface ChoreInput { title: string; icon: string; points: number; profileId: number | null; active: boolean; weekdays: number[] }

export interface CardInput {
  profileId: number;
  title: string;
  icon: string;
  color: string;
  points?: number;
  deadline?: string | null;
  plannedDate?: string | null;
  dayPart?: DayPart | null;
  time?: string | null;
  notes?: string;
}

export interface RecurrenceInput {
  profileId: number;
  title: string;
  icon: string;
  color: string;
  points?: number;
  weekdays: number[];
  dayPart: DayPart;
  time?: string | null;
  active?: boolean;
}

export interface SyncStatus { configured: boolean; calendars: string[]; lastSync: string | null; lastError: string | null; count: number; running: boolean }

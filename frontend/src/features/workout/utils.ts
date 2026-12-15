import { isApiError } from '@/core/api';

const MAX_WORKOUT_SECONDS = 12 * 60 * 60;

let idCounter = 0;

export function createLocalId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}-${Math.random().toString(36).slice(2, 7)}`;
}

export function computeElapsedSeconds(startedAt: string | null): number {
  if (!startedAt) return 0;
  const startedMs = new Date(startedAt).getTime();
  if (!Number.isFinite(startedMs)) return 0;
  return Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
}

export function isStaleWorkout(startedAt: string | null): boolean {
  return computeElapsedSeconds(startedAt) >= MAX_WORKOUT_SECONDS;
}

export function formatElapsedTime(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${minutes}:${ss}`;
}

export function formatRestClock(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function formatWeight(weightKg: number): string {
  return Number.isInteger(weightKg) ? String(weightKg) : String(weightKg).replace('.', ',');
}

export function isLikelyNetworkError(error: unknown): boolean {
  if (isApiError(error)) {
    return error.status === 0;
  }
  if (error instanceof Error) {
    return true;
  }
  if (typeof error === 'object' && error !== null) {
    const record = error as Record<string, unknown>;
    if (typeof record.status === 'number' && record.status >= 400) {
      return false;
    }
    return true;
  }
  return false;
}

const BAR_KG = 20;
const PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25];

export function platesLabel(totalKg: number | null): string | null {
  if (totalKg === null || totalKg <= 0) return null;
  if (totalKg < BAR_KG) return `Menos que la barra (${BAR_KG} kg)`;
  if (totalKg === BAR_KG) return 'Solo la barra';
  let side = Math.round(((totalKg - BAR_KG) / 2) * 100) / 100;
  const plates: number[] = [];
  for (const plate of PLATES_KG) {
    while (side >= plate) {
      plates.push(plate);
      side = Math.round((side - plate) * 100) / 100;
    }
  }
  const list = plates.map((plate) => String(plate).replace('.', ',')).join(' + ');
  const leftover = Math.round(side * 2 * 100) / 100;
  return leftover > 0
    ? `Por lado: ${list} · faltan ${String(leftover).replace('.', ',')} kg`
    : `Por lado: ${list}`;
}

export function workingNumber(sets: { isDrop?: boolean }[], index: number): number | null {
  if (sets[index]?.isDrop) return null;
  return sets.slice(0, index + 1).filter((set) => !set.isDrop).length;
}

export function setLabel(sets: { isDrop?: boolean }[], index: number): string {
  const number = workingNumber(sets, index);
  return number === null ? 'Drop set' : `Serie ${number}`;
}

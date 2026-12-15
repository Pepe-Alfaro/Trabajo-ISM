export function formatDurationHMM(durationSeconds: number): string {
  const safe = Math.max(0, Math.floor(durationSeconds));
  const totalMinutes = Math.floor(safe / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}:${minutes.toString().padStart(2, '0')}`;
}

export function formatDateTimeEs(isoString: string): { date: string; time: string } {
  const dateObj = new Date(isoString);
  if (Number.isNaN(dateObj.getTime())) {
    return { date: isoString, time: '' };
  }
  const date = dateObj.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const time = dateObj.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return { date, time };
}

export function formatVolumeKg(volumeKg: number): string {
  const rounded = Math.round(volumeKg * 10) / 10;
  return `${rounded.toLocaleString('es-ES')} kg`;
}


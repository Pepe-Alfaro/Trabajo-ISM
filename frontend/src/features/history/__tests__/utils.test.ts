import { formatDateTimeEs, formatDurationHMM, formatVolumeKg } from '../utils';

it('formatea la duración en horas y minutos', () => {
  expect(formatDurationHMM(3599)).toBe('0:59');
  expect(formatDurationHMM(3900)).toBe('1:05');
  expect(formatDurationHMM(-1)).toBe('0:00');
});

it('redondea el volumen a un decimal', () => {
  expect(formatVolumeKg(12345.67)).toBe('12.345,7 kg');
});

it('devuelve el texto original si la fecha no es válida', () => {
  expect(formatDateTimeEs('no-es-fecha')).toEqual({ date: 'no-es-fecha', time: '' });
});

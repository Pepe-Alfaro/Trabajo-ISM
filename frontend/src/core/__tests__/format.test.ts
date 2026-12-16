import {
  addDays,
  daysBetween,
  estimateOneRepMax,
  formatClock,
  formatLongDate,
  formatNumber,
  formatRelativeDays,
  formatRest,
  formatSet,
  formatWeight,
  greeting,
  isSameDay,
  pluralize,
  startOfWeek,
} from '../format';

describe('números', () => {
  it.each([
    [1234567.89, 1, '1.234.567,9'],
    [1000, 1, '1.000'],
    [999, 1, '999'],
    [82.5, 2, '82,5'],
    [1.25, 2, '1,25'],
    [-1500.5, 1, '-1.500,5'],
    [-0.01, 1, '0'],
    [Number.NaN, 1, '0'],
  ])('formatea %p con %p decimales como %p', (value, decimals, expected) => {
    expect(formatNumber(value, decimals)).toBe(expected);
  });

  it('distingue peso cero de peso desconocido', () => {
    expect(formatWeight(0)).toBe('0');
    expect(formatWeight(null)).toBe('—');
    expect(formatSet(82.5, 8)).toBe('82,5 × 8');
    expect(formatSet(0, 10)).toBe('0 × 10');
    expect(formatSet(80, null)).toBe('—');
  });

  it('estima el 1RM igual que el backend', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(90, 9)).toBeCloseTo(117);
    expect(estimateOneRepMax(90, 0)).toBe(0);
  });

  it('pluraliza', () => {
    expect(pluralize(1, 'serie', 'series')).toBe('1 serie');
    expect(pluralize(0, 'serie', 'series')).toBe('0 series');
  });
});

describe('duraciones', () => {
  it.each([
    [0, '0:00'],
    [65, '1:05'],
    [3600, '1:00:00'],
    [3725, '1:02:05'],
    [-5, '0:00'],
  ])('muestra %p segundos como %p', (seconds, expected) => {
    expect(formatClock(seconds)).toBe(expected);
  });

  it('muestra el descanso en minutos y segundos', () => {
    expect(formatRest(90)).toBe('1:30');
  });
});

describe('fechas', () => {
  it('empieza la semana en lunes, también en domingo', () => {
    const monday = new Date(2026, 11, 14);
    expect(startOfWeek(new Date(2026, 11, 14, 0, 0))).toEqual(monday);
    expect(startOfWeek(new Date(2026, 11, 20, 23, 59))).toEqual(monday);
  });

  it('cuenta días naturales y no bloques de 24 horas', () => {
    expect(daysBetween(new Date(2026, 11, 15, 23, 59), new Date(2026, 11, 16, 0, 1))).toBe(1);
    expect(daysBetween(new Date(2026, 9, 24), new Date(2026, 9, 26))).toBe(2);
    expect(isSameDay(new Date(2026, 11, 16, 0, 0), new Date(2026, 11, 16, 23, 59))).toBe(true);
  });

  it('suma días cruzando de mes', () => {
    expect(addDays(new Date(2026, 11, 31), 1)).toEqual(new Date(2027, 0, 1));
  });

  it.each([
    [0, 'Hoy'],
    [1, 'Ayer'],
    [6, 'Hace 6 días'],
    [7, 'Hace 1 semana'],
    [20, 'Hace 2 semanas'],
    [35, 'Hace 1 mes'],
    [70, 'Hace 2 meses'],
  ])('describe una fecha de hace %p días como %p', (days, expected) => {
    const now = new Date(2026, 11, 16, 12);
    expect(formatRelativeDays(addDays(now, -days), now)).toBe(expected);
  });

  it('escribe la fecha larga en español', () => {
    expect(formatLongDate(new Date(2026, 11, 16))).toBe('Miércoles, 16 dic');
  });

  it.each([
    [5, 'Buenas noches'],
    [6, 'Buenos días'],
    [14, 'Buenas tardes'],
    [21, 'Buenas noches'],
  ])('a las %p saluda con %p', (hour, expected) => {
    expect(greeting(new Date(2026, 11, 16, hour))).toBe(expected);
  });
});

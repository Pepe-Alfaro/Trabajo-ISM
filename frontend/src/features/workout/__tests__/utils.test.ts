import {
  computeElapsedSeconds,
  createLocalId,
  formatElapsedTime,
  formatRestClock,
  isLikelyNetworkError,
  isStaleWorkout,
  platesLabel,
  setLabel,
  workingNumber,
} from '../utils';

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

it('genera identificadores distintos', () => {
  expect(createLocalId('set')).not.toBe(createLocalId('set'));
});

describe('tiempo de entreno', () => {
  it('no da valores negativos ni inválidos', () => {
    expect(computeElapsedSeconds(null)).toBe(0);
    expect(computeElapsedSeconds('basura')).toBe(0);
    expect(computeElapsedSeconds(hoursAgo(-1))).toBe(0);
  });

  it('considera abandonado un entreno a partir de 12 horas', () => {
    expect(isStaleWorkout(null)).toBe(false);
    expect(isStaleWorkout(hoursAgo(11.9))).toBe(false);
    expect(isStaleWorkout(hoursAgo(12))).toBe(true);
  });

  it('formatea el cronómetro y el descanso', () => {
    expect(formatElapsedTime(59.9)).toBe('0:59');
    expect(formatElapsedTime(3661)).toBe('1:01:01');
    expect(formatRestClock(59.1)).toBe('1:00');
    expect(formatRestClock(-3)).toBe('0:00');
  });
});

describe('discos por lado', () => {
  it.each([
    [null, null],
    [0, null],
    [15, 'Menos que la barra (20 kg)'],
    [20, 'Solo la barra'],
    [60, 'Por lado: 20'],
    [100, 'Por lado: 25 + 15'],
    [82.5, 'Por lado: 25 + 5 + 1,25'],
    [61, 'Por lado: 20 · faltan 1 kg'],
  ])('para %p kg indica %p', (total, expected) => {
    expect(platesLabel(total)).toBe(expected);
  });
});

describe('numeración con drop sets', () => {
  const sets = [{}, { isDrop: true }, {}, { isDrop: true }];

  it('no cuenta los drop sets', () => {
    expect(sets.map((_, index) => workingNumber(sets, index))).toEqual([1, null, 2, null]);
    expect(setLabel(sets, 1)).toBe('Drop set');
    expect(setLabel(sets, 2)).toBe('Serie 2');
  });
});

it('distingue un fallo de red de un error del servidor', () => {
  expect(isLikelyNetworkError({ status: 0, code: 'NETWORK_ERROR', message: '' })).toBe(true);
  expect(isLikelyNetworkError(new TypeError('Network request failed'))).toBe(true);
  expect(isLikelyNetworkError({ status: 500, code: 'HTTP_ERROR', message: '' })).toBe(false);
  expect(isLikelyNetworkError(undefined)).toBe(false);
});

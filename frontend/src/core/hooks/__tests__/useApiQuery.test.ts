import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useApiQuery } from '../useApiQuery';

it('carga, informa del error y permite reintentar', async () => {
  const fetcher = jest
    .fn()
    .mockRejectedValueOnce({ status: 500, code: 'HTTP_ERROR', message: 'Sin servicio' })
    .mockResolvedValueOnce(['rutina']);
  const { result } = await renderHook(() => useApiQuery(fetcher));
  await waitFor(() => expect(result.current.error).toBe('Sin servicio'));
  await act(() => result.current.reload());
  expect(result.current).toMatchObject({ data: ['rutina'], error: null, loading: false });
});

it('no pide nada si está desactivado', async () => {
  const fetcher = jest.fn();
  const { result } = await renderHook(() => useApiQuery(fetcher, false));
  expect(fetcher).not.toHaveBeenCalled();
  expect(result.current.loading).toBe(false);
});

it('ignora una respuesta antigua que llega tarde', async () => {
  const pending: ((value: string) => void)[] = [];
  const fetcher = () => new Promise<string>((resolve) => pending.push(resolve));
  const { result } = await renderHook(() => useApiQuery(fetcher));
  await act(async () => void result.current.reload());
  await act(async () => pending[1]('nueva'));
  await act(async () => pending[0]('vieja'));
  expect(result.current.data).toBe('nueva');
});

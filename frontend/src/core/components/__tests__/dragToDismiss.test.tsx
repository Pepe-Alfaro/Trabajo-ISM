import { render, screen } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

import { Keypad } from '@/features/workout/components/Keypad';
import { dragDown } from '@/testing/drag';

import { ActionSheet, BottomSheet, ConfirmDialog } from '..';

const onClose = jest.fn();
const noop = () => undefined;

const panels: [string, string, React.JSX.Element][] = [
  [
    'el menú de opciones',
    'Opciones',
    <ActionSheet key="a" visible title="Opciones" options={[]} onClose={onClose} />,
  ],
  [
    'el panel con cabecera',
    'Cabecera',
    <BottomSheet key="b" visible header={<Text>Cabecera</Text>} onClose={onClose}>
      <Text>Contenido</Text>
    </BottomSheet>,
  ],
  [
    'el diálogo de confirmación',
    '¿Seguro?',
    <ConfirmDialog
      key="c"
      visible
      title="¿Seguro?"
      message="Mensaje"
      onConfirm={noop}
      onCancel={onClose}
    />,
  ],
  [
    'el teclado',
    'Peso (kg) · Serie 1',
    <Keypad
      key="d"
      field="weight"
      setLabel="Serie 1"
      previousLabel={null}
      step={2.5}
      onDigit={noop}
      onComma={noop}
      onBackspace={noop}
      onStep={noop}
      onNext={noop}
      onClose={onClose}
    />,
  ],
];

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it.each(panels)('%s se cierra arrastrando hacia abajo', async (_, title, panel) => {
  await render(panel);
  await dragDown(screen.getByText(title), 1000);
  expect(onClose).toHaveBeenCalledTimes(1);
});

it.each(panels)('%s vuelve a su sitio si se arrastra poco', async (_, title, panel) => {
  await render(panel);
  await dragDown(screen.getByText(title), 30);
  expect(onClose).not.toHaveBeenCalled();
});

it('el diálogo no se cierra arrastrando mientras está cargando', async () => {
  await render(
    <ConfirmDialog
      visible
      loading
      title="¿Seguro?"
      message="Mensaje"
      onConfirm={noop}
      onCancel={onClose}
    />,
  );
  await dragDown(screen.getByText('¿Seguro?'), 1000);
  expect(onClose).not.toHaveBeenCalled();
});

import { render, screen } from '@testing-library/react-native';

import { UserAvatar } from '../UserAvatar';

it.each([
  ['@jo', 'J'],
  ['💪 Dani', '💪'],
  ['Ñoño', 'Ñ'],
  ['', '?'],
])('la inicial de "%s" es %s', async (name, initial) => {
  await render(<UserAvatar name={name} />);
  expect(screen.getByText(initial)).toBeOnTheScreen();
});

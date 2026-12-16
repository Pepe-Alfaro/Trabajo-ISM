import { validateEmail, validatePassword, validateUsername } from '../validation';

it.each(['jorge_m', 'a.b', '  carlos  ', 'x'.repeat(30)])('acepta el usuario %p', (value) => {
  expect(validateUsername(value)).toBeNull();
});

it.each(['', '   ', 'jo', 'jorge m', 'josé', 'x'.repeat(31)])('rechaza el usuario %p', (value) => {
  expect(validateUsername(value)).not.toBeNull();
});

it.each(['jorge@uco.es', ' jorge@uco.es '])('acepta el correo %p', (value) => {
  expect(validateEmail(value)).toBeNull();
});

it.each(['', 'jorge', 'jorge@uco', 'a b@uco.es', `${'a'.repeat(250)}@uco.es`])(
  'rechaza el correo %p',
  (value) => {
    expect(validateEmail(value)).not.toBeNull();
  },
);

it('acepta una contraseña con letras y números', () => {
  expect(validatePassword('Sentadilla123')).toBeNull();
});

it.each(['', 'Corta12', 'sinnumeros', '12345678', 'a1'.repeat(65)])(
  'rechaza la contraseña %p',
  (value) => {
    expect(validatePassword(value)).not.toBeNull();
  },
);

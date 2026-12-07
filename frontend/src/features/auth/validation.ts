export const USERNAME_REGEX = /^[a-zA-Z0-9_.]{3,30}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateUsername(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Introduce un nombre de usuario.';
  }
  if (!USERNAME_REGEX.test(trimmed)) {
    return 'Debe tener entre 3 y 30 caracteres (letras, números, _ o .).';
  }
  return null;
}

export function validateEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Introduce un correo electrónico.';
  }
  if (trimmed.length > 255 || !EMAIL_REGEX.test(trimmed)) {
    return 'Introduce un correo electrónico válido.';
  }
  return null;
}

export function validatePassword(value: string): string | null {
  if (!value) {
    return 'Introduce una contraseña.';
  }
  if (value.length < 8 || value.length > 128) {
    return 'La contraseña debe tener entre 8 y 128 caracteres.';
  }
  const hasLetter = /[a-zA-Z]/.test(value);
  const hasDigit = /\d/.test(value);
  if (!hasLetter || !hasDigit) {
    return 'La contraseña necesita al menos una letra y un número.';
  }
  return null;
}

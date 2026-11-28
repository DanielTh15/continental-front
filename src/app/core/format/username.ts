/** Sugiere un usuario a partir del nombre: "María José Pérez" → "maria.perez". */
export function suggestUsername(fullName: string): string {
  const words = fullName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '';
  const name = words.length > 1 ? `${words[0]}.${words[words.length - 1]}` : words[0]!;
  return name.slice(0, 30);
}

export const USERNAME_PATTERN = /^[a-z0-9._-]{3,30}$/;
export const USERNAME_RULE =
  'De 3 a 30 letras sin tildes, números, punto, guion o guion bajo (ej. maria.perez)';

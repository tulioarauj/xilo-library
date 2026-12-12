// Foto de perfil. Fica no Storage do app, em avatars/{uid}/foto.jpg (um arquivo por pessoa).
// Quem entra pelo Google ganha uma cópia da foto do Google no primeiro acesso; depois disso a foto só muda
// pelo perfil (Editar perfil). Assim ela não expira e não depende do Google.
export const PHOTO_MAX = 2000;

/** Foto aceita: endereço https (as regras do Firestore conferem o mesmo). O resto vira ''. */
export const cleanPhoto = p => (typeof p === 'string' && p.length <= PHOTO_MAX && /^https:\/\/[^"'<>\s]+$/.test(p) ? p : '');

/** Foto que ainda aponta para o Google: o app copia para o Storage. */
export const isGooglePhoto = p => typeof p === 'string' && /^https:\/\/(?:[a-z0-9-]+\.)*googleusercontent\.com\//i.test(p);

/** A foto do Google vem com 96 px; pede 512 px, quadrada. */
export const googlePhotoLarge = p => (/=s\d+(?:-c)?$/.test(p) ? p.replace(/=s\d+(?:-c)?$/, '=s512-c') : p);

export const avatarPath = uid => `avatars/${uid}/foto.jpg`;

/** O arquivo é sempre o mesmo; o "v" no link muda a cada troca, para ninguém ver a foto antiga guardada em cache. */
export const withVersion = (url, v) => url + (url.includes('?') ? '&' : '?') + 'v=' + v;

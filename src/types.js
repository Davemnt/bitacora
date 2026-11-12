// Tipos de contenido y los espacios donde viven.

export const TYPE_INFO = {
  journal: { label: 'Entrada de diario', short: 'Diario', icon: 'book', space: 'journal', newLabel: 'Entrada de diario' },
  note: { label: 'Nota de estudio', short: 'Estudio', icon: 'study', space: 'study', newLabel: 'Nota de estudio' },
  meeting: { label: 'Reunión', short: 'Reunión', icon: 'users', space: 'meetings', newLabel: 'Reunión' },
  idea: { label: 'Idea', short: 'Idea', icon: 'idea', space: 'ideas', newLabel: 'Idea' },
  clip: { label: 'Recorte', short: 'Recorte', icon: 'quote-mark', space: 'clips', newLabel: 'Recorte o cita' },
  list: { label: 'Lista', short: 'Lista', icon: 'checklist', space: 'lists', newLabel: 'Lista' },
  link: { label: 'Enlace', short: 'Enlace', icon: 'link', space: 'links', newLabel: 'Enlace' },
  // Nota de una categoría propia; el nombre, icono y color salen de la categoría (ver spaces.js)
  custom: { label: 'Nota de categoría', short: 'Mis categorías', icon: 'folder', space: 'home', newLabel: 'Nota', hidden: true },
  // Cifrada con su propio código; solo se crea y se ve dentro de la sección Privado
  private: { label: 'Entrada de diario personal', short: 'Diario personal', icon: 'lock', space: 'private', newLabel: 'Entrada de diario', hidden: true },
};

/** Tipos que se ofrecen al crear o cambiar el tipo de una nota. */
export const PUBLIC_TYPES = Object.entries(TYPE_INFO).filter(([, info]) => !info.hidden);

export const SPACES = {
  home: { label: 'Inicio', icon: 'home' },
  private: { label: 'Diario personal', icon: 'lock', type: 'private', blurb: 'Tu diario, cifrado con su propio código.' },
  journal: { label: 'Diario sin cifrar', icon: 'book', type: 'journal', blurb: 'Entradas de antes del Diario personal.' },
  study: { label: 'Estudio', icon: 'study', type: 'note', blurb: 'Apuntes organizados por materia.' },
  meetings: { label: 'Reuniones', icon: 'users', type: 'meeting', blurb: 'Apuntes y seguimiento de tus reuniones.' },
  ideas: { label: 'Ideas', icon: 'idea', type: 'idea', blurb: 'Pensamientos sueltos, capturados al vuelo.' },
  clips: { label: 'Recortes', icon: 'quote-mark', type: 'clip', blurb: 'Citas y textos que encontraste por ahí.' },
  lists: { label: 'Listas', icon: 'checklist', type: 'list', blurb: 'Pendientes, lecturas, compras…' },
  links: { label: 'Enlaces', icon: 'link', type: 'link', blurb: 'Páginas guardadas para leer después.' },
};

export function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function normalizeUrl(text) {
  const t = text.trim();
  if (/^https?:\/\/\S+$/i.test(t)) return t;
  if (/^www\.\S+\.\S+$/i.test(t)) return 'https://' + t;
  return '';
}

// Tipos de contenido y los espacios donde viven.

export const TYPE_INFO = {
  journal: { label: 'Entrada de diario', short: 'Diario', icon: 'book', space: 'journal', newLabel: 'Entrada de diario' },
  note: { label: 'Nota de estudio', short: 'Estudio', icon: 'study', space: 'study', newLabel: 'Nota de estudio' },
  idea: { label: 'Idea', short: 'Idea', icon: 'idea', space: 'ideas', newLabel: 'Idea' },
  clip: { label: 'Recorte', short: 'Recorte', icon: 'quote-mark', space: 'clips', newLabel: 'Recorte o cita' },
  list: { label: 'Lista', short: 'Lista', icon: 'checklist', space: 'lists', newLabel: 'Lista' },
  link: { label: 'Enlace', short: 'Enlace', icon: 'link', space: 'links', newLabel: 'Enlace' },
};

export const SPACES = {
  home: { label: 'Inicio', icon: 'home' },
  journal: { label: 'Diario', icon: 'book', type: 'journal', blurb: 'Lo que vives, día a día.' },
  study: { label: 'Estudio', icon: 'study', type: 'note', blurb: 'Apuntes organizados por materia.' },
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

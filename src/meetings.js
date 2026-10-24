// Reuniones: apuntes agrupados por tipo de reunión (p. ej. «Presidencia de estaca») y seguimiento de compromisos.

import * as store from './store.js';
import { row } from './views.js';
import { toast, openMenu, confirmDialog, promptDialog } from './ui.js';
import { icon, esc, fmtShort } from './util.js';

const byDateDesc = (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

/** Compromisos sin hacer de las reuniones dadas, de los más antiguos a los más recientes. */
export function openItems(meetings) {
  return meetings
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((e) => e.items.filter((i) => !i.done && i.text.trim()).map((item) => ({ entry: e, item })));
}

/** Lista de compromisos pendientes con casilla para marcarlos como hechos. */
export function followUp(pairs, { showGroup = true } = {}) {
  return `
    <ul class="follow">
      ${pairs
        .map(({ entry, item }) => {
          const group = showGroup && store.getNotebook(entry.category);
          const meta = [group?.name, fmtShort(entry.date)].filter(Boolean).map(esc).join(' · ');
          return `
            <li class="follow-item">
              <button class="check" data-check="${entry.id}:${item.id}" role="checkbox" aria-checked="false" aria-label="Marcar como hecho">${icon('square')}</button>
              <div class="follow-body">
                <span class="follow-text">${esc(item.text)}</span>
                <a class="follow-meta" href="#/n/${entry.id}">${meta}</a>
              </div>
            </li>`;
        })
        .join('')}
    </ul>`;
}

// ---------- Grupos ----------

export async function newMeetingGroup() {
  const name = await promptDialog({
    title: 'Nuevo grupo de reuniones',
    label: 'Nombre',
    placeholder: 'Ej.: Presidencia de estaca, Consejo de barrio',
    confirmText: 'Crear',
  });
  if (!name) return null;
  const nb = store.saveNotebook({ name, kind: 'meeting' });
  toast(`Grupo "${name}" creado`, 'success');
  return nb;
}

export function meetingGroupMenu(anchor, id, onDeleted) {
  const nb = store.getNotebook(id);
  if (!nb) return;
  const colors = store.NOTEBOOK_COLORS;
  openMenu(anchor, [
    {
      label: 'Renombrar',
      icon: 'pen',
      onSelect: async () => {
        const name = await promptDialog({ title: 'Renombrar grupo', label: 'Nombre', value: nb.name });
        if (name) store.saveNotebook({ ...nb, name });
      },
    },
    { label: 'Cambiar color', icon: 'settings', onSelect: () => store.saveNotebook({ ...nb, color: colors[(colors.indexOf(nb.color) + 1) % colors.length] }) },
    '-',
    {
      label: 'Eliminar grupo',
      icon: 'trash',
      danger: true,
      onSelect: async () => {
        const ok = await confirmDialog({
          title: 'Eliminar grupo',
          message: `Se eliminará "${nb.name}". Sus reuniones se conservan, pero quedarán sin grupo.`,
          confirmText: 'Eliminar',
          danger: true,
        });
        if (ok) {
          await store.deleteNotebook(nb.id);
          onDeleted?.();
        }
      },
    },
  ]);
}

// ---------- Vista ----------

function widget(title, iconName, body, cls = '') {
  return `<section class="widget ${cls}"><div class="widget-head"><h2>${icon(iconName)}${title}</h2></div>${body}</section>`;
}

export function renderMeetings(view, route) {
  const { entries, ready } = store.getState();
  const groups = store.meetingGroups();
  const meetings = entries.filter((e) => e.type === 'meeting').sort(byDateDesc);
  const gid = route.parts[1] || '';
  const group = gid && store.getNotebook(gid);
  const list = gid === 'sin-grupo' ? meetings.filter((e) => !e.category) : group ? meetings.filter((e) => e.category === group.id) : meetings;
  const loose = meetings.filter((e) => !e.category).length;
  const pending = openItems(list);
  const countOf = (id) => meetings.filter((e) => e.category === id).length;
  const newAttrs = group ? `data-new="meeting" data-category="${group.id}"` : 'data-new="meeting"';

  const sideRow = (href, on, lead, label, n) =>
    `<a class="side-row ${on ? 'on' : ''}" href="${href}">${lead}<span class="truncate">${label}</span><span class="count">${n}</span></a>`;
  const groupList = `
    <div class="side-rows">
      ${sideRow('#/meetings', !gid, icon('layers'), 'Todas', meetings.length)}
      ${groups.map((n) => sideRow(`#/meetings/${n.id}`, gid === n.id, `<i class="dot" style="background:${n.color}"></i>`, esc(n.name), countOf(n.id))).join('')}
      ${loose && groups.length ? sideRow('#/meetings/sin-grupo', gid === 'sin-grupo', icon('folder'), 'Sin grupo', loose) : ''}
    </div>
    <button class="btn btn-ghost btn-sm btn-block" data-action="new-meeting-group">${icon('plus')}Nuevo grupo</button>`;

  const chips = `
    <div class="subject-bar narrow-only">
      <a class="subject-chip ${!gid ? 'on' : ''}" href="#/meetings">Todas<span>${meetings.length}</span></a>
      ${groups.map((n) => `<a class="subject-chip ${gid === n.id ? 'on' : ''}" href="#/meetings/${n.id}"><i class="dot" style="background:${n.color}"></i>${esc(n.name)}<span>${countOf(n.id)}</span></a>`).join('')}
      <button class="subject-chip add" data-action="new-meeting-group">${icon('plus')}Grupo</button>
    </div>`;

  const followBody = pending.length
    ? followUp(pending, { showGroup: !group })
    : '<p class="muted small widget-note">Sin compromisos pendientes. Los que anotes en tus reuniones aparecerán aquí hasta marcarlos como hechos.</p>';

  let body;
  if (!ready) body = '<div class="rows"><div class="skeleton"></div><div class="skeleton"></div></div>';
  else if (!groups.length && !meetings.length) {
    body = `
      <div class="empty">
        <div class="empty-ic">${icon('users')}</div>
        <h3>Tus reuniones, en orden</h3>
        <p>Crea un grupo por cada tipo de reunión, por ejemplo «Presidencia de estaca», y lleva ahí tus apuntes y compromisos.</p>
        <button class="btn btn-primary btn-sm" data-action="new-meeting-group">${icon('plus')}Crear un grupo</button>
      </div>`;
  } else if (!list.length) {
    body = `
      <div class="empty">
        <div class="empty-ic">${icon('users')}</div>
        <h3>Sin reuniones todavía</h3>
        <p>${group ? `Anota la primera reunión de ${esc(group.name)}.` : 'Anota tu primera reunión.'}</p>
        <button class="btn btn-primary btn-sm" ${newAttrs}>${icon('plus')}Nueva reunión</button>
      </div>`;
  } else {
    body = `<div class="rows">${list.map((e) => row(e)).join('')}</div>`;
  }

  const title = group ? group.name : gid === 'sin-grupo' ? 'Sin grupo' : 'Reuniones';
  view.innerHTML = `
    <div class="page page-dash">
      <header class="page-head">
        <div class="page-head-main">
          <span class="page-ic t-meeting">${icon('users')}</span>
          <div>
            <h1 class="page-title">${esc(title)}</h1>
            <p class="page-blurb">${list.length} ${list.length === 1 ? 'reunión' : 'reuniones'}${pending.length ? ` · ${pending.length} ${pending.length === 1 ? 'compromiso pendiente' : 'compromisos pendientes'}` : ''}</p>
          </div>
        </div>
        <div class="page-actions">
          ${group ? `<button class="icon-btn" data-group-menu="${group.id}" aria-label="Opciones del grupo">${icon('more')}</button>` : ''}
          <button class="btn btn-primary btn-sm" ${newAttrs}>${icon('plus')}Reunión</button>
        </div>
      </header>
      ${chips}
      <div class="dash">
        <div class="dash-main">
          ${pending.length ? widget('Seguimiento', 'check-square', followBody, 'narrow-only follow-widget') : ''}
          ${body}
        </div>
        <aside class="dash-side wide-only">
          ${widget('Seguimiento', 'check-square', followBody)}
          ${widget('Grupos', 'users', groupList)}
        </aside>
      </div>
    </div>`;
}

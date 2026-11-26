import { configureDownload, requestJson } from './api.js';
import { formatDateTime, formatSize } from './presentation.js';

const byId = id => document.getElementById(id);
const count = byId('file-count');
const refresh = byId('refresh');
const search = byId('session-search');
const filter = byId('session-filter');
const empty = byId('files-empty');
const table = byId('file-table');
const rows = byId('file-rows');
const dialog = byId('session-dialog');
const facts = byId('dialog-facts');
const confirmation = byId('delete-confirmation');
const detailActions = byId('detail-actions');
const deleteButton = byId('open-delete');
const confirmDelete = byId('confirm-delete');
const cancelDelete = byId('cancel-delete');
const restoreButton = byId('restore-session');
const closeDialog = byId('close-dialog');

const stateLabels = {
  receiving: '受信中',
  ready: '復元待ち',
  restoring: '復元中',
  failed: '復元失敗',
  restored: '復元済み',
};
const activeStates = new Set(['receiving', 'ready', 'restoring']);
let sessions = [];
let listRequest = 0;
let selected = null;

function makeButton(label, style) {
  const button = document.createElement('button');
  button.className = `button ${style}`;
  button.type = 'button';
  button.textContent = label;
  return button;
}

function rowFor(entry) {
  const row = document.createElement('tr');
  row.setAttribute('role', 'row');
  const name = document.createElement('strong');
  name.textContent = entry.file?.name ?? `セッション ${entry.session.slice(0, 8)}`;
  row.insertCell().append(name);
  if (entry.file) {
    const context = document.createElement('span');
    context.className = 'mono small';
    context.textContent = `${formatSize(entry.file.size)} · ${entry.session.slice(0, 8)}`;
    row.cells[0].append(context);
  }

  const state = document.createElement('span');
  state.className = 'session-state';
  state.dataset.state = entry.state;
  state.textContent = stateLabels[entry.state];
  const progress = document.createElement('span');
  progress.className = 'mono small';
  progress.textContent = `${entry.receivedCount} / ${entry.total} 枚`;
  const stateCell = row.insertCell();
  stateCell.className = 'file-state';
  stateCell.append(state, progress);

  const time = document.createElement('time');
  time.dateTime = entry.updatedAt;
  time.textContent = formatDateTime(entry.updatedAt);
  const date = row.insertCell();
  date.className = 'file-date';
  date.append(time);

  const actions = document.createElement('div');
  actions.className = 'file-actions';
  if (entry.file) {
    const form = document.createElement('form');
    const download = makeButton('ダウンロード', 'secondary');
    download.type = 'submit';
    form.append(download);
    configureDownload(form, entry.file);
    actions.append(form);
  }
  const details = makeButton('詳細', 'secondary');
  details.setAttribute('aria-label', `${name.textContent}の詳細`);
  details.addEventListener('click', () => openDetails(entry));
  actions.append(details);
  const actionCell = row.insertCell();
  actionCell.className = 'file-action';
  actionCell.append(actions);
  for (const cell of row.cells) cell.setAttribute('role', 'cell');
  return row;
}

function renderList() {
  const keyword = search.value.trim().toLowerCase();
  const matches = sessions.filter(entry => {
    const stateMatches = filter.value === 'all' || filter.value === entry.state ||
      (filter.value === 'active' && activeStates.has(entry.state));
    return stateMatches && (entry.session.includes(keyword) || entry.file?.name.toLowerCase().includes(keyword));
  });
  rows.replaceChildren(...matches.map(rowFor));
  table.hidden = !matches.length;
  count.textContent = matches.length === sessions.length ? `${matches.length} 件` :
    `${matches.length} / ${sessions.length} 件`;
  empty.textContent = matches.length ? '' : sessions.length
    ? '条件に一致するセッションがありません'
    : 'QRを受信するとここにセッションが表示されます';
}

async function load() {
  const request = ++listRequest;
  refresh.disabled = true;
  try {
    const data = await requestJson('/api/sessions');
    if (listRequest !== request) return;
    sessions = data.sessions;
    renderList();
  } catch (error) {
    if (listRequest !== request) return;
    if (!sessions.length) count.textContent = '取得失敗';
    empty.textContent = error.message;
  } finally {
    if (listRequest === request) refresh.disabled = false;
  }
}

function showDetailMessage(text, error = false) {
  const message = byId('detail-message');
  message.textContent = text;
  message.toggleAttribute('data-error', error);
}

function setConfirmation(show) {
  confirmation.hidden = !show;
  detailActions.hidden = show;
  if (show) cancelDelete.focus();
}

function renderDetails(details) {
  byId('dialog-title').textContent = details.file?.name ?? details.session.slice(0, 8);
  byId('detail-id').textContent = details.session;
  byId('detail-state').textContent = stateLabels[details.state];
  byId('detail-progress').textContent = `${details.receivedCount} / ${details.total} 枚`;
  byId('detail-missing').textContent = details.missing.join(', ') || 'なし';
  byId('detail-archive').textContent = formatSize(details.archiveSize);
  byId('detail-created').textContent = formatDateTime(details.createdAt);
  byId('detail-file').textContent = details.file
    ? `${formatSize(details.file.size)} · ${formatDateTime(details.file.savedAt)}` : '未復元';
  facts.hidden = false;
  deleteButton.hidden = false;
  restoreButton.hidden = !['ready', 'failed'].includes(details.state);
  restoreButton.textContent = details.state === 'failed' ? '復元を再試行' : '復元する';
}

function sessionUrl(entry) {
  return `/api/sessions/${entry.session}`;
}

async function readDetails(entry, notice, failed = false) {
  try {
    const details = await requestJson(sessionUrl(entry));
    if (selected !== entry) return;
    renderDetails(details);
    showDetailMessage(notice ?? details.failure?.message ?? '', failed || Boolean(details.failure));
  } catch (error) {
    if (selected !== entry) return;
    facts.hidden = deleteButton.hidden = restoreButton.hidden = true;
    showDetailMessage(error.message, true);
  }
}

function openDetails(entry) {
  selected = { session: entry.session, busy: false };
  byId('dialog-title').textContent = entry.file?.name ?? entry.session.slice(0, 8);
  facts.hidden = deleteButton.hidden = restoreButton.hidden = true;
  setConfirmation(false);
  setBusy(selected, false);
  showDetailMessage('読み込み中');
  dialog.showModal();
  void readDetails(selected);
}

function setBusy(entry, busy) {
  entry.busy = busy;
  if (selected !== entry) return;
  closeDialog.disabled = deleteButton.disabled = restoreButton.disabled = busy;
  cancelDelete.disabled = confirmDelete.disabled = busy;
}

async function restoreSelected() {
  const entry = selected;
  if (!entry || entry.busy) return;
  setBusy(entry, true);
  showDetailMessage('7zを復元しています');
  try {
    await requestJson(`${sessionUrl(entry)}/decode`, { method: 'POST' }, 65_000);
    await readDetails(entry, '復元が完了しました');
  } catch (error) {
    await readDetails(entry, error.message, true);
  } finally {
    setBusy(entry, false);
    void load();
  }
}

async function deleteSelected() {
  const entry = selected;
  if (!entry || entry.busy) return;
  setBusy(entry, true);
  showDetailMessage('削除しています');
  try {
    await requestJson(sessionUrl(entry), { method: 'DELETE' }, 65_000);
    sessions = sessions.filter(item => item.session !== entry.session);
    renderList();
    if (selected === entry) {
      dialog.close();
      refresh.focus();
    }
    void load();
  } catch (error) {
    if (selected === entry) showDetailMessage(error.message, true);
  } finally {
    setBusy(entry, false);
  }
}

refresh.addEventListener('click', load);
search.addEventListener('input', renderList);
filter.addEventListener('change', renderList);
closeDialog.addEventListener('click', () => dialog.close());
dialog.addEventListener('cancel', event => {
  if (selected?.busy) event.preventDefault();
  else if (!confirmation.hidden) {
    event.preventDefault();
    setConfirmation(false);
    deleteButton.focus();
  }
});
dialog.addEventListener('close', () => { selected = null; });
deleteButton.addEventListener('click', () => setConfirmation(true));
cancelDelete.addEventListener('click', () => {
  setConfirmation(false);
  deleteButton.focus();
});
confirmDelete.addEventListener('click', deleteSelected);
restoreButton.addEventListener('click', restoreSelected);
void load();

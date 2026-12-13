import { api, copyToClipboard, element, eventId, token, localDate, clearMessage, showError, statusLabels as labels, setSteps, documentStepState, publishStepState } from './common.js';

let current;
let busy = false;
const descriptions = {
  draft: 'この会議は下書きです。資料を編集できますが、参加者は閲覧できません。',
  published: 'この会議は公開中です。資料を編集するには下書きへ戻してください。',
  closed: 'この会議は終了しています。状態の変更や資料編集はできません。',
  deleting: 'この会議は削除処理中です。もう一度削除を実行してください。',
};
const transitions = { draft: ['published', 'closed'], published: ['draft', 'closed'], closed: [] };
const statusButtons = document.querySelectorAll('[data-status]');
const view = {
  title: element('title'),
  description: element('description'),
  dates: element('dates'),
  status: element('status'),
  statusDescription: element('statusDescription'),
  count: element('count'),
  upload: element('upload'),
  deleteTitle: element('deleteTitle'),
  details: element('details'),
  danger: element('danger'),
  copyMeeting: element('copyMeeting'),
  remove: element('delete'),
  statusHead: element('statusHead'),
};
// 状態ごとの次の一手。主色はこの一つだけに付け、ほかの操作は輪郭だけにする。
// 下書きでは公開、公開中では参加者への案内（URLのコピー）。終了は終端状態のため次の一手はない。
// 資料数は公開の条件にしない（0件でも既存どおり公開できる）。
const nextActions = { draft: '[data-status="published"]', published: '#copyMeeting' };

function updateActions() {
  view.statusDescription.textContent = descriptions[current.status] || '';
  view.upload.classList.toggle('hidden', current.status !== 'draft');
  statusButtons.forEach(button =>
    button.classList.toggle('hidden', !transitions[current.status]?.includes(button.dataset.status)));
  view.statusHead.classList.toggle('hidden', !transitions[current.status]?.length);
  const next = nextActions[current.status];
  view.details.querySelectorAll('.actions .button, .actions button').forEach(button => {
    const primary = !!next && button.matches(next);
    button.classList.toggle('primary', primary);
    button.classList.toggle('secondary', !primary);
  });
  setSteps(2, [null, documentStepState(current), publishStepState(current)]);
}

// 通信中の再クリックで同じ操作が二重に実行されないようにする。
function setBusy(value) {
  busy = value;
  statusButtons.forEach(button => { button.disabled = value; });
  view.remove.disabled = value;
}

async function load() {
  try {
    current = await api(`/api/events/${eventId}/manage`, {}, true);
    view.title.textContent = current.title;
    view.description.textContent = current.description || '（説明なし）';
    view.dates.textContent = `${localDate(current.startsAt)} ～ ${localDate(current.endsAt)}`;
    view.status.textContent = labels[current.status] ?? current.status;
    view.count.textContent = `${current.documents.length}件`;
    view.deleteTitle.textContent = current.title;
    view.upload.href = `/upload.html?event=${encodeURIComponent(eventId ?? '')}&token=${encodeURIComponent(token ?? '')}`;
    updateActions();
    view.details.classList.remove('hidden');
    view.danger.classList.remove('hidden');
  } catch (e) {
    showError(e);
  }
}

statusButtons.forEach(button => button.addEventListener('click', async () => {
  if (busy) return;
  const next = button.dataset.status;
  if (next === 'closed' && !confirm('会議を終了すると、参加者は資料を閲覧できなくなり、再公開できません。\n会議を終了しますか？')) return;
  if (next === 'draft' && !confirm('下書きに戻すと、参加者は資料を閲覧できなくなります。\n下書きに戻しますか？')) return;
  setBusy(true);
  try {
    await api(`/api/events/${eventId}/status/${next}`, { method: 'POST' }, true);
    clearMessage();
    await load();
  } catch (e) {
    showError(e);
    await load();
  } finally {
    setBusy(false);
  }
}));

view.copyMeeting.addEventListener('click', () => copyToClipboard(`${location.origin}/meeting.html?event=${encodeURIComponent(eventId ?? '')}`));

view.remove.addEventListener('click', async () => {
  if (busy || !current) return;
  if (!confirm(`イベント「${current.title}」を削除します。元に戻せません。よろしいですか？`)) return;
  setBusy(true);
  try {
    await api(`/api/events/${eventId}`, { method: 'DELETE' }, true);
    view.details.classList.add('hidden');
    view.danger.classList.add('hidden');
    showError(new Error('このイベントは削除されました。'));
  } catch (e) {
    showError(e);
  } finally {
    setBusy(false);
  }
});

load();

import { api, copyToClipboard, element, clearMessage, showError, setSteps } from './common.js';

const form = element('create');
const submit = form.querySelector('button');
const view = {
  title: element('title'),
  description: element('description'),
  starts: element('starts'),
  ends: element('ends'),
  result: element('result'),
  manageUrl: element('manageUrl'),
  meetingUrl: element('meetingUrl'),
  uploadLink: element('uploadLink'),
  partInfoState: element('partInfoState'),
  partDateState: element('partDateState'),
};
// 送信を一度試みるまでは、未入力を不備として表示しない。
let attempted = false;
let created = false;

function isoDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * 必須欄（会議名・開催日時・終了日時）を、サーバーと同じ条件で検証する。
 * 説明は任意のため数えない。結果は画面の並び順（先頭の不備が先）で返す。
 */
function validate() {
  const title = view.title.value.trim();
  const startsAt = isoDate(view.starts.value);
  const endsAt = isoDate(view.ends.value);
  const fields = [
    { input: view.title, filled: title.length > 0, error: title.length >= 1 && title.length <= 200 ? null : '会議名を1～200文字で入力してください。' },
    { input: view.starts, filled: !!startsAt, error: startsAt ? null : '開催日時を入力してください。' },
    { input: view.ends, filled: !!endsAt, error: endsAt ? null : '終了日時を入力してください。' },
  ];
  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) fields[2].error = '終了日時は開催日時より後にしてください。';
  return fields;
}

function partState(fields) {
  const remaining = fields.filter(x => x.error).length;
  if (!remaining) return '入力済み';
  const needsCheck = fields.some(x => x.error && x.filled);
  return `${needsCheck ? '要確認　' : ''}残り${remaining}項目`;
}

function render() {
  const fields = validate();
  const info = fields.slice(0, 1);
  const dates = fields.slice(1);
  [[view.partInfoState, info], [view.partDateState, dates]].forEach(([target, part]) => {
    target.textContent = partState(part);
    const failed = part.filter(x => x.error);
    target.dataset.state = !failed.length ? 'ok' : attempted || failed.some(x => x.filled) ? 'check' : 'todo';
  });
  fields.forEach(({ input, error }) => {
    const message = element(`${input.id}Error`);
    const show = !!error && attempted;
    if (show) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    message.hidden = !show;
    message.textContent = show ? error : '';
  });
  if (!created) {
    const remaining = fields.filter(x => x.error).length;
    setSteps(0, [remaining ? `残り${remaining}項目` : '入力済み']);
  }
  return fields;
}

[view.title, view.starts, view.ends].forEach(input => input.addEventListener('input', render));

form.addEventListener('submit', async event => {
  event.preventDefault();
  attempted = true;
  const fields = render();
  const first = fields.find(x => x.error);
  if (first) {
    // 先頭の不備へ戻す。理由は各欄の直下に表示し、aria-describedbyで関連付けている。
    clearMessage();
    first.input.focus();
    return;
  }
  const startsAt = isoDate(view.starts.value);
  const endsAt = isoDate(view.ends.value);
  // 送信中の再クリックで会議が二重に作成されないようにする。
  submit.disabled = true;
  try {
    const data = await api('/api/events', {
      method: 'POST',
      body: JSON.stringify({
        title: view.title.value,
        description: view.description.value,
        startsAt,
        endsAt,
      }),
    });
    const manage = new URL('/manage.html', location.origin);
    manage.searchParams.set('event', data.event.id);
    manage.searchParams.set('token', data.managementToken);
    const meeting = new URL('/meeting.html', location.origin);
    meeting.searchParams.set('event', data.event.id);
    view.manageUrl.textContent = manage.href;
    view.meetingUrl.textContent = meeting.href;
    view.uploadLink.href = `/upload.html?${manage.searchParams}`;
    clearMessage();
    created = true;
    // 作成後の次の一手は資料登録。作成ボタンは補助操作の見た目に戻す。
    submit.classList.replace('primary', 'secondary');
    setSteps(1, ['作成済み', '登録へ進む', null]);
    view.result.classList.remove('hidden');
    const heading = view.result.querySelector('h2');
    heading.tabIndex = -1;
    heading.focus();
  } catch (e) {
    showError(e);
  } finally {
    submit.disabled = false;
  }
});

document.querySelectorAll('[data-copy]').forEach(button =>
  button.addEventListener('click', () => copyToClipboard(element(button.dataset.copy).textContent)));

render();

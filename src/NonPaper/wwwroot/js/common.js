export const query = new URLSearchParams(location.search);
export const eventId = query.get('event');
export const token = query.get('token');

/**
 * id属性から要素を取得する。
 * idと同名のグローバル変数（window.status など）を暗黙に参照すると、
 * 既存のwindowプロパティが優先されて要素を取得できないため、必ずこの関数を使う。
 */
export function element(id) {
  const found = document.getElementById(id);
  if (!found) throw new Error(`画面を初期化できませんでした（要素 ${id} がありません）。`);
  return found;
}

function messageElement() {
  return document.getElementById('message');
}

function show(target, className, text) {
  if (!target) return;
  target.className = className;
  target.textContent = text;
}

export function showError(error, target = messageElement()) {
  show(target, 'error', error?.message || '処理中にエラーが発生しました。');
}

function showNotice(text, target = messageElement()) {
  show(target, 'success', text);
}

export function clearMessage(target = messageElement()) {
  show(target, 'hidden', '');
}

export async function api(url, options = {}, authorized = false) {
  const headers = new Headers(options.headers || {});
  if (authorized) headers.set('Authorization', `Bearer ${token || ''}`);
  if (options.method && options.method !== 'GET') headers.set('X-NonPaper-Request', '1');
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  let response;
  try {
    response = await fetch(url, { ...options, headers, cache: 'no-store' });
  } catch {
    throw new Error('サーバーへ接続できませんでした。ネットワークを確認してください。');
  }
  if (!response.ok) {
    let body;
    try { body = await response.json(); } catch { body = {}; }
    throw new Error(body.message || '処理に失敗しました。');
  }
  return response.status === 204 ? null : response.json();
}

async function copy(text) {
  // 庁内のHTTP接続ではClipboard APIを利用できない（安全なコンテキストではない）ため、
  // 利用できない場合はテキスト選択とexecCommandで代替する。
  try {
    if (window.isSecureContext && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { }
  const area = document.createElement('textarea');
  area.value = text;
  area.readOnly = true;
  area.style.position = 'fixed';
  area.style.top = '-1000px';
  document.body.append(area);
  area.select();
  let copied = false;
  try { copied = document.execCommand('copy'); } catch { copied = false; }
  area.remove();
  return copied;
}

export async function copyToClipboard(text) {
  if (await copy(text)) showNotice('URLをコピーしました。');
  else showError(new Error('コピーできませんでした。URLを選択して手動でコピーしてください。'));
}

export function localDate(value) { return new Date(value).toLocaleString('ja-JP'); }

export const statusLabels = { draft: '下書き', published: '公開中', closed: '終了', deleting: '削除中' };

/**
 * 主催者画面の工程索引（.steps）を更新する。
 * 現在の工程だけに aria-current="step" を付け、各工程の状態を文字で示す。
 * states は工程順の文字列配列で、null の要素は既存の表示を残す。
 */
export function setSteps(current, states = []) {
  document.querySelectorAll('.steps li').forEach((item, index) => {
    if (index === current) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
    item.classList.toggle('done', index < current);
    const state = item.querySelector('.step-state');
    if (state && states[index] != null) state.textContent = states[index];
  });
}

/** 資料の工程（2）の状態を、既存の状態と件数から表す。件数は公開の条件にしない。 */
export function documentStepState(eventData) {
  const count = eventData.documents.length;
  return eventData.status === 'draft' ? `登録 ${count}件` : `登録 ${count}件（変更は下書き時のみ）`;
}

/** 公開の工程（3）の状態を、既存の状態から表す。 */
export function publishStepState(eventData) {
  if (eventData.status === 'closed') return '終了（再公開不可）';
  return statusLabels[eventData.status] ?? eventData.status;
}

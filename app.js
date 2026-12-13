import {
  APPS, newData, addSlip, removeLastSlip, currentStreakMs, bestStreakMs,
  countByApp, splitDuration, parseBackup,
} from './logic.js';

const KEY = 'scroll-free';
const $ = (id) => document.getElementById(id);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

let data = load();
let undoTimer;

function load() {
  const saved = localStorage.getItem(KEY);
  if (saved !== null) {
    try {
      return parseBackup(saved);
    } catch {
      // Keep the unreadable copy so it isn't lost when we start over.
      localStorage.setItem(`${KEY}-unreadable`, saved);
      say("Your saved record couldn't be read, so the count started again. Restore a backup if you have one.");
    }
  }
  const fresh = newData(new Date());
  localStorage.setItem(KEY, JSON.stringify(fresh));
  return fresh;
}

function save(next) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    say("Couldn't save on this phone. Free up some space and try again.");
    return false;
  }
  data = next;
  render();
  return true;
}

function say(message) {
  $('notice').textContent = message;
}

function item(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function renderStreak() {
  const now = new Date();
  const current = splitDuration(currentStreakMs(data, now));
  const best = splitDuration(bestStreakMs(data, now));
  $('days').textContent = current.days;
  $('days-word').textContent = current.days === 1 ? 'day' : 'days';
  $('clock').textContent = `${plural(current.hours, 'hour')} ${current.minutes} min ${current.seconds} sec`;
  $('best').textContent = `Best: ${best.days ? plural(best.days, 'day') : `${best.hours} h ${best.minutes} min`}`;
}

function renderHistory() {
  const counts = countByApp(data);
  $('counts').replaceChildren(
    ...Object.entries(APPS).flatMap(([key, name]) => [item('dt', name), item('dd', counts[key])]),
  );
  // The year is only shown for slips from an earlier year.
  const when = (date) => date.toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  });
  $('slips').replaceChildren(
    ...data.slips.toReversed().map((slip) => {
      const row = document.createElement('li');
      row.append(item('span', APPS[slip.app]), item('span', when(new Date(slip.at))));
      return row;
    }),
  );
  if (!data.slips.length) $('slips').replaceChildren(item('li', 'No slips yet.'));
}

function render() {
  renderStreak();
  renderHistory();
}

function showPicker(open) {
  $('picker').hidden = !open;
  $('slip').hidden = open;
}

function hideUndo() {
  clearTimeout(undoTimer);
  $('undo').hidden = true;
}

$('slip').addEventListener('click', () => {
  hideUndo();
  say('');
  showPicker(true);
});

$('cancel').addEventListener('click', () => showPicker(false));

$('picker').addEventListener('click', (event) => {
  const app = event.target.dataset.app;
  if (!app) return;
  showPicker(false);
  if (!save(addSlip(data, app, new Date()))) return;
  say('Logged. The count starts again now.');
  $('undo').hidden = false;
  undoTimer = setTimeout(() => {
    hideUndo();
    say('');
  }, 10_000);
});

$('undo').addEventListener('click', () => {
  hideUndo();
  if (save(removeLastSlip(data))) say('Undone.');
});

$('save').addEventListener('click', async () => {
  const name = `scroll-free-backup-${new Date().toLocaleDateString('en-CA')}.json`;
  const file = new File([JSON.stringify(data, null, 2)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return; // closed the share sheet
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

$('restore').addEventListener('click', () => $('file').click());

$('file').addEventListener('change', async () => {
  const [file] = $('file').files;
  $('file').value = '';
  if (!file) return;
  let restored;
  try {
    restored = parseBackup(await file.text());
  } catch (error) {
    alert(error.message);
    return;
  }
  const question = `Replace your current record (${plural(data.slips.length, 'slip')}) `
    + `with this backup (${plural(restored.slips.length, 'slip')})?`;
  if (!confirm(question)) return;
  hideUndo();
  showPicker(false);
  if (save(restored)) alert('Backup restored.');
});

render();
setInterval(renderStreak, 1000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) renderStreak();
});

// Ask the phone not to clear the record when space runs low.
navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js');

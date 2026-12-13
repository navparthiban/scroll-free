import {
  APPS, REASONS, newData, addSlip, removeSlip, removeLastSlip, setLastReason,
  countByApp, countByReason, parseBackup, monthDays, backupDue,
} from './logic.js';
import {
  $, plural, item, when, deleteButton, showStreak,
} from './ui.js';
import { isLocked } from './vault.js';
import { SECOND_KEY } from './second.js';

const KEY = 'scroll-free';
const BACKUP_KEY = `${KEY}-backup-at`;

let data = load();
let undoTimer;
let monthsBack = 0;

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

function renderStreak() {
  showStreak('', data);
}

function renderHistory() {
  const counts = countByApp(data);
  const table = (names, totals) => Object.entries(names)
    .flatMap(([key, name]) => [item('dt', name), item('dd', totals[key])]);
  $('counts').replaceChildren(...table(APPS, counts));
  const reasons = countByReason(data);
  $('reasons').replaceChildren(...table(REASONS, reasons));
  $('reasons-block').hidden = Object.values(reasons).every((n) => n === 0);
  $('slips').replaceChildren(
    ...data.slips.map((slip, index) => {
      const row = document.createElement('li');
      const name = item('span', APPS[slip.app]);
      const date = when(new Date(slip.at));
      name.append(item('small', slip.why ? `${date}, ${REASONS[slip.why]}` : date));
      const remove = deleteButton(`Delete ${APPS[slip.app]} slip, ${date}`, () => {
        if (!confirm(`Delete this slip?\n${APPS[slip.app]}, ${date}`)) return;
        closeSteps();
        if (save(removeSlip(data, index))) say('Slip deleted.');
      });
      row.append(name, remove);
      return row;
    }).reverse(),
  );
  if (!data.slips.length) $('slips').replaceChildren(item('li', 'No slips yet.'));
}

function renderCalendar() {
  const now = new Date();
  const shown = new Date(now.getFullYear(), now.getMonth() - monthsBack, 1);
  const { blanks, days } = monthDays(data, shown.getFullYear(), shown.getMonth(), now);
  $('month-name').textContent = shown.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  $('days-grid').replaceChildren(
    ...Array.from({ length: blanks }, () => item('li', '')),
    ...days.map(({
      day, slipped, tracked, today,
    }) => {
      const box = item('li', day);
      box.classList.toggle('slipped', slipped);
      box.classList.toggle('outside', !tracked && !slipped);
      box.classList.toggle('today', today);
      if (slipped) box.setAttribute('aria-label', `${day}, slipped`);
      return box;
    }),
  );
  const start = new Date(data.startedAt);
  const oldest = (now.getFullYear() - start.getFullYear()) * 12 + now.getMonth() - start.getMonth();
  $('prev').disabled = monthsBack >= oldest;
  $('next-month').disabled = monthsBack === 0;
}

function renderReminder() {
  $('remind').hidden = !backupDue(localStorage.getItem(BACKUP_KEY), data.startedAt, new Date());
}

function backedUp() {
  localStorage.setItem(BACKUP_KEY, new Date().toISOString());
  renderReminder();
}

function render() {
  renderStreak();
  renderHistory();
  renderCalendar();
  renderReminder();
}

$('prev').addEventListener('click', () => {
  monthsBack += 1;
  renderCalendar();
});

$('next-month').addEventListener('click', () => {
  monthsBack -= 1;
  renderCalendar();
});

$('remind').addEventListener('click', () => $('save').click());

// Shows one step of logging a slip: 'picker', 'why', or none.
function showStep(step) {
  $('picker').hidden = step !== 'picker';
  $('why').hidden = step !== 'why';
  $('slip').hidden = Boolean(step);
}

function hideUndo() {
  clearTimeout(undoTimer);
  $('undo').hidden = true;
}

// Used when the record changes some other way, so Undo and "Why?" can't hit the wrong slip.
function closeSteps() {
  showStep(null);
  hideUndo();
  say('');
}

function finishLogging() {
  showStep(null);
  say('Logged. The count starts again now.');
  $('undo').hidden = false;
  undoTimer = setTimeout(() => {
    hideUndo();
    say('');
  }, 10_000);
}

$('slip').addEventListener('click', () => {
  closeSteps();
  showStep('picker');
});

$('cancel').addEventListener('click', () => showStep(null));

$('picker').addEventListener('click', (event) => {
  const app = event.target.dataset.app;
  if (!app) return;
  // Saved right away, so the slip is kept even if the app is closed before "Why?".
  if (!save(addSlip(data, app, new Date()))) return showStep(null);
  showStep('why');
});

$('why').addEventListener('click', (event) => {
  const { why } = event.target.dataset;
  if (why && save(setLastReason(data, why))) finishLogging();
});

$('skip').addEventListener('click', finishLogging);

$('undo').addEventListener('click', () => {
  hideUndo();
  if (save(removeLastSlip(data))) say('Undone.');
});

$('save').addEventListener('click', async () => {
  const name = `scroll-free-backup-${new Date().toLocaleDateString('en-CA')}.json`;
  // The second record goes into the file still locked.
  const locked = JSON.parse(localStorage.getItem(SECOND_KEY) ?? 'null');
  const backup = locked ? { ...data, locked } : data;
  const file = new File([JSON.stringify(backup, null, 2)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      backedUp();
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
  backedUp();
});

$('restore').addEventListener('click', () => $('file').click());

$('file').addEventListener('change', async () => {
  const [file] = $('file').files;
  $('file').value = '';
  if (!file) return;
  let restored;
  let locked;
  try {
    const text = await file.text();
    restored = parseBackup(text);
    ({ locked } = JSON.parse(text));
  } catch (error) {
    alert(error.message);
    return;
  }
  const question = `Replace your current record (${plural(data.slips.length, 'slip')}) `
    + `with this backup (${plural(restored.slips.length, 'slip')})?`;
  if (!confirm(question)) return;
  closeSteps();
  if (!save(restored)) return;
  if (isLocked(locked)) localStorage.setItem(SECOND_KEY, JSON.stringify(locked));
  backedUp();
  alert('Backup restored.');
});

render();
setInterval(renderStreak, 1000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) render(); // the day may have changed
});

// Ask the phone not to clear the record when space runs low.
navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js');

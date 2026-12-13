// The second counter, behind a passcode.
import {
  REASONS, newData, addSlip, removeSlip, setLastReason, parseBackup,
} from './logic.js';
import { createLock, openLock, isLocked } from './vault.js';
import {
  $, item, when, deleteButton, showStreak,
} from './ui.js';

export const SECOND_KEY = 'scroll-free-2';

let lock;
let data;
let visit = 0; // goes up on every screen change, so slow work from an old screen is ignored
let saving = Promise.resolve();

function stored() {
  try {
    const box = JSON.parse(localStorage.getItem(SECOND_KEY));
    return isLocked(box) ? box : null;
  } catch {
    return null;
  }
}

function show(screen) {
  for (const id of ['home', 'gate', 'second']) $(id).hidden = id !== screen;
  $('next').hidden = screen !== 'home';
  scrollTo(0, 0);
}

function lockUp() {
  visit += 1;
  lock = undefined;
  data = undefined;
  $('b-slips').replaceChildren();
  $('b-history').open = false;
  $('pass-form').reset();
  show('home');
}

function openGate() {
  lockUp();
  const isNew = !stored();
  $('gate-title').textContent = isNew ? 'Create a passcode' : 'Enter passcode';
  $('again-row').hidden = !isNew;
  $('forgot').hidden = isNew;
  $('gate-help').textContent = isNew ? "At least 4 characters. It can't be recovered if you forget it." : '';
  show('gate');
  $('pass').focus();
}

function save(next) {
  const using = lock;
  data = next;
  render();
  saving = saving
    .then(async () => localStorage.setItem(SECOND_KEY, JSON.stringify(await using.seal(next))))
    .catch(() => alert("Couldn't save on this phone. Free up some space and try again."));
}

function showWhy(open) {
  $('b-why').hidden = !open;
  $('b-slip').hidden = open;
}

function render() {
  showStreak('b-', data);
  $('b-slips').replaceChildren(
    ...data.slips.map((slip, index) => {
      const date = when(new Date(slip.at));
      const row = document.createElement('li');
      const text = item('span', date);
      if (slip.why) text.append(item('small', REASONS[slip.why]));
      row.append(text, deleteButton(`Delete slip, ${date}`, () => {
        if (confirm(`Delete this slip?\n${date}`)) save(removeSlip(data, index));
      }));
      return row;
    }).reverse(),
  );
  if (!data.slips.length) $('b-slips').replaceChildren(item('li', 'No slips yet.'));
}

function logSlip(why) {
  const next = addSlip(data, 'other', new Date());
  save(why ? setLastReason(next, why) : next);
  showWhy(false);
}

$('next').addEventListener('click', openGate);
for (const button of document.querySelectorAll('[data-back]')) button.addEventListener('click', lockUp);

$('pass-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const passcode = $('pass').value;
  const box = stored();
  if (!box && passcode.length < 4) {
    $('gate-help').textContent = 'Use at least 4 characters.';
    return;
  }
  if (!box && passcode !== $('again').value) {
    $('gate-help').textContent = "Those don't match. Try again.";
    return;
  }
  const mine = visit;
  $('gate-help').textContent = 'One moment…';
  let opened;
  try {
    if (box) {
      const result = await openLock(box, passcode);
      opened = { lock: result.lock, data: parseBackup(JSON.stringify(result.data)) };
    } else {
      opened = { lock: await createLock(passcode), data: newData(new Date()) };
    }
  } catch {
    if (mine === visit) $('gate-help').textContent = 'Wrong passcode.';
    return;
  }
  if (mine !== visit) return; // left the screen while it was opening
  $('pass-form').reset();
  ({ lock } = opened);
  if (box) {
    data = opened.data;
    render();
  } else {
    save(opened.data);
  }
  showWhy(false);
  show('second');
});

$('forgot').addEventListener('click', () => {
  if (!confirm('Start over? This erases the locked record for good.')) return;
  localStorage.removeItem(SECOND_KEY);
  openGate();
});

$('b-slip').addEventListener('click', () => showWhy(true));
$('b-cancel').addEventListener('click', () => showWhy(false));
$('b-skip').addEventListener('click', () => logSlip());
$('b-why').addEventListener('click', (event) => {
  const { why } = event.target.dataset;
  if (why) logSlip(why);
});

setInterval(() => {
  if (data) showStreak('b-', data);
}, 1000);

// Lock again as soon as the app is left.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) lockUp();
});

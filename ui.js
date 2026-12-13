// Small screen helpers shared by both counters.
import { currentStreakMs, bestStreakMs, splitDuration } from './logic.js';

export const $ = (id) => document.getElementById(id);
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function item(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

// The year is only shown for slips from an earlier year.
export const when = (date) => date.toLocaleString(undefined, {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
});

export function deleteButton(label, onTap) {
  const button = item('button', '\u00d7');
  button.type = 'button';
  button.className = 'delete';
  button.setAttribute('aria-label', label);
  button.addEventListener('click', onTap);
  return button;
}

// prefix picks which counter's elements to fill in.
export function showStreak(prefix, data) {
  const now = new Date();
  const current = splitDuration(currentStreakMs(data, now));
  const best = splitDuration(bestStreakMs(data, now));
  $(`${prefix}days`).textContent = current.days;
  $(`${prefix}days-word`).textContent = current.days === 1 ? 'day' : 'days';
  $(`${prefix}clock`).textContent = `${plural(current.hours, 'hour')} ${current.minutes} min ${current.seconds} sec`;
  $(`${prefix}best`).textContent = `Best: ${best.days ? plural(best.days, 'day') : `${best.hours} h ${best.minutes} min`}`;
}

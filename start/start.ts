import type { Main } from '../src/lib/assess';
import { fill, formatDate } from '../src/lib/i18n';
import { type Company, NoAccess, type Reading, SignedOut, addDuties, companies, read } from '../src/lib/probo';
import { type Step, dueDay, nextStep, summarize } from '../src/lib/progress';

const $ = <T extends HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s)!;
const $$ = <T extends HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];
const data = JSON.parse($('#data').textContent!);

// The only two things this page remembers, and only in this browser. When the
// browser allows no storage, they last for this visit.
const visit = new Map<string, string>();
const recall = (key: 'result' | 'connected') => {
  try {
    return visit.get(key) ?? localStorage.getItem(key);
  } catch {
    return null;
  }
};
const keep = (key: 'result' | 'connected', value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    visit.set(key, value);
  }
};
const stored = (): Record<string, Main> => {
  try {
    return JSON.parse(recall('result') ?? '{}') ?? {};
  } catch {
    return {};
  }
};
const resultOf = (id: string): Main | null => (stored()[id]! in data.messages ? stored()[id]! : null);
const connected = () => recall('connected') === 'yes';

let company: Company | undefined;
let reading: Reading | undefined;
/** A step the person opened again. It stays open until its button is pressed. */
let opened: Step | undefined;
/** The step that the page shows now. */
let shown: Step | undefined;
let turn = 0;
let busy = false;

const view = (name: string) => $$('[data-view]').forEach((e) => (e.hidden = e.dataset.view !== name));
/** Older Safari does not have checkVisibility. */
const visible = (e: Element) => e.getClientRects().length > 0;
/** Moves the focus to the heading of the part that is shown. */
const focusHeading = () => $$('[data-view] h2[tabindex]').find(visible)?.focus();
/** Changes the page. When that hides the element with the focus, the focus goes to what replaced it. */
function change(what: () => void, focus: boolean) {
  const before = document.activeElement;
  what();
  if (focus || (before && before !== document.body && !visible(before))) focusHeading();
}
const show = (key: string, on: boolean) => $$(`[data-${key}]`).forEach((e) => (e.hidden = !on));

/** Puts the page in line with what was last read. */
function draw() {
  const id = company!.id;
  const figures = summarize(reading!, new Date());
  const result = resultOf(id);
  const step = opened ?? nextStep({ result, connected: connected(), figures });
  $$('[data-step]').forEach((e) => (e.hidden = e.dataset.step !== step));
  if (step !== shown) clearCopy();
  shown = step;

  const { urgent, tasks } = figures;
  $$('[data-when]').forEach((e) => (e.hidden = (e.dataset.when === 'open') !== Boolean(urgent)));
  if (urgent) {
    const late = tasks.late > 0; // The most urgent task is the late one, if there is any.
    const day = dueDay(urgent);
    const date = day && formatDate(day, data.lang);
    $('[data-task]').textContent = urgent.name;
    $('[data-due]').textContent = date ? fill(late ? data.late : data.due, { date }) : data.noDate;
    $('[data-due]').className = late ? 'late' : '';
  }
  const values = {
    company: figures.described ? data.yes : data.no,
    duties: figures.duties ?? data.no,
    linked: figures.dutiesLinked,
    tasksDone: tasks.done, tasksOpen: tasks.open, tasksLate: tasks.late,
    drafts: figures.drafts,
  };
  for (const [key, value] of Object.entries(values)) $(`[data-figure="${key}"]`).textContent = String(value);
  $$<HTMLAnchorElement>('[data-to]').forEach((a) => (a.href = `/organizations/${encodeURIComponent(id)}${a.dataset.to && `/${a.dataset.to}`}`));
  show('explain', connected() || figures.described);
  show('change', Boolean(result) && step !== 'result');
  show('reconnect', ['context', 'plan', 'work'].includes(step));
  show('cancel', opened === 'result');
  $('[data-company]').textContent = company!.name;
  view('ready');
}
const render = (focus = false) => change(draw, focus);

/** Reads Probo again. Old figures stay only while the new ones are on their way. */
async function refresh(focus = false) {
  const mine = ++turn;
  busy = true;
  try {
    const list = await companies();
    const joined = list.filter((c) => c.joined);
    const wanted = new URLSearchParams(location.search).get('company');
    const chosen = joined.find((c) => c.id === wanted) ?? (joined.length === 1 ? joined[0] : undefined);
    const next = chosen && (await read(chosen.id, data.frameworks));
    if (mine !== turn) return;
    company = chosen;
    reading = next;
    if (chosen) return render(focus);
    change(() => {
      forget();
      if (joined.length) return choose(joined);
      view(list.length ? 'invited' : 'noCompany');
    }, focus);
  } catch (e) {
    if (mine !== turn) return;
    change(() => {
      forget();
      view(e instanceof SignedOut ? 'signedOut' : e instanceof NoAccess ? 'noAccess' : 'failed');
    }, focus);
  } finally {
    if (mine === turn) busy = false;
  }
}
function forget() {
  company = reading = shown = undefined;
  $('[data-company]').textContent = '';
  clearCopy();
}
function clearCopy() {
  $('[data-status]').textContent = '';
  $('[data-box]').hidden = true;
}
function choose(list: Company[]) {
  $('[data-companies]').replaceChildren(
    ...list.map((c) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `?company=${encodeURIComponent(c.id)}`;
      a.textContent = c.name;
      li.append(a);
      return li;
    }),
  );
  view('choose');
}

async function copyText(text: string) {
  const status = $('[data-status]');
  const box = $<HTMLTextAreaElement>('[data-box]');
  status.textContent = ''; // So that a second copy is announced too.
  try {
    await navigator.clipboard.writeText(text);
    box.hidden = true;
    status.textContent = status.dataset.copied!;
  } catch {
    box.value = text;
    box.hidden = false;
    status.textContent = status.dataset.refused!;
    box.focus();
    box.select();
  }
}
const address = `${location.origin}/api/mcp/v1`;
const texts: Record<string, () => string> = {
  address: () => address,
  followUp: () => data.followUp,
  // The duties can be in Probo in the other language, so the message uses their name there.
  message: () => {
    const text: string = data.messages[resultOf(company!.id)!];
    return reading!.framework ? text.replace(data.ownFramework, () => reading!.framework!) : text;
  },
};

$('[data-address]').textContent = address;
$<HTMLAnchorElement>('[data-signin]').href = `/auth/login?continue=${encodeURIComponent(location.href)}`;
$<HTMLAnchorElement>('a.lang').search = location.search;
$$('[data-copy]').forEach((b) => b.addEventListener('click', () => copyText(texts[b.dataset.copy!]!())));
$('[data-again]').addEventListener('click', () => refresh(true));
$('[data-connected]').addEventListener('click', () => {
  keep('connected', 'yes');
  opened = undefined;
  refresh(true);
});
const reopen = (step: Step) => () => {
  opened = step;
  render(true);
};
$('[data-change]').addEventListener('click', reopen('result'));
$('[data-cancel]').addEventListener('click', () => {
  $<HTMLFormElement>('[data-step="result"]').reset();
  $('[data-step="result"] .error').textContent = '';
  opened = undefined;
  render(true);
});
$('[data-reconnect]').addEventListener('click', reopen('connect'));
$('[data-step="result"]').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  const result = new FormData(form).get('result') as Main | null;
  const error = $('.error', form);
  error.textContent = result ? '' : error.dataset.text!;
  if (!result) return;
  keep('result', JSON.stringify({ ...stored(), [company!.id]: result }));
  opened = undefined;
  render(true);
});
$('[data-add]').addEventListener('click', async (e) => {
  const button = e.target as HTMLButtonElement;
  const label = button.textContent;
  const error = $('[data-step="duties"] .error');
  const file = $('[data-file]');
  button.disabled = true;
  button.textContent = button.dataset.working!;
  error.textContent = '';
  file.hidden = true;
  try {
    const file = await fetch(`/start/duties/${data.lang}.json`);
    if (!file.ok) throw new Error('The file of duties is missing');
    await addDuties(company!.id, await file.blob(), data.frameworks);
    await refresh(true);
  } catch (problem) {
    if (problem instanceof SignedOut) await refresh(true);
    else {
      error.textContent = problem instanceof NoAccess ? error.dataset.noAccess! : error.dataset.text!;
      file.hidden = problem instanceof NoAccess;
    }
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
});
// People go to Claude or to Probo and come back, so the figures are read again.
// Browsers report a return in two ways, and one reading is enough.
const returned = () => {
  if (!busy) refresh();
};
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') returned();
});
// With two windows side by side the page never becomes hidden.
window.addEventListener('focus', returned);

view('loading');
refresh();

import {
  addHistory, categories, currentTopic, editableOption, emptySession, loadSession, markTopic,
  profileChanged, questions, reconcileSteps, requestCareerEvidence, sessionKey, starterReplies, topics, uid,
} from './session.js';
import { experienceDetail, experiences, interview, memory, missing, roadmapDetail, roadmaps, shell } from './view.js';

const app = document.querySelector('#app');
let storage;
try { storage = window.sessionStorage; } catch { /* Private or restricted browser. */ }
let state = loadSession(storage);
let controller = null;
const ui = {
  mode: '', busy: '', error: '', notice: '', editor: null, search: '', answerDraft: '',
  storageWarning: !storage,
};

const route = () => location.hash.slice(2).split('/');
const go = path => { location.hash = '#/' + path; };
const findOption = id => state.options.find(option => option.id === id);
const findPlan = id => state.roadmaps.find(plan => plan.id === id);
const currentPlan = () => findPlan(route()[1]);
const canGenerate = () => state.reviewed && state.addressed.length === topics.length && state.entries.length > 0;
function save() {
  try { storage?.setItem(sessionKey, JSON.stringify(state)); }
  catch { ui.storageWarning = true; }
}

function persistAndRender(notice = '') {
  ui.error = '';
  ui.notice = notice;
  save();
  render();
}

function filterExperiences() {
  let count = 0;
  for (const row of app.querySelectorAll('[data-experience]')) {
    row.hidden = !row.dataset.search.includes(ui.search.trim().toLowerCase());
    if (!row.hidden) count += 1;
  }
  const hint = app.querySelector('#no-results');
  if (hint) hint.hidden = !state.entries.length || count > 0;
}

function focusContent() {
  const source = route()[1] === 'message' && document.getElementById('message-' + route()[2]);
  if (source) {
    source.focus();
    source.scrollIntoView({ block: 'center' });
  } else {
    app.querySelector('h1')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }
}

function render({ focus = false, selector = '' } = {}) {
  const [page, id] = route();
  let active = 'interview';
  let content;
  if (page === 'experiences') {
    active = 'experiences';
    const entry = state.entries.find(item => item.id === id);
    content = id ? entry ? experienceDetail(entry, ui) : missing(ui) : experiences(state, ui);
  } else if (page === 'memory') {
    active = 'experiences';
    content = memory(state, ui);
  } else if (page === 'roadmaps') {
    active = 'roadmaps';
    const plan = findPlan(id);
    content = id ? plan ? roadmapDetail(plan, state, ui) : missing(ui) : roadmaps(state, ui);
  } else {
    content = interview(state, ui);
  }
  app.innerHTML = shell(content, active, ui);
  filterExperiences();
  if (selector) app.querySelector(selector)?.focus();
  else if (focus) focusContent();
}

async function call(name, payload, pendingText, onSuccess) {
  if (controller) return;
  const active = new AbortController();
  controller = active;
  ui.busy = pendingText;
  ui.error = '';
  ui.notice = '';
  render();
  const initialPage = location.hash;
  try {
    const response = await fetch('/api/' + name, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), signal: active.signal,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Please try again.');
    if (active.signal.aborted) return;
    onSuccess(data, location.hash === initialPage);
    save();
  } catch (error) {
    if (active.signal.aborted) return;
    ui.error = error instanceof TypeError
      ? 'Career Mentor could not reach the server. Your work is still here. Please try again.'
      : error.message;
  } finally {
    if (controller === active) {
      controller = null;
      ui.busy = '';
      let selector = '';
      if (location.hash === initialPage) {
        if (name === 'interview') selector = ui.error ? '[data-action="retry-answer"]' :
          currentTopic(state) ? '#answer' : '.handoff a';
        else if (name === 'options') selector = ui.error ? '[data-action="generate-options"]' : '.option-card h3';
        else if (name === 'revision') selector = ui.error || !state.preview ? '[name="request"]' : '.revision-preview h3';
      }
      render({ selector });
    }
  }
}

function sendAnswer() {
  const message = state.messages.find(item => item.id === state.pending?.id);
  if (!message) return;
  const { topic, text: answer, question } = message;
  call('interview', { topic, nextTopic: currentTopic(state, topic), question, answer }, 'Preparing the next interview question…', result => {
    state.pending = null;
    if (result.quote) {
      state.entries.push({ id: uid(), category: topic, text: result.quote, sourceId: message.id });
      markTopic(state, topic, false);
      profileChanged(state);
    }
    state.question = result.nextQuestion;
    state.suggestions = result.suggestions;
    ui.notice = !result.quote
      ? topic === 'constraints' ? 'You can try another answer or skip this optional question.' : 'You can try another answer.'
      :
      currentTopic(state) ? 'Your answer was added to Experiences.' : 'Interview complete. Your details are ready to review.';
  });
}

function skipTopic() {
  const topic = currentTopic(state);
  if (topic !== 'constraints' || state.pending) return;
  markTopic(state, topic, true);
  const next = currentTopic(state);
  state.question = questions[next] ?? '';
  state.suggestions = starterReplies[next] ?? [];
  persistAndRender(next ? 'Topic skipped.' : 'Interview complete. Your details are ready to review.');
  app.querySelector('#answer, .handoff a')?.focus();
}

function openEditor(kind, id = '') {
  ui.editor = { kind, id };
  ui.error = '';
  render({ selector: '.editor input, .editor textarea, .editor select' });
}

function closeEditor() {
  const { kind, id } = ui.editor ?? {};
  ui.editor = null;
  render();
  const action = { entry: 'entry', option: 'option', step: 'step', plan: 'plan' }[kind];
  const target = [...app.querySelectorAll('[data-action]')].find(control =>
    (control.dataset.action === 'edit-' + action || control.dataset.action === 'add-' + action) &&
    (!id || kind === 'plan' || control.dataset.id === id));
  target?.focus();
}

function generateOptions() {
  if (!canGenerate()) return;
  call('options', { profile: state.entries }, 'Preparing career options…', ({ options }, samePage) => {
    if (!options.length) {
      requestCareerEvidence(state);
      ui.answerDraft = '';
      if (samePage) go('interview');
      return;
    }
    const titleKey = title => title.trim().toLowerCase();
    const retained = state.options.filter(option => option.origin === 'student' || option.edited || option.rejected ||
      state.roadmaps.some(plan => plan.option.id === option.id));
    const retainedByTitle = new Map(retained.map(option => [titleKey(option.title), option]));
    for (const result of options) {
      const existing = retainedByTitle.get(titleKey(result.title));
      if (existing?.origin === 'mentor' && !existing.edited && !existing.rejected) {
        Object.assign(existing, result, { stale: false });
      }
    }
    const fresh = options.filter(option => !retainedByTitle.has(titleKey(option.title)))
      .map(option => ({ ...option, id: uid(), origin: 'mentor', rejected: false, stale: false }));
    state.options = [...retained, ...fresh];
    ui.notice = fresh.length ? 'New career options are ready to compare.' : 'These directions are already in your options.';
  });
}

function createRoadmap(id) {
  const option = findOption(id);
  if (!option || option.rejected) return;
  const existing = state.roadmaps.find(plan => plan.option.id === id);
  if (existing) return go('roadmaps/' + existing.id);
  if (!canGenerate()) return;
  call('roadmap', { option: editableOption(option), profile: state.entries }, 'Building your roadmap…',
    ({ summary, steps }, samePage) => {
      const plan = { id: uid(), title: option.title, option: editableOption(option), summary, steps: reconcileSteps([], steps) };
      state.roadmaps.push(plan);
      addHistory(state, 'Created a roadmap for ' + plan.title, plan.id);
      ui.notice = 'Your roadmap is ready.';
      if (samePage) go('roadmaps/' + plan.id);
    });
}

function deleteItem(action, message) {
  if (window.confirm(message)) action();
}

function endSession() {
  deleteItem(() => {
    controller?.abort();
    controller = null;
    try { storage?.removeItem(sessionKey); }
    catch { ui.storageWarning = true; }
    state = emptySession();
    Object.assign(ui, { editor: null, busy: '', error: '', search: '', answerDraft: '', notice: 'Session ended. You can start again whenever you’re ready.' });
    go('interview');
    render({ focus: true });
  }, 'End this session and clear its interview, experiences and roadmaps?');
}

const handlers = {
  'end-session': endSession,
  'fill-answer': (_id, button) => {
    const input = app.querySelector('#answer');
    input.value = ui.answerDraft = button.dataset.value;
    input.focus();
  },
  'skip-topic': skipTopic,
  'retry-answer': sendAnswer,
  'edit-pending': () => {
    const message = state.messages.find(item => item.id === state.pending?.id);
    ui.answerDraft = message?.text ?? '';
    state.messages = state.messages.filter(item => item.id !== state.pending?.id);
    state.pending = null;
    persistAndRender();
    app.querySelector('#answer')?.focus();
  },
  'add-entry': () => openEditor('entry'),
  'edit-entry': id => openEditor('entry', id),
  'remove-entry': id => deleteItem(() => {
    state.entries = state.entries.filter(item => item.id !== id);
    profileChanged(state);
    addHistory(state, 'Removed a profile detail.');
    persistAndRender('Profile detail removed.');
    go('experiences');
  }, 'Remove this detail from the information used for suggestions?'),
  'review-profile': () => {
    if (!state.entries.length || state.addressed.length !== topics.length) return;
    state.reviewed = true;
    persistAndRender('Profile confirmed.');
    go('roadmaps');
  },
  'generate-options': generateOptions,
  'add-option': () => openEditor('option'),
  'edit-option': id => openEditor('option', id),
  'reject-option': id => {
    const option = findOption(id);
    option.rejected = true;
    addHistory(state, 'Rejected ' + option.title + '.');
    persistAndRender('Option rejected. You can restore it from Rejected options.');
    app.querySelector('.roadmap-options summary')?.focus();
  },
  'restore-option': id => {
    const option = findOption(id);
    option.rejected = false;
    addHistory(state, 'Restored ' + option.title + '.');
    persistAndRender('Option restored.');
  },
  'create-roadmap': createRoadmap,
  'add-step': () => openEditor('step'),
  'edit-step': id => openEditor('step', id),
  'edit-plan': () => openEditor('plan', currentPlan().id),
  'remove-step': id => deleteItem(() => {
    const plan = currentPlan();
    plan.steps = plan.steps.filter(step => step.id !== id);
    if (state.preview?.planId === plan.id) state.preview = null;
    addHistory(state, 'Removed a roadmap step.', plan.id);
    persistAndRender('Step removed.');
  }, 'Remove this roadmap step?'),
  'delete-plan': () => {
    const plan = currentPlan();
    deleteItem(() => {
      state.roadmaps = state.roadmaps.filter(item => item.id !== plan.id);
      if (state.preview?.planId === plan.id) state.preview = null;
      addHistory(state, 'Deleted the roadmap for ' + plan.title + '.');
      persistAndRender('Roadmap deleted.');
      go('roadmaps');
    }, 'Delete this roadmap and its current progress?');
  },
  'cancel-edit': closeEditor,
  'apply-revision': () => {
    const plan = currentPlan();
    const preview = state.preview;
    if (preview?.planId !== plan.id) return;
    plan.steps = reconcileSteps(plan.steps, preview.steps);
    plan.summary = preview.summary;
    plan.revisionRequest = '';
    state.preview = null;
    addHistory(state, 'Applied a mentor revision.', plan.id);
    persistAndRender('Roadmap revision applied.');
    app.querySelector('[name="request"]')?.focus();
  },
  'discard-revision': () => {
    state.preview = null;
    persistAndRender('Preview discarded. Your roadmap is unchanged.');
    app.querySelector('[name="request"]')?.focus();
  },
};

function saveEntry(values, id) {
  if (!categories.includes(values.category) || !values.text) throw new Error('Enter a profile detail and choose a category.');
  const entry = state.entries.find(item => item.id === id);
  if (entry && entry.category === values.category && entry.text === values.text) return closeEditor();
  if (!entry && state.entries.length >= 55) throw new Error('Remove a detail before adding another.');
  const data = { category: values.category, text: values.text, sourceId: null };
  if (entry) Object.assign(entry, data);
  else state.entries.push({ ...data, id: uid() });
  profileChanged(state);
  addHistory(state, entry ? 'Edited a profile detail.' : 'Added a profile detail.');
  ui.editor = null;
  persistAndRender('Profile detail saved.');
  app.querySelector('[data-action="' + (entry ? 'edit-entry' : 'add-entry') + '"]')?.focus();
}

function saveOption(values, id) {
  const option = findOption(id);
  const lists = Object.fromEntries(['qualifications', 'roles', 'progression'].map(key =>
    [key, values[key].split(/\r?\n/).map(line => line.trim()).filter(Boolean)]));
  if (!values.title || !values.overview || Object.values(lists).some(items =>
    !items.length || items.length > 4 || items.some(item => item.length > 220))) {
    throw new Error('Add a title, description and one to four short items in each guidance field.');
  }
  const update = { title: values.title, overview: values.overview, ...lists };
  if (option) Object.assign(option, update, { edited: true });
  else state.options.push({ ...update, id: uid(), origin: 'student', rejected: false });
  addHistory(state, (option ? 'Edited ' : 'Proposed ') + values.title + '.');
  ui.editor = null;
  persistAndRender(option ? 'Career option updated.' : 'Career option added.');
}

function saveStep(values, id) {
  const plan = currentPlan();
  if (!values.text) throw new Error('Enter a description for this step.');
  const step = plan.steps.find(item => item.id === id);
  if (step) Object.assign(step, { ...values, done: step.text === values.text && step.phase === values.phase && step.done });
  else if (plan.steps.length < 24) plan.steps.push({ ...values, id: uid(), done: false });
  if (state.preview?.planId === plan.id) state.preview = null;
  addHistory(state, step ? 'Edited a roadmap step.' : 'Added a roadmap step.', plan.id);
  ui.editor = null;
  persistAndRender('Roadmap step saved.');
}

const forms = {
  interview: ({ answer }) => {
    if (!answer) throw new Error('Enter an answer or skip the topic.');
    const message = { id: uid(), text: answer, topic: currentTopic(state), question: state.question };
    state.messages.push(message);
    state.pending = { id: message.id };
    ui.answerDraft = '';
    save();
    sendAnswer();
  },
  entry: saveEntry,
  option: saveOption,
  step: saveStep,
  plan: ({ title, summary }, id) => {
    if (!title || !summary) throw new Error('Enter a title and summary.');
    const plan = findPlan(id);
    Object.assign(plan, { title, summary });
    if (state.preview?.planId === plan.id) state.preview = null;
    addHistory(state, 'Edited the roadmap title or summary.', id);
    ui.editor = null;
    persistAndRender('Roadmap updated.');
  },
  revision: ({ request }, id) => {
    if (!canGenerate()) return;
    if (!request) throw new Error('Describe what you would like to change.');
    const plan = findPlan(id);
    plan.revisionRequest = request;
    state.preview = null;
    save();
    const option = editableOption(findOption(plan.option.id) ?? plan.option);
    call('revision', { option, profile: state.entries, summary: plan.summary, steps: plan.steps, request }, 'Preparing a revision preview…',
      ({ summary, steps }) => {
        if (!steps.length) {
          ui.notice = 'I can help with career-related changes. What would you like to change in your roadmap?';
          return;
        }
        state.preview = { planId: id, summary, steps };
        ui.notice = 'Revision ready to preview. Your roadmap is unchanged.';
      });
  },
};

app.addEventListener('click', event => {
  const control = event.target.closest('button[data-action]');
  if (!control || (controller && control.dataset.action !== 'end-session')) return;
  handlers[control.dataset.action]?.(control.dataset.id, control);
});

app.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  if (controller || !forms[form.dataset.form]) return;
  const values = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
  try {
    const alert = form.querySelector('.form-error');
    if (alert) alert.remove();
    forms[form.dataset.form](values, form.dataset.id);
  } catch (error) {
    const alert = document.createElement('p');
    alert.className = 'feedback error form-error';
    alert.setAttribute('role', 'alert');
    alert.textContent = error.message;
    form.append(alert);
  }
});

app.addEventListener('input', event => {
  if (event.target.id === 'experience-search') {
    ui.search = event.target.value;
    filterExperiences();
  }
  if (event.target.id === 'answer') ui.answerDraft = event.target.value;
});

app.addEventListener('change', event => {
  const input = event.target;
  if (!input.dataset.step || controller) return;
  const plan = findPlan(input.dataset.plan);
  const step = plan.steps.find(item => item.id === input.dataset.step);
  step.done = input.checked;
  addHistory(state, step.done ? 'Marked a step complete.' : 'Marked a step incomplete.', plan.id);
  persistAndRender(step.done ? 'Step marked complete.' : 'Step marked incomplete.');
  [...app.querySelectorAll('[data-step]')].find(element => element.dataset.step === step.id)?.focus();
});

document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  app.querySelector('#main')?.focus();
});
window.addEventListener('hashchange', () => {
  ui.editor = null;
  ui.notice = '';
  render({ focus: true });
});

render();
// A reload can interrupt the request after the answer has been saved as pending.
// Resume it on startup so the transcript cannot remain stuck waiting forever.
if (state.pending) sendAnswer();
fetch('/api/config').then(response => response.json()).then(({ mode }) => {
  ui.mode = mode;
  render();
}).catch(() => {
  ui.error = 'Career Mentor could not connect to its server. Please reload to retry.';
  render();
});

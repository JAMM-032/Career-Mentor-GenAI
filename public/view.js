import { currentTopic, labels, progress, topics } from './session.js';

export const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const e = escape;
const costLabels = { free: 'Free', funded: 'Funded', paid: 'Paid', check: 'Check cost' };
const phaseLabels = { near: 'Near-term steps (start now or soon)', later: 'Longer-term steps (work towards over time - after previous steps)' };
const guidance = 'General guidance to verify with your university careers service.';
const disabled = busy => busy ? ' disabled' : '';

function button(label, action, { id = '', secondary = false, busy = false } = {}) {
  return `<button type="button" class="button${secondary ? ' secondary' : ''}" data-action="${e(action)}" data-id="${e(id)}"${disabled(busy)}>${e(label)}</button>`;
}

const link = (label, href) => `<a class="button secondary" href="${e(href)}">${e(label)}</a>`;
const submit = (label, busy) => `<button type="submit" class="button"${disabled(busy)}>${e(label)}</button>`;
const actions = (...children) => `<div class="action-row">${children.join('')}</div>`;
const textList = values => `<ul class="plain-list">${values.map(value => `<li>${e(value)}</li>`).join('')}</ul>`;

function heading(title, subtitle, mode) {
  return `<div class="page-head"><div><h1 tabindex="-1">${e(title)}</h1><p>${e(subtitle)}</p></div>
    <div class="head-actions"><span class="saved">${mode === 'pages' ? 'API settings required' : 'Live AI'}</span><span class="top-avatar" aria-hidden="true">S</span></div></div>`;
}

function meter(value, label) {
  return `<progress class="progress" value="${value}" max="100" aria-label="${e(label)}">${value}%</progress>`;
}

function field(label, name, value = '', options = {}) {
  const { max = 1000, multiline = false, required = true, placeholder = '' } = options;
  const attrs = `name="${e(name)}" maxlength="${max}"${required ? ' required' : ''} placeholder="${e(placeholder)}"`;
  const input = multiline ? `<textarea ${attrs} rows="3">${e(value)}</textarea>` : `<input ${attrs} value="${e(value)}">`;
  return `<label class="form-field">${e(label)}${input}</label>`;
}

function select(label, name, values, active) {
  return `<label class="form-field">${e(label)}<select name="${name}">${Object.entries(values).map(([value, caption]) =>
    `<option value="${e(value)}"${active === value ? ' selected' : ''}>${e(caption)}</option>`).join('')}</select></label>`;
}

function editForm(kind, id, title, fields, busy) {
  return `<form class="editor" data-form="${kind}" data-id="${e(id)}"><h3>${e(title)}</h3>${fields}
    ${actions(submit('Save changes', busy), button('Cancel', 'cancel-edit', { secondary: true }))}</form>`;
}

function back(label, href) {
  return `<a class="back" href="${href}"><span aria-hidden="true">← </span>${label}</a>`;
}

export function shell(content, active, { busy, error, storageWarning, notice, hasApiKey }) {
  const tabs = [['interview', '◉', 'Interview'], ['experiences', '◷', 'Experiences'], ['roadmaps', '↗', 'Roadmaps']];
  const nav = tabs.map(([key, icon, name]) =>
    `<a href="#/${key}"${active === key ? ' class="active" aria-current="page"' : ''}><span aria-hidden="true">${icon}</span>${name}</a>`).join('');
  return `<div class="shell"><aside>
    <div class="brand"><span class="brandmark" aria-hidden="true">C</span>Career Mentor</div>
    <div><div class="eyebrow">Workspace</div><nav class="nav" aria-label="Workspace">${nav}</nav></div>
    <div class="sidebar-footer"><div class="profile"><div class="avatar" aria-hidden="true">S</div><div><b>Student workspace</b><small>First-year exploration</small></div></div>
    <button type="button" id="settings-btn" class="settings-button" data-action="settings" title="${hasApiKey ? 'Settings (API configured)' : 'Settings — API URL, key and model required'}" aria-label="${hasApiKey ? 'Settings, API configured' : 'Settings, configure API URL, key and model'}">
      <span id="key-status" class="status-dot${hasApiKey ? ' ok' : ''}" aria-hidden="true"></span>Settings${hasApiKey ? ' · API configured' : ''}</button>
    <button type="button" class="end-session" data-action="end-session">End session</button></div>
    </aside><main id="main" tabindex="-1">
      ${storageWarning ? '<p class="feedback" role="alert">Session storage is unavailable. Your work is available until you reload or leave this page.</p>' : ''}
      ${error ? `<p class="feedback error" role="alert">${e(error)}</p>` : ''}
      <div class="live-note" role="status">${e(busy || notice || '')}</div>
      ${content}
    </main></div>`;
}

export function interview(state, ctx) {
  const topic = currentTopic(state);
  const percent = Math.round(state.addressed.length / topics.length * 100);
  const opening = 'Let’s explore what you enjoy and what you might like to try. Interests, passions, and experiences outside computer science are welcome. Please answer each topic in your own words; the practical constraints question is optional.';
  const messages = state.messages.map(message =>
    `<div class="bubble"><span class="sr-only">Mentor asked </span>${e(message.question)}</div>
    <div id="message-${e(message.id)}" tabindex="-1" class="bubble user transcript-message"><span class="sr-only">You said </span>${e(message.text)}${state.pending?.id === message.id ? '<small>Waiting for the mentor</small>' : ''}</div>`).join('');
  const suggestions = state.suggestions.map(value =>
    `<button type="button" data-action="fill-answer" data-value="${e(value)}"${disabled(ctx.busy)}>${e(value)}</button>`).join('');
  const ready = percent === 100;
  return heading('Discover your interests & strengths', 'A guided conversation to help you explore career directions.', ctx.mode) +
    `<section class="card chat">
      <h2 class="card-title">Getting to know you <span class="card-sub">${state.addressed.length} of ${topics.length} topics addressed</span></h2>
      <div class="progress-row"><span>Interview coverage</span><span>${percent}%</span></div>
      ${meter(percent, 'Interview coverage')}
      <p class="card-sub coverage-note">Coverage tracks your answers to the ${topics.length} required topics.</p>
      <div class="conversation"><div class="bubble">${opening}</div>${messages}</div>
      ${topic && !state.pending ? `<div class="interview-next">
        <span class="eyebrow">${topic === 'constraints' ? 'Optional question · ' : ''}${e(topic === 'constraints' ? 'Plan considerations' : labels[topic])}</span>
        <div class="bubble current-question">${e(state.question)}</div>
        ${suggestions ? `<p class="eyebrow">Suggested responses</p><div class="suggestions">${suggestions}</div>` : ''}
        <form class="composer" data-form="interview">
          <label class="sr-only" for="answer">Your answer</label><input id="answer" name="answer" maxlength="2000" required autocomplete="off" placeholder="Write your answer…" value="${e(ctx.answerDraft)}">
          ${submit('Send', ctx.busy)}
        </form>
        ${topic === 'constraints' ? actions(button('Skip optional question', 'skip-topic', { secondary: true, busy: ctx.busy })) : ''}
      </div>` : ''}
      ${topic && state.pending ? actions(
        button('Retry answer', 'retry-answer', { busy: ctx.busy }),
        button('Edit answer', 'edit-pending', { secondary: true, busy: ctx.busy })) : ''}
      ${ready ? `<div class="handoff"><p>Review what the mentor took from your answers before exploring career options.</p>
      ${link('Review your experiences', '#/experiences')}</div>` : ''}
      <p class="footnote">${ctx.mode === 'pages' ? 'Enter your API URL, key and model name in Settings to continue. Your responses are sent directly to that API.' : 'The mentor sends your responses to your configured AI API. Share only what you’re comfortable including.'}</p>
    </section>`;
}

function entryForm(entry, busy) {
  return editForm('entry', entry?.id ?? '', entry ? 'Edit detail' : 'Add an experience', [
    select('Category', 'category', labels, entry?.category ?? 'interests'),
    field('Detail in your own words', 'text', entry?.text, { multiline: true }),
  ].join(''), busy);
}

function entryControls(entry, ctx) {
  return actions(
    button('Edit detail', 'edit-entry', { id: entry.id, secondary: true, busy: ctx.busy }),
    button('Remove detail', 'remove-entry', { id: entry.id, secondary: true, busy: ctx.busy }));
}

function source(entry) {
  return entry.sourceId
    ? `<a class="source-link" href="#/interview/message/${e(entry.sourceId)}">View source answer</a>`
    : '<span class="card-sub">Added or edited by you</span>';
}

export function experiences(state, ctx) {
  const rows = state.entries.map((entry, index) => `<a class="item${index === 0 ? ' featured' : ''}" data-experience data-search="${e((labels[entry.category] + ' ' + entry.text).toLowerCase())}" href="#/experiences/${e(entry.id)}">
    <div><strong>${e(labels[entry.category])}</strong><small class="experience-excerpt">${e(entry.text)}</small></div><span class="arrow" aria-hidden="true">›</span></a>`).join('');
  const complete = state.addressed.length === topics.length;
  return heading('Your experiences', 'Review what came from your interview and manage what Career Mentor uses.', ctx.mode) +
    `<section class="card list history-card">
      <div class="history-head"><div class="history-title"><h2 class="card-title">Conversation history</h2><span class="topic-count">${state.entries.length} ${state.entries.length === 1 ? 'detail' : 'details'}</span></div>
        <input id="experience-search" class="search" placeholder="Search experiences…" aria-label="Search experiences" value="${e(ctx.search)}">
      </div>
      <div id="experience-list">${rows || '<p class="empty-list">Your interview details will appear here. You can also add an experience yourself.</p>'}
        <p id="no-results" class="empty-list" hidden>No experiences match your search.</p></div>
      <a class="memory-link" href="#/memory"><span><strong>Stored information</strong><small>Review what Career Mentor uses for suggestions</small></span><span class="arrow" aria-hidden="true">›</span></a>
    </section>
    <section class="card narrow">
      <p class="experience-help">An experience can be any project, hobby, volunteering, or work you’ve done. It doesn’t need to be on your CV.</p>
      ${ctx.editor?.kind === 'entry' && !ctx.editor.id ? entryForm(null, ctx.busy) : actions(button('Add an experience', 'add-entry', { secondary: true, busy: ctx.busy }))}
      <div class="handoff">
        ${complete && state.entries.length ? `<p>${state.reviewed ? 'Your profile is ready to use.' : 'Happy with these details? Confirm them before you explore career options.'}</p>
          ${state.reviewed ? link('Explore career options', '#/roadmaps') : button('Confirm profile and explore options', 'review-profile', { busy: ctx.busy })}`
        : `<p>${complete ? 'Add at least one detail before exploring career options.' : `Finish all ${topics.length} interview topics before exploring career options.`}</p>
          ${complete ? '' : link('Return to interview', '#/interview')}`}
      </div>
    </section>`;
}

export function experienceDetail(entry, ctx) {
  return back('All experiences', '#/experiences') +
    heading('Experience details', 'Check and correct what Career Mentor uses.', ctx.mode) +
    `<section class="card narrow">
      <h2 class="card-title">${e(labels[entry.category])}</h2>
      <p class="bubble detail-text">${e(entry.text)}</p>${source(entry)}
      ${ctx.editor?.kind === 'entry' && ctx.editor.id === entry.id ? entryForm(entry, ctx.busy) : entryControls(entry, ctx)}
      <p>${link('View stored information', '#/memory')}</p>
    </section>`;
}

export function memory(state, ctx) {
  const groups = [
    { label: labels.interests, topics: ['interests'] },
    { label: labels.skills, topics: ['skills'] },
    { label: labels.skills_to_develop, topics: ['skills_to_develop'] },
    { label: 'Passions & aspirations', topics: ['passions', 'aspirations'] },
    { label: labels.constraints, topics: ['constraints'] },
  ];
  const cards = groups.map(group => {
    const entries = state.entries.filter(entry => group.topics.includes(entry.category));
    return `<section class="topic"><h3>${e(group.label)}</h3>${entries.length ? entries.map(entry =>
      `<div class="memory-detail"><p>${e(entry.text)}</p>${source(entry)}
      <p><a href="#/experiences/${e(entry.id)}">Manage detail</a></p></div>`).join('') : '<p>No details yet</p>'}</section>`;
  }).join('');
  return back('Experiences', '#/experiences') +
    heading('Your stored information', 'Review, edit or remove details from this session.', ctx.mode) +
    `<section class="card memory-card">
      <h2 class="card-title">What Career Mentor uses</h2>
      <p class="card-sub">Removing a detail excludes it from future suggestions. Its original answer can still be seen in the interview until you end the session.</p>
      <div class="topic-grid">${cards}</div>
    </section>`;
}

function historyList(history) {
  if (!history.length) return '<p class="card-sub">Changes you make during this session will appear here.</p>';
  return `<ul class="history-list">${history.map(item =>
    `<li><span>${e(item.description)}</span><time datetime="${e(item.date)}">${e(new Date(item.date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</time></li>`).join('')}</ul>`;
}

function optionForm(option, busy) {
  return editForm('option', option?.id ?? '', option ? 'Edit career option' : 'Propose a career option', [
    field('Career direction', 'title', option?.title, { max: 120 }),
    field('What interests you about it?', 'overview', option?.overview, { max: 500, multiline: true }),
    ...[['qualifications', 'Qualifications to explore'], ['roles', 'Typical roles'], ['progression', 'Possible progression']]
      .map(([key, label]) => field(label + ' (one per line, up to four)', key, option?.[key]?.join('\n'), { max: 883, multiline: true })),
  ].join(''), busy);
}

function optionCard(option, entries, ctx, state) {
  const activeEvidence = option.evidenceIds?.map(id => entries.find(entry => entry.id === id)).filter(Boolean) ?? [];
  const owner = option.edited ? 'Edited by you' : option.origin === 'student' ? 'Your idea' : '';
  const edit = ctx.editor?.kind === 'option' && ctx.editor.id === option.id;
  return `<article class="card option-card">
    <div class="section-heading"><h3 tabindex="-1">${e(option.title)}</h3>
      ${option.rejected ? '<span class="pill">Rejected</span>' : owner ? `<span class="pill">${owner}</span>` : ''}</div>
    <p>${e(option.overview)}</p>
    ${option.stale && !option.rejected && !option.edited ? '<p class="card-sub">Suggested before your latest profile change.</p>' : ''}
    ${!option.rejected && !option.edited && !option.stale && activeEvidence.length === option.evidenceIds?.length && activeEvidence.length
      ? `<div class="reason"><h4>Why this might fit</h4><p>${e(option.why)}</p>${activeEvidence.map(entry =>
        `<blockquote><p>${e(entry.text)}</p><a href="#/experiences/${e(entry.id)}">${e(labels[entry.category])}</a></blockquote>`).join('')}</div>` : ''}
    ${option.rejected ? actions(button('Restore option', 'restore-option', { id: option.id, secondary: true, busy: ctx.busy })) : `
      <dl class="guidance-grid">
        <div><dt>Qualifications</dt><dd>${textList(option.qualifications)}</dd></div>
        <div><dt>Typical roles</dt><dd>${textList(option.roles)}</dd></div>
        <div><dt>Progression</dt><dd>${textList(option.progression)}</dd></div>
      </dl>
      <p class="footnote">${guidance}</p>
      ${edit ? optionForm(option, ctx.busy) : actions(
        button(state.roadmaps.some(plan => plan.option.id === option.id) ? 'Open roadmap' : 'Create a roadmap for this option', 'create-roadmap',
          { id: option.id, busy: ctx.busy || (!state.reviewed && !state.roadmaps.some(plan => plan.option.id === option.id)) }),
        button('Edit option', 'edit-option', { id: option.id, secondary: true, busy: ctx.busy }),
        button('Reject option', 'reject-option', { id: option.id, secondary: true, busy: ctx.busy }))}`}
  </article>`;
}

export function roadmaps(state, ctx) {
  const rows = state.roadmaps.map(plan => {
    const stats = progress(plan.steps);
    return `<a class="item" href="#/roadmaps/${e(plan.id)}"><div class="roadmap-item"><strong>${e(plan.title)}</strong>
      <small>${stats.percent === 100 ? 'Completed' : stats.percent + '% complete'}</small>${meter(stats.percent, 'Progress for ' + plan.title)}</div>
      <span class="arrow" aria-hidden="true">›</span></a>`;
  }).join('');
  return heading('Create and manage your roadmaps', 'Turn career ideas into practical, achievable next steps.', ctx.mode) +
    `<section class="card list" aria-labelledby="your-roadmaps">
      <div class="item"><div><h2 class="card-title" id="your-roadmaps">Your roadmaps</h2><small>Plans you’re exploring this session</small></div></div>
      ${rows || '<p class="empty-list">Choose a career option to create your first roadmap.</p>'}
    </section>
    <section class="roadmap-options" aria-labelledby="career-options">
      <div class="section-heading"><div><h2 id="career-options">Explore career options</h2>
      <p>Compare directions and choose what you want to explore.</p></div></div>
      ${!state.reviewed ? `<div class="card narrow"><p>Review your experiences before requesting suggestions or creating a roadmap.</p>${link('Review experiences', '#/experiences')}</div>` : ''}
      ${state.reviewed ? actions(
        button(state.options.some(option => option.origin === 'mentor') ? 'Generate new options' : 'Suggest career options', 'generate-options', { busy: ctx.busy }),
        button('Propose an option', 'add-option', { secondary: true, busy: ctx.busy })) : ''}
      ${ctx.editor?.kind === 'option' && !ctx.editor.id ? `<div class="card">${optionForm(null, ctx.busy)}</div>` : ''}
      ${state.options.filter(option => !option.rejected).map(option => optionCard(option, state.entries, ctx, state)).join('')}
      ${state.options.some(option => option.rejected) ? `<details class="card"><summary>Rejected options</summary>
        ${state.options.filter(option => option.rejected).map(option => optionCard(option, state.entries, ctx, state)).join('')}</details>` : ''}
    </section>
    <section class="card narrow"><h2 class="card-title">Session change history</h2>${historyList(state.history)}</section>`;
}

function stepFields(step) {
  return [
    field('Step', 'text', step?.text, { max: 300, multiline: true }),
    select('Horizon', 'phase', phaseLabels, step?.phase ?? 'near'),
    select('Cost', 'cost', costLabels, step?.cost ?? 'check'),
  ].join('');
}

export function roadmapDetail(plan, state, ctx) {
  const stats = progress(plan.steps);
  const preview = state.preview?.planId === plan.id ? state.preview : null;
  const stepGroups = Object.entries(phaseLabels).map(([phase, label]) => {
    const items = plan.steps.filter(step => step.phase === phase);
    const steps = items.map(step => `<div class="step-row">
      <label class="step"><input type="checkbox" data-step="${e(step.id)}" data-plan="${e(plan.id)}"${step.done ? ' checked' : ''}${disabled(ctx.busy)}>
      <span>${e(step.text)}<small>${step.done ? 'Completed · ' : ''}${costLabels[step.cost]}</small></span></label>
      <div class="step-actions">${button('Edit', 'edit-step', { id: step.id, secondary: true, busy: ctx.busy })}
        ${button('Remove', 'remove-step', { id: step.id, secondary: true, busy: ctx.busy })}</div>
      ${ctx.editor?.kind === 'step' && ctx.editor.id === step.id ? editForm('step', step.id, 'Edit step', stepFields(step), ctx.busy) : ''}
      </div>`).join('');
    return `<section class="steps"><h3>${label}</h3>${steps || '<p class="card-sub">No steps in this section.</p>'}</section>`;
  }).join('');
  return back('All roadmaps', '#/roadmaps') +
    heading(plan.title, 'A practical path you can adapt as you learn.', ctx.mode) +
    `<section class="card narrow">
      <div class="section-heading"><div><h2 class="card-title">Your next steps</h2><p class="card-sub">${stats.done} of ${stats.total} steps complete</p></div>
      <div class="action-row"><span class="pill">${stats.percent}% complete</span>${button('Edit roadmap details', 'edit-plan', { secondary: true, busy: ctx.busy })}</div></div>
      ${meter(stats.percent, 'Roadmap progress')}
      <p>${e(plan.summary)}</p>${stepGroups}
      <p class="footnote">${guidance}</p>
      ${ctx.editor?.kind === 'step' && !ctx.editor.id ? editForm('step', '', 'Add a step', stepFields(), ctx.busy) : ''}
      ${ctx.editor?.kind === 'plan' ? editForm('plan', plan.id, 'Edit roadmap', [
        field('Title', 'title', plan.title, { max: 120 }),
        field('Summary', 'summary', plan.summary, { max: 500, multiline: true }),
      ].join(''), ctx.busy) : ''}
      ${actions(button('Add a step', 'add-step', { secondary: true, busy: ctx.busy || plan.steps.length >= 24 }),
        button('Delete roadmap', 'delete-plan', { secondary: true, busy: ctx.busy }))}
    </section>
    <section class="card narrow">
      <h2 class="card-title">Revise with the mentor</h2>
      ${!state.reviewed ? `<p>Review your current profile before requesting a revision.</p>${link('Review experiences', '#/experiences')}` :
        `<form data-form="revision" data-id="${e(plan.id)}">
          ${field('What would you like to change?', 'request', plan.revisionRequest, { multiline: true, placeholder: 'For example, make the first step easier to do this week.' })}
          ${submit('Preview revision', ctx.busy)}
        </form>`}
      ${preview ? `<div class="revision-preview"><h3 tabindex="-1">Proposed revision</h3><p>${e(preview.summary)}</p>
        ${Object.entries(phaseLabels).map(([phase, label]) => `<h4>${label}</h4>${textList(preview.steps.filter(step => step.phase === phase)
          .map(step => step.text + ' (' + costLabels[step.cost] + ')'))}`).join('')}
        ${actions(button('Apply revision', 'apply-revision', { busy: ctx.busy }),
          button('Discard preview', 'discard-revision', { secondary: true, busy: ctx.busy }))}
        </div>` : ''}
    </section>
    <section class="card narrow"><h2 class="card-title">Roadmap change history</h2>${historyList(state.history.filter(item => item.planId === plan.id))}</section>`;
}

export function missing(ctx) {
  return heading('This item is unavailable', 'It may have been removed from this session.', ctx.mode) + link('Return to interview', '#/interview');
}

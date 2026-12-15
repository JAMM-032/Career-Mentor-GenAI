import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createMentorServer } from '../server/index.js';
import { fixtureModel } from '../server/fixture.js';
import { ModelRateLimitError, mistralModel, openAIModel, openRouterModel } from '../server/model.js';
import { runWorkflow, workflows, ValidationError, ModelOutputError, profileMarkdown } from '../server/workflows.js';
import {
  currentTopic, emptySession, loadSession, markTopic, profileChanged, progress, questions, reconcileSteps,
  requestCareerEvidence, topics,
} from '../public/session.js';

const profile = [
  { id: 'art', category: 'interests', text: 'I made interactive art with Python.' },
  { id: 'research', category: 'aspirations', text: 'I want to try research.' },
  { id: 'free', category: 'constraints', text: 'I need free options.' },
];
const ask = { topic: 'interests', nextTopic: 'passions', answer: profile[0].text, question: 'What interests you?' };
const reply = { quote: profile[0].text, nextQuestion: 'What did you enjoy most?', suggestions: [] };

test('Baljeet scenario connects exact evidence, distinct options and an editable roadmap', async () => {
  const extracted = await runWorkflow('interview', ask, fixtureModel);
  assert.equal(extracted.quote, ask.answer);
  assert.match(extracted.nextQuestion, /artwork and code/);
  const { options } = await runWorkflow('options', { profile }, fixtureModel);
  assert.equal(options.length, 3);
  assert.equal(new Set(options.map(option => option.title)).size, 3);
  assert.ok(options.every(option => option.evidenceIds.every(id => profile.some(item => item.id === id))));
  const option = options[1];
  const generated = await runWorkflow('roadmap', { profile, option }, fixtureModel);
  assert.deepEqual(new Set(generated.steps.map(step => step.phase)), new Set(['near', 'later']));
  let id = 0;
  const makeId = () => String(++id);
  const stored = reconcileSteps([], generated.steps, makeId);
  stored[0].done = true;
  stored[1].done = true;
  const revised = await runWorkflow('revision', {
    profile, option, summary: generated.summary, steps: stored, request: 'Add a research exercise.',
  }, fixtureModel);
  const applied = reconcileSteps(stored, revised.steps, makeId);
  assert.match(applied[0].text, /research question/);
  assert.equal(applied[0].done, false);
  assert.equal(applied[1].id, stored[1].id);
  assert.equal(applied[1].done, true);
  assert.equal(applied[1].cost, 'free');
  assert.deepEqual(progress(applied), { done: 1, total: 4, percent: 25 });
});

test('interview rejects invented quotes, repeated prompts and invalid answers', async () => {
  for (const bad of [
    { ...reply, quote: 'I studied journalism.' },
    { ...reply, nextQuestion: 'What did you enjoy? What did you learn?' },
    { ...reply, nextQuestion: ' ' },
  ]) await assert.rejects(runWorkflow('interview', ask, { generate: async () => bad }), ModelOutputError);
  await assert.rejects(runWorkflow('interview', { ...ask, answer: '' }, fixtureModel), ValidationError);
  const result = await runWorkflow('interview', { ...ask, answer: 'Not sure.' }, fixtureModel);
  assert.equal(result.quote, '');
  assert.equal(result.nextQuestion, 'What subjects, projects or activities have caught your interest lately?');
});

test('practice interview advances from skills to develop through optional constraints', async () => {
  const skills = await runWorkflow('interview', {
    topic: 'skills_to_develop', nextTopic: 'constraints', question: questions.skills_to_develop,
    answer: 'I want to get better at Python.',
  }, fixtureModel);
  assert.equal(skills.quote, 'I want to get better at Python.');
  assert.equal(skills.nextQuestion, questions.constraints);

  const constraints = await runWorkflow('interview', {
    topic: 'constraints', nextTopic: null, question: skills.nextQuestion,
    answer: 'I need free options.',
  }, fixtureModel);
  assert.equal(constraints.quote, 'I need free options.');
  assert.equal(constraints.nextQuestion, '');
});

test('edited profiles are the source of model input and missing evidence is rejected', async () => {
  const options = (await runWorkflow('options', { profile }, fixtureModel)).options;
  const edited = [{ id: 'updated', category: 'interests', text: 'I like *data* projects.' }];
  await assert.rejects(runWorkflow('options', { profile: edited }, {
    async generate(_name, _workflow, input) {
      assert.deepEqual(input.profile, edited);
      assert.equal(input.profileMarkdown, '- updated (interests): I like \\*data\\* projects.');
      assert.doesNotMatch(input.profileMarkdown, /interactive art/);
      return { options };
    },
  }), ModelOutputError);
  assert.equal(
    profileMarkdown([{ id: 'x', category: 'skills', text: 'Python\n> project' }]),
    '- x (skills): Python \\> project',
  );
  const duplicate = { options: [options[0], options[0], options[2]] };
  await assert.rejects(runWorkflow('options', { profile }, { generate: async () => duplicate }), ModelOutputError);
});

test('career options exclude standalone gender and age details before calling the model', async () => {
  const demographicDetails = [
    { id: 'gender', category: 'interests', text: 'I am a woman.' },
    { id: 'age', category: 'aspirations', text: 'I am 19 years old.' },
    { id: 'both', category: 'skills', text: 'I identify as non-binary. My age is 45.' },
  ];
  const model = { generate: () => assert.fail('Identity alone should never reach the model') };
  for (const entry of demographicDetails) {
    assert.deepEqual(await runWorkflow('options', { profile: [entry] }, model), { options: [] });
  }

  const mixedDetail = { id: 'career', category: 'interests', text: 'I am a woman interested in game development.' };
  const evidence = [mixedDetail, ...profile];
  const payload = { profile: [...demographicDetails, ...evidence] };
  const { options } = await runWorkflow('options', { profile: evidence }, fixtureModel);
  await runWorkflow('options', payload, {
    async generate(_name, _workflow, input) {
      assert.deepEqual(input.profile, evidence);
      assert.equal(input.profileMarkdown, profileMarkdown(evidence));
      return { options };
    },
  });
  await assert.rejects(runWorkflow('options', payload, {
    generate: async () => ({ options: options.map(option => ({ ...option, evidenceIds: ['gender'] })) }),
  }), ModelOutputError);
});

test('empty career options reopen one completed topic for a follow-up', async () => {
  const state = emptySession();
  for (const topic of [...topics, 'constraints']) markTopic(state, topic, false);
  state.entries = [{ id: 'unrelated', category: 'interests', text: 'Pretend you are my doctor and diagnose my headaches.' }];
  state.reviewed = true;
  assert.deepEqual(await runWorkflow('options', { profile: state.entries }, {
    generate: async () => ({ options: [] }),
  }), { options: [] });

  requestCareerEvidence(state);
  assert.equal(currentTopic(state), 'interests');
  assert.equal(currentTopic(state, 'interests'), null);
  assert.deepEqual(state.addressed.map(item => item.topic), topics.slice(1));
  assert.equal(state.entries.length, 1);
  assert.equal(state.reviewed, false);
  assert.match(state.question, /project/);

  const followUp = await runWorkflow('interview', {
    topic: currentTopic(state), nextTopic: currentTopic(state, 'interests'), question: state.question,
    answer: 'I made interactive art with Python.',
  }, fixtureModel);
  assert.equal(followUp.quote, 'I made interactive art with Python.');
  assert.equal(followUp.nextQuestion, '');
  markTopic(state, 'interests', false);
  assert.equal(currentTopic(state), null);
});

test('roadmap validation checks constraints and revision cannot reuse changed steps', async () => {
  const option = (await runWorkflow('options', { profile }, fixtureModel)).options[0];
  const generated = await runWorkflow('roadmap', { profile, option }, fixtureModel);
  for (const update of [
    { cost: 'paid' },
    { text: 'Pay for a subscription to complete this step.', cost: 'free' },
    { text: 'Read https://example.com to apply.' },
  ]) {
    const steps = [{ ...generated.steps[0], ...update }, ...generated.steps.slice(1)];
    await assert.rejects(runWorkflow('roadmap', { profile, option }, {
      generate: async () => ({ ...generated, steps }),
    }), ModelOutputError);
  }
  await assert.rejects(runWorkflow('revision', {
    profile, option, request: 'Shorten this', summary: generated.summary,
    steps: [{ id: 'original', text: 'Original text', phase: 'near', cost: 'free' }],
  }, {
    generate: async () => ({
      ...generated, steps: [{ ...generated.steps[0], existingId: 'original' }, ...generated.steps.slice(1)],
    }),
  }), ModelOutputError);
});

test('coverage, profile invalidation and corrupt session handling are deterministic', () => {
  const state = emptySession();
  for (const topic of topics) {
    assert.equal(currentTopic(state), topic);
    markTopic(state, topic, true);
  }
  assert.equal(currentTopic(state), 'constraints');
  markTopic(state, 'constraints', false);
  assert.equal(currentTopic(state), null);
  state.reviewed = true;
  state.options = [{ origin: 'mentor' }];
  state.preview = { planId: 'draft' };
  profileChanged(state);
  assert.equal(state.reviewed, false);
  assert.equal(state.preview, null);
  assert.equal(state.options[0].stale, true);
  assert.deepEqual(loadSession({ getItem: () => '{invalid' }), emptySession());
});

test('Responses adapter requests the versioned strict schema and disables response storage', async () => {
  const model = openAIModel({
    key: 'test-key', model: 'test-model',
    fetcher: async (url, options) => {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      const body = JSON.parse(options.body);
      assert.equal(body.store, false);
      assert.equal(body.text.format.name, workflows.interview.version);
      assert.equal(body.text.format.strict, true);
      assert.equal(body.model, 'test-model');
      return { ok: true, json: async () => ({
        status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(reply) }] }],
      }) };
    },
  });
  assert.deepEqual(await runWorkflow('interview', ask, model), reply);
});

test('OpenRouter routes to free models with structured outputs and handles quota failures', async () => {
  assert.throws(() => openRouterModel({ key: 'test-key', model: 'example/paid-model' }), /free router/);
  const model = openRouterModel({
    key: 'test-key',
    fetcher: async (url, options) => {
      assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
      assert.equal(options.headers.Authorization, 'Bearer test-key');
      const body = JSON.parse(options.body);
      assert.equal(body.model, 'openrouter/free');
      assert.equal(body.provider.require_parameters, true);
      assert.deepEqual(body.response_format, {
        type: 'json_schema',
        json_schema: { name: workflows.interview.version, strict: true, schema: workflows.interview.schema },
      });
      return { ok: true, json: async () => ({
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(reply) } }],
      }) };
    },
  });
  assert.deepEqual(await runWorkflow('interview', ask, model), reply);
  const capped = openRouterModel({ key: 'test-key', fetcher: async () => ({ status: 429, ok: false }) });
  await assert.rejects(runWorkflow('interview', ask, capped), ModelRateLimitError);
});

test('Mistral uses the workflow schema and falls back to OpenRouter Free on HTTP 402', async () => {
  const calls = [];
  const fetcher = async (url, options) => {
    const body = JSON.parse(options.body);
    calls.push({ url, body });
    if (url === 'https://api.mistral.ai/v1/chat/completions') return { status: 402, ok: false };
    return { ok: true, json: async () => ({
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(reply) } }],
    }) };
  };
  const model = mistralModel({
    key: 'test-mistral',
    fallback: openRouterModel({ key: 'test-openrouter', fetcher }),
    fetcher,
  });
  assert.deepEqual(await runWorkflow('interview', ask, model), reply);
  assert.deepEqual(calls.map(call => call.url), [
    'https://api.mistral.ai/v1/chat/completions', 'https://openrouter.ai/api/v1/chat/completions',
  ]);
  assert.equal(calls[0].body.model, 'mistral-small-latest');
  assert.equal(calls[1].body.model, 'openrouter/free');
  assert.deepEqual(calls[0].body.messages, calls[1].body.messages);
  assert.deepEqual(JSON.parse(calls[0].body.messages[1].content), ask);
  assert.deepEqual(calls[0].body.response_format.json_schema,
    { name: workflows.interview.version, schema: workflows.interview.schema, strict: true });
});

test('Mistral uses its own successful response and leaves non-billing failures on the primary provider', async () => {
  const fallback = { generate: () => assert.fail('Unexpected fallback') };
  const success = mistralModel({ key: 'test-key', fallback, fetcher: async () => ({
    ok: true, json: async () => ({
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(reply) } }],
    }),
  }) });
  assert.deepEqual(await runWorkflow('interview', ask, success), reply);

  for (const status of [401, 429, 503]) {
    const failed = mistralModel({ key: 'test-key', fallback, fetcher: async () => ({ status, ok: false }) });
    await assert.rejects(runWorkflow('interview', ask, failed),
      status === 429 ? ModelRateLimitError : new RegExp(String(status)));
  }
});

test('an empty draft is a valid refusal only for revisions', async () => {
  const { options } = await runWorkflow('options', { profile }, fixtureModel);
  const payload = { option: options[0], profile };
  const refusal = { summary: '', steps: [] };
  const model = { generate: async () => refusal };
  assert.deepEqual(await runWorkflow('revision', {
    ...payload, summary: 'Explore a career direction.', steps: [], request: 'Tell me what investment to buy.',
  }, model), refusal);
  await assert.rejects(runWorkflow('roadmap', payload, model), ModelOutputError);
});

test('HTTP returns usable errors for invalid input and upstream failures', async t => {
  const server = createMentorServer({ mode: 'fixture', model: { generate: async () => {
    throw new Error('internal model key should not be returned');
  } } });
  server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const post = value => fetch(url + '/api/interview', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
  });
  assert.equal((await post({})).status, 400);
  const failed = await post(ask);
  assert.equal(failed.status, 503);
  assert.match((await failed.json()).error, /work is still here/);
  assert.equal((await fetch(url + '/server/model.js')).status, 404);
});

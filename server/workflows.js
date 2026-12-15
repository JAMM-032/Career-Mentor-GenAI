import { categories } from '../public/session.js';
import { readFileSync } from 'node:fs';

const loadPrompt = name => readFileSync(new URL('./prompts/' + name + '.txt', import.meta.url), 'utf8').trim();

const string = { type: 'string' };
const array = items => ({ type: 'array', items });
const object = properties => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
});
const choice = (...values) => ({ type: 'string', enum: values });
const stepSchema = object({
  existingId: string, text: string, phase: choice('near', 'later'),
  cost: choice('free', 'funded', 'paid', 'check'),
});
const planSchema = object({ summary: string, steps: array(stepSchema) });
const guidanceFields = {
  title: string, overview: string, qualifications: array(string), roles: array(string), progression: array(string),
};

export const workflows = {
  interview: {
    version: 'interview_v2',
    schema: object({ quote: string, nextQuestion: string, suggestions: array(string) }),
    prompt: loadPrompt('interview'),
  },
  options: {
    version: 'options_v3',
    schema: object({
      options: array(object({ ...guidanceFields, why: string, evidenceIds: array(string) })),
    }),
    prompt: loadPrompt('options'),
  },
  roadmap: {
    version: 'roadmap_v2',
    schema: planSchema,
    prompt: loadPrompt('roadmap'),
  },
  revision: {
    version: 'revision_v2',
    schema: planSchema,
    prompt: loadPrompt('revision'),
  },
};

export class ValidationError extends Error {}
export class ModelOutputError extends Error {}

function requireThat(condition, message) {
  if (!condition) throw new ValidationError(message);
}

const isText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const optionalText = (value, max) => value === '' || isText(value, max);
const listOf = (value, min, max, check) =>
  Array.isArray(value) && value.length >= min && value.length <= max && value.every(check);
const noLinks = value => !/(?:https?:\/\/|www\.|\]\(|\b[a-z0-9-]+\.(?:com|org|net|edu|ac\.uk|gov\.uk)\b)/i.test(value);
const guidance = (value, max) => isText(value, max) && noLinks(value);
export const requiresFreeSteps = profile => profile.some(item => item.category === 'constraints' &&
  /\b(free (?:options|routes|activities|resources)|free only|only free|no (?:budget|paid|cost)|zero budget|cannot (?:pay|afford)|can't (?:pay|afford))\b/i.test(item.text));

function validOption(option, check) {
  return option && check(option.title, 120) && check(option.overview, 500) &&
    ['qualifications', 'roles', 'progression'].every(key => listOf(option[key], 1, 4, value => check(value, 220)));
}

function validStep(step) {
  return step && isText(step.text, 300) && ['near', 'later'].includes(step.phase) &&
    ['free', 'funded', 'paid', 'check'].includes(step.cost);
}

export function profileMarkdown(profile) {
  return profile.map(({ id, category, text }) => {
    const flattened = text.trim().replace(/\s+/g, ' ');
    return '- ' + id + ' (' + category + '): ' + flattened.replace(/[\\`*_{}\[\]()#+!<>|]/g, '\\$&');
  }).join('\n');
}

const genderLabel = /^(?:(?:(?:cis(?:gender)?|trans(?:gender)?) )?(?:woman|man|female|male|girl|boy)|(?:non[- ]?binary|genderqueer|agender|transgender|cisgender)(?: person)?)$/;
const ageStatement = /^(?:(?:i am|i'm|(?:my )?age is) |(?:my )?age:\s*)\d{1,3}(?:[ -]years?[ -]old)?$|^\d{1,3}[ -]years?[ -]old$/;

function isDemographicOnly(text) {
  const clauses = text.toLowerCase().replace(/\u2019/g, "'").split(/[.!?;\n]+|\s+and\s+/)
    .map(clause => clause.trim().replace(/\s+/g, ' ')).filter(Boolean);

  return clauses.length > 0 && clauses.every(clause => {
    const identity = clause.replace(/^(?:(?:i am|i'm|i identify as) |(?:my )?gender(?: is |:\s*))(?:an? )?/, '');
    return genderLabel.test(identity) || ageStatement.test(clause);
  });
}

function prepareInput(name, payload) {
  requireThat(payload && typeof payload === 'object', 'Missing request details.');
  if (name === 'interview') {
    const { topic, nextTopic, question, answer } = payload;
    requireThat(categories.includes(topic) && (nextTopic === null || categories.includes(nextTopic)) &&
      isText(question, 300) && isText(answer, 2000), 'Enter an answer of up to 2,000 characters.');
    return { topic, nextTopic, question, answer };
  }

  const profile = payload.profile;
  requireThat(listOf(profile, 1, 60, item => item && isText(item.id, 64) &&
    categories.includes(item.category) && isText(item.text, 1000)), 'Review at least one profile detail first.');
  requireThat(new Set(profile.map(item => item.id)).size === profile.length, 'Profile details must have unique IDs.');
  const cleanProfile = profile.map(({ id, category, text }) => ({ id, category, text }));
  const evidenceProfile = name === 'options'
    ? cleanProfile.filter(({ text }) => !isDemographicOnly(text))
    : cleanProfile;
  const input = { profile: evidenceProfile, profileMarkdown: profileMarkdown(evidenceProfile) };
  if (name === 'options') return input;
  const option = payload.option;
  requireThat(validOption(option, isText), 'Choose a complete career option.');
  const { title, overview, qualifications, roles, progression } = option;
  input.option = { title, overview, qualifications, roles, progression };
  if (name === 'revision') {
    requireThat(isText(payload.request, 1000), 'Describe how you would like the roadmap to change.');
    requireThat(isText(payload.summary, 500), 'The roadmap needs a summary.');
    requireThat(listOf(payload.steps, 0, 24, step => validStep(step) && isText(step.id, 64)), 'The roadmap has invalid steps.');
    input.request = payload.request;
    input.summary = payload.summary;
    input.steps = payload.steps.map(({ id, text, phase, cost }) => ({ id, text, phase, cost }));
  }
  return input;
}

function validInterview(result, input) {
  if (!optionalText(result.quote, 1000) || !optionalText(result.nextQuestion, 300) ||
      !listOf(result.suggestions, 0, 3, value => guidance(value, 80))) return false;
  if (result.quote && !input.answer.includes(result.quote)) return false;
  const needsQuestion = !result.quote || input.nextTopic !== null;
  return needsQuestion
    ? guidance(result.nextQuestion, 300) && /^[^?]+\?(?:\s[^?]+)?$/.test(result.nextQuestion.trim())
    : result.nextQuestion === '';
}

function validOptions(result, input) {
  if (Array.isArray(result.options) && result.options.length === 0) return true;
  const evidence = new Map(input.profile.map(item => [item.id, item]));
  if (!listOf(result.options, 3, 3, option => validOption(option, guidance) &&
      guidance(option.why, 400) && listOf(option.evidenceIds, 1, 3, id => evidence.has(id)))) return false;
  const normalize = value => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const distinctTitles = new Set(result.options.map(option => normalize(option.title)));
  const distinctRoles = new Set(result.options.map(option => option.roles.map(normalize).sort().join('|')));
  return distinctTitles.size === 3 && distinctRoles.size === 3;
}

function validPlan(result, input) {
  if (!guidance(result.summary, 500) ||
      !listOf(result.steps, 2, 6, step => validStep(step) && noLinks(step.text) &&
        optionalText(step.existingId, 64))) return false;
  const phases = new Set(result.steps.map(step => step.phase));
  const reused = result.steps.filter(step => step.existingId);
  const existing = new Map((input.steps ?? []).map(step => [step.id, step]));
  const freeOnly = requiresFreeSteps(input.profile);
  return phases.size === 2 && new Set(reused.map(step => step.existingId)).size === reused.length &&
    reused.every(step => {
      const match = existing.get(step.existingId);
      return match?.text === step.text && match.phase === step.phase;
    }) && (!freeOnly || result.steps.every(step => ['free', 'funded'].includes(step.cost) &&
      !/\b(?:pay(?:ing)? (?:for|a fee)|buy (?:a|the)|purchase (?:a|the)|enrol in a paid)\b/i.test(step.text)));
}

export async function runWorkflow(name, payload, model) {
  const workflow = Object.hasOwn(workflows, name) && workflows[name];
  requireThat(workflow, 'Unknown workflow.');
  const input = prepareInput(name, payload);
  if (name === 'options' && !input.profile.length) return { options: [] };
  const result = await model.generate(name, workflow, input);
  const validate = name === 'interview' ? validInterview : name === 'options' ? validOptions : validPlan;
  const declinedRevision = name === 'revision' && result?.summary === '' &&
    Array.isArray(result.steps) && result.steps.length === 0;
  if (!declinedRevision && (!result || typeof result !== 'object' || !validate(result, input))) {
    throw new ModelOutputError('The mentor returned an incomplete or unsupported draft. Please try again.');
  }
  return result;
}

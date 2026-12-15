import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { fixtureModel } from './fixture.js';
import { ModelRateLimitError, mistralModel, openAIModel, openRouterModel } from './model.js';
import { runWorkflow, workflows, ValidationError, ModelOutputError } from './workflows.js';

const staticFiles = new Map([
  ['/', ['index.html', 'text/html']],
  ...['app', 'session', 'view'].map(name => ['/' + name + '.js', [name + '.js', 'text/javascript']]),
  ...['styles', 'polish', 'mvp'].map(name => ['/' + name + '.css', [name + '.css', 'text/css']]),
]);
const setHeaders = (response, type) => {
  response.setHeader('Content-Type', type + '; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
};

function json(response, status, payload) {
  setHeaders(response, 'application/json');
  response.writeHead(status).end(JSON.stringify(payload));
}

async function requestBody(request) {
  if (!(request.headers['content-type'] ?? '').startsWith('application/json')) {
    throw new ValidationError('Send a JSON request.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 100_000) {
      // Drain the rest so the browser can still receive the validation response.
      chunks.length = 0;
    } else {
      chunks.push(chunk);
    }
  }
  if (size > 100_000) throw new ValidationError('The request is too large.');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ValidationError('Send a valid JSON request.');
  }
}

export function createMentorServer({ model, mode }) {
  return createServer(async (request, response) => {
    const path = (request.url ?? '/').split('?')[0];
    try {
      if (request.method === 'GET' && path === '/api/config') {
        return json(response, 200, { mode });
      }
      if (request.method === 'GET' && staticFiles.has(path)) {
        const [file, type] = staticFiles.get(path);
        const content = await readFile(new URL('../public/' + file, import.meta.url));
        setHeaders(response, type);
        return response.writeHead(200).end(content);
      }
      const name = path.slice('/api/'.length);
      if (request.method === 'POST' && path.startsWith('/api/') && Object.hasOwn(workflows, name)) {
        const payload = await requestBody(request);
        return json(response, 200, await runWorkflow(name, payload, model));
      }
      return json(response, 404, { error: 'This page or action is unavailable.' });
    } catch (error) {
      if (error instanceof ValidationError) return json(response, 400, { error: error.message });
      if (error instanceof ModelRateLimitError) return json(response, 429, { error: error.message });
      if (error instanceof ModelOutputError) return json(response, 502, { error: error.message });
      return json(response, 503, { error: 'Career Mentor couldn’t complete that request. Your work is still here. Please try again.' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.env.MENTOR_MODE ?? 'fixture';
  if (!['live', 'fixture'].includes(mode)) throw new Error('MENTOR_MODE must be live or fixture.');
  let model = fixtureModel;
  if (mode === 'live') {
    const provider = process.env.MENTOR_PROVIDER ?? (process.env.OPENROUTER_API_KEY ? 'openrouter' : 'openai');
    if (provider === 'mistral') {
      if (!process.env.MISTRAL_API_KEY || !process.env.OPENROUTER_API_KEY) {
        throw new Error('Set MISTRAL_API_KEY and OPENROUTER_API_KEY to use Mistral with the free fallback.');
      }
      model = mistralModel({
        key: process.env.MISTRAL_API_KEY,
        model: process.env.MISTRAL_MODEL,
        fallback: openRouterModel({ key: process.env.OPENROUTER_API_KEY, model: process.env.OPENROUTER_MODEL }),
      });
    } else if (provider === 'openrouter' && process.env.OPENROUTER_API_KEY) {
      model = openRouterModel({ key: process.env.OPENROUTER_API_KEY, model: process.env.OPENROUTER_MODEL });
    } else if (provider === 'openai' && process.env.OPENAI_API_KEY) {
      model = openAIModel({ key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL ?? 'gpt-4.1-mini' });
    } else {
      throw new Error('Set MENTOR_PROVIDER to mistral, openrouter or openai and provide the required API keys.');
    }
  }
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 4173);
  createMentorServer({ model, mode }).listen(port, host, () => {
    console.log('Career Mentor (' + mode + ') at http://' + host + ':' + port);
  });
}

import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = path.join(projectRoot, 'src', 'data', 'curriculum.json');
const lessonsDirectory = path.join(projectRoot, 'src', 'content', 'lessons');
const port = Number(process.env.CONTENT_EDITOR_PORT ?? 4322);
const expectedHost = `127.0.0.1:${port}`;
const allowedOrigins = new Set(
  (process.env.ASTRO_DEV_ORIGINS ?? 'http://localhost:4321,http://127.0.0.1:4321')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);
const maxMarkdownBytes = 5 * 1024 * 1024;
const maxRequestBytes = 12 * 1024 * 1024;
const topicIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error('CONTENT_EDITOR_PORT must be an integer between 1024 and 65535');
}

await mkdir(lessonsDirectory, { recursive: true });

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(response, status, value, origin) {
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  };
  if (origin && allowedOrigins.has(origin)) {
    headers['access-control-allow-origin'] = origin;
    headers.vary = 'Origin';
  }
  response.writeHead(status, headers);
  response.end(JSON.stringify(value));
}

function assertLocalRequest(request) {
  if (request.headers.host !== expectedHost) {
    throw new RequestError(403, `Use the local file API at http://${expectedHost}`);
  }

  const origin = request.headers.origin;
  if (origin && !allowedOrigins.has(origin)) {
    throw new RequestError(403, 'Requests must come from the local Astro development site');
  }
  return origin;
}

async function readJson(request) {
  if (!request.headers['content-type']?.startsWith('application/json')) {
    throw new RequestError(415, 'Expected an application/json request');
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxRequestBytes) {
      throw new RequestError(413, 'Markdown file is too large');
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new RequestError(400, 'Request body must contain valid JSON');
  }
}

async function readCurriculumTopic(topicId) {
  if (typeof topicId !== 'string' || !topicIdPattern.test(topicId)) {
    throw new RequestError(400, 'A valid topic ID is required');
  }

  let domains;
  try {
    domains = JSON.parse(await readFile(catalogPath, 'utf8'));
  } catch (error) {
    throw new Error(`Could not read curriculum JSON: ${error.message}`);
  }
  const topic = domains.flatMap((domain) => domain.subjects).find((item) => item.id === topicId);
  if (!topic) throw new RequestError(404, `Topic is not in the curriculum: ${topicId}`);
  return topic;
}

function lessonStatus(markdown) {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(markdown)?.[1];
  const status = frontmatter?.match(/^status:\s*["']?([a-z-]+)["']?\s*(?:#.*)?$/im)?.[1]?.toLowerCase() ?? 'draft';
  return {
    status,
    published: status === 'reviewed' || status === 'available',
  };
}

async function atomicWrite(filePath, contents) {
  const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryPath, contents, 'utf8');
    await rename(temporaryPath, filePath);
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }
}

async function getLesson(topicId) {
  await readCurriculumTopic(topicId);
  const filePath = path.join(lessonsDirectory, `${topicId}.md`);
  try {
    const markdown = await readFile(filePath, 'utf8');
    return { exists: true, ...lessonStatus(markdown) };
  } catch (error) {
    if (error.code === 'ENOENT') return { exists: false, status: 'draft', published: false };
    throw error;
  }
}

async function saveLesson(payload) {
  const { topicId, content } = payload ?? {};
  await readCurriculumTopic(topicId);
  if (typeof content !== 'string' || !content.trim()) {
    throw new RequestError(400, 'Markdown content cannot be empty');
  }
  if (Buffer.byteLength(content, 'utf8') > maxMarkdownBytes) {
    throw new RequestError(413, 'Markdown files must be smaller than 5 MB');
  }

  const filePath = path.join(lessonsDirectory, `${topicId}.md`);
  await atomicWrite(filePath, content);
  return { exists: true, ...lessonStatus(content) };
}

async function deleteLesson(topicId) {
  await readCurriculumTopic(topicId);
  const filePath = path.join(lessonsDirectory, `${topicId}.md`);
  try {
    await rm(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') throw new RequestError(404, `No Markdown file exists for ${topicId}`);
    throw error;
  }
  return { exists: false, status: 'draft', published: false };
}

const server = createServer(async (request, response) => {
  let origin;
  try {
    origin = assertLocalRequest(request);
    const requestUrl = new URL(request.url ?? '/', `http://${expectedHost}`);

    if (request.method === 'OPTIONS') {
      if (!origin) throw new RequestError(403, 'A local Astro site origin is required');
      response.writeHead(204, {
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
        'access-control-allow-headers': 'content-type',
        'access-control-max-age': '600',
        vary: 'Origin',
      });
      response.end();
      return;
    }

    if (requestUrl.pathname !== '/api/lesson') {
      sendJson(response, 404, { error: 'Not found' }, origin);
      return;
    }

    const topicId = requestUrl.searchParams.get('topicId');
    if (request.method === 'GET') {
      sendJson(response, 200, await getLesson(topicId), origin);
      return;
    }

    if (request.method === 'POST') {
      sendJson(response, 200, await saveLesson(await readJson(request)), origin);
      return;
    }

    if (request.method === 'DELETE') {
      sendJson(response, 200, await deleteLesson(topicId), origin);
      return;
    }

    sendJson(response, 405, { error: 'Method not allowed' }, origin);
  } catch (error) {
    const status = error instanceof RequestError ? error.status : 500;
    if (status === 500) console.error(error);
    sendJson(response, status, { error: error.message || 'An unexpected file API error occurred' }, origin);
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Local Markdown file API: http://${expectedHost}`);
  console.log('Only topic Markdown files can be uploaded, replaced, or deleted.');
});

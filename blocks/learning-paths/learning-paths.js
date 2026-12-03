import fetchRecordingCatalog from '../../utils/recordings-data.js';
import {
  resolveLearningPaths, readProgress, saveProgress, learningPathUrl, learningTalkUrl,
  normalizeTitle,
} from '../../utils/learning-paths.js';
import updatePageMetadata from '../../utils/metadata.js';
import { loadCSS } from '../../scripts/aem.js';
import appendSpeakerLinks from '../../utils/recording-speakers.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function link(text, href, className = '') {
  const anchor = node('a', className, text);
  anchor.href = href;
  return anchor;
}

function progressText(path, completed) {
  return `${completed.size} of ${path.steps.length} talks complete`;
}

function nextRecording(path, completed) {
  return path.steps.find((step) => step.recording && !completed.has(step.id))?.recording
    || path.steps.find((step) => step.recording)?.recording;
}

function storageText(persistent) {
  return persistent ? 'Progress is saved in this browser, not across devices.'
    : 'Progress cannot be saved in this browser. Changes last on this page only.';
}

function buildCard(path, compact) {
  const card = node('li', 'learning-paths-card');
  const state = readProgress(path);
  const available = path.steps.filter((step) => step.recording).length;
  const meta = node('p', 'learning-paths-meta', `${path.topic} / ${path.steps.length} talks`);
  const heading = node(compact ? 'h3' : 'h2', 'learning-paths-card-title');
  heading.append(link(path.title, learningPathUrl(path)));
  const description = node('p', 'learning-paths-description', path.description);
  const progress = node('p', 'learning-paths-card-progress', progressText(path, state.completed));
  const action = link(
    state.completed.size ? 'Continue path' : 'Explore path',
    learningPathUrl(path),
    'learning-paths-card-action',
  );
  const remaining = path.steps.some((step) => step.recording && !state.completed.has(step.id));
  if (available && !remaining) action.textContent = 'Review path';
  card.append(meta, heading, description, progress);
  if (available < path.steps.length) {
    card.append(node('p', 'learning-paths-note', `${path.steps.length - available} talks currently unavailable.`));
  }
  card.append(action);
  return card;
}

function buildCatalog(block, paths, compact) {
  if (!compact) {
    block.append(link('Back to recordings', '/recordings', 'learning-paths-back'));
    block.append(node(document.querySelector('main h1') ? 'h2' : 'h1', '', 'Learning paths'));
    updatePageMetadata({
      title: 'Learning paths | Tech Council',
      description: 'Follow curated sequences of Tech Council talks and practical resources.',
      canonical: new URL('/recordings?view=paths', window.location.origin).href,
    });
  }
  block.append(node('p', 'learning-paths-intro', 'Follow a focused sequence of talks, then put what you learn into practice.'));
  const list = node('ul', 'learning-paths-grid');
  paths.forEach((path) => list.append(buildCard(path, compact)));
  block.append(list);
}

function buildPath(block, path) {
  const state = readProgress(path);
  const back = link('All learning paths', '/recordings?view=paths', 'learning-paths-back');
  const heading = node(document.querySelector('main h1') ? 'h2' : 'h1', '', path.title);
  const intro = node('p', 'learning-paths-intro', path.description);
  block.append(back, heading, intro);
  const layout = node('div', 'learning-paths-detail-layout');
  const steps = node('ol', 'learning-paths-steps');
  const sidebar = node('aside', 'learning-paths-overview');
  sidebar.setAttribute('aria-label', 'Learning path progress and resources');
  sidebar.append(node('h2', '', 'Your progress'));
  const count = node('p', 'learning-paths-count');
  const progress = node('progress', 'learning-paths-progress');
  progress.max = path.steps.length;
  progress.setAttribute('aria-label', 'Learning path completion');
  const next = link('', '#', 'button learning-paths-continue');
  const storage = node('p', 'learning-paths-note');
  const status = node('p', 'visually-hidden');
  status.setAttribute('role', 'status');
  const reset = node('button', 'learning-paths-reset', 'Reset progress');
  reset.type = 'button';
  const refresh = () => {
    count.textContent = progressText(path, state.completed);
    progress.value = state.completed.size;
    storage.textContent = storageText(state.persistent);
    const recording = nextRecording(path, state.completed);
    const remaining = path.steps.some((step) => step.recording && !state.completed.has(step.id));
    next.hidden = !recording;
    if (recording) next.href = learningTalkUrl(path, recording);
    next.textContent = !remaining ? 'Review path'
      : `${state.completed.size ? 'Continue' : 'Start'} path`;
    reset.hidden = !state.completed.size;
  };
  path.steps.forEach((step, index) => {
    const item = node('li', 'learning-paths-step');
    const number = node('span', 'learning-paths-step-number', String(index + 1));
    number.setAttribute('aria-hidden', 'true');
    const body = node('div', 'learning-paths-step-body');
    const title = node('h2', 'learning-paths-step-title');
    const label = node('label', 'learning-paths-completion');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = state.completed.has(step.id);
    checkbox.dataset.step = step.id;
    checkbox.setAttribute('aria-label', `Mark ${step.title} as complete`);
    if (step.recording) {
      title.append(link(step.recording.title, learningTalkUrl(path, step.recording)));
      const speaker = String(step.recording.speaker || '').trim();
      if (speaker && speaker !== '0') {
        const byline = node('p', 'learning-paths-speaker');
        appendSpeakerLinks(byline, step.recording);
        body.append(byline);
      }
    } else {
      title.textContent = step.title;
      checkbox.disabled = true;
      body.append(node('p', 'learning-paths-note', 'This talk is currently unavailable.'));
    }
    body.prepend(title);
    label.append(checkbox, document.createTextNode('Completed'));
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) state.completed.add(step.id);
      else state.completed.delete(step.id);
      state.persistent = saveProgress(path, state.completed);
      refresh();
      status.textContent = `${step.title} marked ${checkbox.checked ? 'complete' : 'incomplete'}. ${count.textContent}.`;
    });
    item.append(number, body, label);
    steps.append(item);
  });
  reset.addEventListener('click', () => {
    state.completed.clear();
    state.persistent = saveProgress(path, state.completed);
    steps.querySelectorAll('input').forEach((input) => { input.checked = false; });
    refresh();
    status.textContent = 'Progress reset for this learning path.';
    steps.querySelector('input:not(:disabled)')?.focus();
  });
  sidebar.append(count, progress, next, storage, reset);
  const tools = node('div', 'learning-paths-tools');
  tools.append(node('h2', '', 'Put it into practice'));
  const toolList = node('ul');
  path.tools.forEach((title) => {
    const item = node('li');
    item.append(link(title, `/resources?${new URLSearchParams({ q: title })}`));
    toolList.append(item);
  });
  tools.append(toolList);
  sidebar.append(tools);
  layout.append(steps, sidebar);
  block.append(layout, status);
  refresh();
  updatePageMetadata({
    title: `${path.title} | Learning paths`,
    description: path.description,
    canonical: new URL(learningPathUrl(path), window.location.origin).href,
  });
}

export async function addLearningContext(block, recordings) {
  const params = new URLSearchParams(window.location.search);
  const path = resolveLearningPaths(recordings).find((item) => item.id === params.get('path'));
  const step = path?.steps.find((item) => item.recording
    && normalizeTitle(item.recording.title) === normalizeTitle(params.get('talk')));
  const article = block.querySelector('.recordings-detail');
  if (!step || !article) return;
  await loadCSS('/blocks/learning-paths/learning-paths.css');
  const state = readProgress(path);
  const context = node('section', 'learning-paths-context');
  context.setAttribute('aria-label', 'Learning path');
  const text = node('div');
  text.append(link(path.title, learningPathUrl(path)));
  const count = node('p', 'learning-paths-note');
  text.append(count);
  const complete = node('button', 'button secondary');
  complete.type = 'button';
  const nextStep = path.steps.slice(path.steps.indexOf(step) + 1)
    .find((item) => item.recording);
  const update = () => {
    const done = state.completed.has(step.id);
    complete.textContent = done ? 'Mark incomplete' : 'Mark as complete';
    complete.setAttribute('aria-pressed', String(done));
    count.textContent = `Talk ${path.steps.indexOf(step) + 1} of ${path.steps.length}. ${progressText(path, state.completed)}.`;
  };
  const status = node('p', 'learning-paths-note', storageText(state.persistent));
  status.setAttribute('role', 'status');
  complete.addEventListener('click', () => {
    if (state.completed.has(step.id)) state.completed.delete(step.id);
    else state.completed.add(step.id);
    state.persistent = saveProgress(path, state.completed);
    update();
    const message = state.completed.has(step.id) ? 'Marked complete.' : 'Marked incomplete.';
    status.textContent = `${message} ${storageText(state.persistent)}`;
  });
  context.append(text, complete);
  context.append(link(
    nextStep ? 'Next talk' : 'View path',
    nextStep ? learningTalkUrl(path, nextStep.recording) : learningPathUrl(path),
    'learning-paths-next',
  ), status);
  const back = article.querySelector('.recordings-back');
  if (back) {
    back.href = learningPathUrl(path);
    const icon = back.firstElementChild;
    back.replaceChildren(...(icon ? [icon] : []), 'Back to learning path');
    back.after(context);
  } else article.prepend(context);
  update();
}

export default async function decorate(block) {
  const compact = block.classList.contains('compact');
  block.setAttribute('aria-busy', 'true');
  block.replaceChildren(node('p', 'learning-paths-loading', 'Loading learning paths...'));
  try {
    const recordings = block.learningPathsData ?? await fetchRecordingCatalog();
    if (!recordings.length) throw new Error('No recordings are currently available.');
    const paths = resolveLearningPaths(recordings);
    const selected = compact ? '' : new URLSearchParams(window.location.search).get('path');
    block.replaceChildren();
    const path = paths.find((item) => item.id === selected);
    if (selected && !path) {
      block.append(node('p', 'learning-paths-notice', 'This learning path could not be found. Explore the available paths below.'));
    }
    if (path) buildPath(block, path);
    else buildCatalog(block, paths, compact);
  } catch {
    const message = node('p', '', 'Learning paths are currently unavailable. Please try again or browse recordings.');
    message.setAttribute('role', 'status');
    const retry = node('button', 'button secondary', 'Retry learning paths');
    retry.type = 'button';
    retry.addEventListener('click', async () => {
      delete block.learningPathsData;
      await decorate(block);
      const target = block.querySelector('h1, h2, button');
      target?.setAttribute('tabindex', '-1');
      target?.focus();
    });
    block.replaceChildren(message, retry, link('Browse recordings', '/recordings', 'learning-paths-back'));
  } finally {
    block.removeAttribute('aria-busy');
  }
}

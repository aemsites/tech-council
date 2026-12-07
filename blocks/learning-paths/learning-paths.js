import fetchRecordingCatalog from '../../utils/recordings-data.js';
import {
  resolveLearningPaths, learningPathUrl, learningTalkUrl,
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

function buildCard(path, compact) {
  const card = node('li', 'learning-paths-card');
  const available = path.steps.filter((step) => step.recording).length;
  const meta = node('p', 'learning-paths-meta', `${path.topic} / ${path.steps.length} talks`);
  const heading = node(compact ? 'h3' : 'h2', 'learning-paths-card-title');
  heading.append(link(path.title, learningPathUrl(path)));
  const description = node('p', 'learning-paths-description', path.description);
  const action = link(
    'Explore collection',
    learningPathUrl(path),
    'learning-paths-card-action',
  );
  card.append(meta, heading, description);
  if (available < path.steps.length) {
    card.append(node('p', 'learning-paths-note', `${path.steps.length - available} talks currently unavailable.`));
  }
  card.append(action);
  return card;
}

function buildCatalog(block, paths, compact) {
  if (!compact) {
    block.append(link('Back to recordings', '/recordings', 'learning-paths-back'));
    block.append(node(document.querySelector('main h1') ? 'h2' : 'h1', '', 'Talk collections'));
    updatePageMetadata({
      title: 'Talk collections | Tech Council',
      description: 'Explore Tech Council talks grouped by shared topics, with related resources.',
      canonical: new URL('/recordings?view=collections', window.location.origin).href,
    });
  }
  block.append(node('p', 'learning-paths-intro', 'Explore related talks grouped by topic. Pick any talk that interests you, in any order.'));
  const list = node('ul', 'learning-paths-grid');
  paths.forEach((path) => list.append(buildCard(path, compact)));
  block.append(list);
}

function buildPath(block, path) {
  const back = link('All talk collections', '/recordings?view=collections', 'learning-paths-back');
  const heading = node(document.querySelector('main h1') ? 'h2' : 'h1', '', path.title);
  const intro = node('p', 'learning-paths-intro', path.description);
  block.append(back, heading, intro);
  const layout = node('div', 'learning-paths-detail-layout');
  const steps = node('ul', 'learning-paths-steps');
  steps.setAttribute('aria-label', 'Talks in this collection');
  const sidebar = node('aside', 'learning-paths-overview');
  sidebar.setAttribute('aria-label', 'Related resources');
  sidebar.append(node('p', 'learning-paths-count', `${path.steps.length} related talks`));
  sidebar.append(node('p', 'learning-paths-note', 'Browse these talks in any order.'));
  path.steps.forEach((step) => {
    const item = node('li', 'learning-paths-step');
    const body = node('div', 'learning-paths-step-body');
    const title = node('h2', 'learning-paths-step-title');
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
      body.append(node('p', 'learning-paths-note', 'This talk is currently unavailable.'));
    }
    body.prepend(title);
    item.append(body);
    steps.append(item);
  });
  const tools = node('div', 'learning-paths-tools');
  tools.append(node('h2', '', 'Related resources'));
  const toolList = node('ul');
  path.tools.forEach((title) => {
    const item = node('li');
    item.append(link(title, `/resources?${new URLSearchParams({ q: title })}`));
    toolList.append(item);
  });
  tools.append(toolList);
  sidebar.append(tools);
  layout.append(steps, sidebar);
  block.append(layout);
  updatePageMetadata({
    title: `${path.title} | Talk collections`,
    description: path.description,
    canonical: new URL(learningPathUrl(path), window.location.origin).href,
  });
}

export async function addLearningContext(block, recordings) {
  const params = new URLSearchParams(window.location.search);
  const path = resolveLearningPaths(recordings)
    .find((item) => item.id === (params.get('collection') ?? params.get('path')));
  const step = path?.steps.find((item) => item.recording
    && normalizeTitle(item.recording.title) === normalizeTitle(params.get('talk')));
  const article = block.querySelector('.recordings-detail');
  if (!step || !article) return;
  await loadCSS('/blocks/learning-paths/learning-paths.css');
  const context = node('section', 'learning-paths-context');
  context.setAttribute('aria-label', 'Talk collection');
  const text = node('div');
  text.append(link(path.title, learningPathUrl(path)));
  text.append(node('p', 'learning-paths-note', 'Part of this talk collection. Explore related talks in any order.'));
  context.append(text);
  context.append(link(
    'View collection',
    learningPathUrl(path),
    'learning-paths-card-action',
  ));
  const back = article.querySelector('.recordings-back');
  if (back) {
    back.href = learningPathUrl(path);
    const icon = back.firstElementChild;
    back.replaceChildren(...(icon ? [icon] : []), 'Back to collection');
    back.after(context);
  } else article.prepend(context);
}

export default async function decorate(block) {
  const compact = block.classList.contains('compact');
  block.setAttribute('aria-busy', 'true');
  block.replaceChildren(node('p', 'learning-paths-loading', 'Loading talk collections...'));
  try {
    const recordings = block.learningPathsData ?? await fetchRecordingCatalog();
    if (!recordings.length) throw new Error('No recordings are currently available.');
    const paths = resolveLearningPaths(recordings);
    const params = new URLSearchParams(window.location.search);
    const selected = compact ? '' : (params.get('collection') ?? params.get('path'));
    block.replaceChildren();
    const path = paths.find((item) => item.id === selected);
    if (selected && !path) {
      block.append(node('p', 'learning-paths-notice', 'This talk collection could not be found. Explore the available collections below.'));
    }
    if (path) buildPath(block, path);
    else buildCatalog(block, paths, compact);
  } catch {
    const message = node('p', '', 'Talk collections are currently unavailable. Please try again or browse recordings.');
    message.setAttribute('role', 'status');
    const retry = node('button', 'button secondary', 'Retry talk collections');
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

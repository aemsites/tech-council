function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export async function fetchAdminDashboards() {
  const response = await fetch('/api/admin/dashboards', {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    let message = 'Admin access could not be verified. Please try again.';
    if (response.status === 401) message = 'Sign in with an approved admin account to continue.';
    if (response.status === 403) message = 'Your account does not have admin access.';
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  const result = await response.json();
  if (!Array.isArray(result?.dashboards) || !result.dashboards.length
    || !result.dashboards.every((item) => item && /^[a-z-]+$/.test(item.id)
      && typeof item.title === 'string' && typeof item.source === 'string'
      && item.source.startsWith('/') && !/[\\\s]/.test(item.source)
      && new URL(item.source, window.location.origin).origin === window.location.origin)) {
    throw new Error('The admin dashboard configuration is unavailable.');
  }
  return result.dashboards;
}

export function showAdminError(block, error, retry) {
  const signedOut = error.status === 401;
  const denied = error.status === 403;
  const state = element('div', 'admin-access-state');
  state.setAttribute('role', signedOut || denied ? 'status' : 'alert');
  let title = 'Administration unavailable';
  if (signedOut) title = 'Sign in to continue';
  if (denied) title = 'Admin access required';
  state.append(element('h2', '', title));
  state.append(element('p', '', denied
    ? 'Your account does not have permission to manage this site.'
    : signedOut ? 'Sign in with an approved admin account to open administration.'
      : 'We could not verify admin access. No dashboard data has been loaded.'));
  const action = element(signedOut ? 'a' : 'button', 'button', signedOut ? 'Sign in' : 'Retry');
  if (signedOut) {
    action.href = `/api/auth/login?rd=${encodeURIComponent(window.location.pathname + window.location.search)}`;
  } else {
    action.type = 'button';
    action.addEventListener('click', retry);
  }
  if (!denied) state.append(action);
  const home = element('a', 'admin-back', 'Back to site');
  home.href = '/';
  state.append(home);
  block.replaceChildren(state);
}

export default async function renderAdminConsole(block, dashboards, renderDataset, authored) {
  block.classList.add('admin-console');
  const heading = element('div', 'admin-heading');
  heading.append(
    element('h1', '', 'Administration'),
    element('p', '', 'Review site content and manage its preview and publication.'),
  );
  const layout = element('div', 'admin-layout');
  const navigation = element('nav', 'admin-navigation');
  navigation.setAttribute('aria-label', 'Administration');
  const requested = new URLSearchParams(window.location.search).get('dashboard');
  const active = dashboards.find(({ id }) => id === requested) || dashboards[0];
  dashboards.forEach((dashboard) => {
    const link = element('a', '', dashboard.title);
    const url = new URL(window.location.href);
    url.searchParams.set('dashboard', dashboard.id);
    url.hash = '';
    link.href = `${url.pathname}${url.search}`;
    if (dashboard === active) link.setAttribute('aria-current', 'page');
    navigation.append(link);
  });
  const workspace = element('div', 'admin-workspace');
  const notice = element('p', 'admin-notice',
    'Content stays in its existing source documents. Preview and publish also require AEM Sidekick permissions.');
  workspace.append(notice);
  const dataset = element('div', `dashboard ${active.id}`);
  const sourceRow = element('div');
  sourceRow.append(element('div', '', active.source));
  dataset.append(sourceRow);
  const authoredEditor = authored.querySelector(':scope > div:nth-child(2) > div a[href]')?.href
    || authored.querySelector(':scope > div:nth-child(2) > div')?.textContent.trim();
  const editorUrl = active.editorUrl || (active.id === 'recordings' ? authoredEditor : '');
  if (editorUrl) {
    const editorRow = element('div');
    editorRow.append(element('div', '', editorUrl));
    dataset.append(editorRow);
  }
  workspace.append(dataset);
  layout.append(navigation, workspace);
  block.replaceChildren(heading, layout);
  await renderDataset(dataset, active);
}

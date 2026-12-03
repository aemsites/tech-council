import decorateDashboard from '../blocks/dashboard/dashboard.js';
import decorateHeader from '../blocks/header/header.js';
import { loadCSS } from '../scripts/aem.js';

// Run in a disposable local preview tab. All admin calls and mutations are intercepted.
export default async function testAdmin() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const originalFetch = window.fetch;
  const originalURL = window.location.href;
  const navMeta = document.querySelector('meta[name="nav"]');
  const previousNav = navMeta?.content;
  const meta = navMeta || document.createElement('meta');
  meta.name = 'nav';
  meta.content = '/tests/admin-nav';
  if (!navMeta) document.head.append(meta);
  const fixture = document.createElement('div');
  fixture.className = 'section';
  document.querySelector('main').append(fixture);
  let status = 200;
  let user = { name: 'Council Admin', email: 'council.admin@example.test', isAdmin: true };
  let sourceReads = 0;
  const writes = [];
  let malformed = false;
  const dashboards = [
    { id: 'recordings', title: 'Recordings', source: '/tests/admin-recordings.json' },
    { id: 'events', title: 'Events', source: '/tests/admin-events.json' },
    {
      id: 'communities', title: 'Communities', source: '/tests/admin-communities.plain.html',
      format: 'communities', publishPath: '/fragments/communities-fragment',
    },
    { id: 'resources', title: 'Resources / tools', source: '/tests/admin-tools.json' },
  ];
  window.fetch = async (input, options) => {
    const url = new URL(input, window.location.origin);
    if (options?.method?.toUpperCase() === 'POST') {
      assert(url.origin === 'https://admin.hlx.page', 'No unexpected mutation is allowed');
      writes.push(url.pathname);
      return Response.json({ preview: { status: 200 }, live: { status: 200 } });
    }
    if (url.pathname === '/tests/admin-nav.plain.html') {
      return new Response('<div><p><a href="/">Tech Council</a></p></div><div><ul><li><a href="/recordings">Recordings</a></li></ul></div><div></div>');
    }
    if (url.pathname === '/api/me') {
      return status === 401 ? new Response(null, { status }) : Response.json(user);
    }
    if (url.pathname === '/api/admin/dashboards') {
      return status === 200 ? Response.json(malformed ? {} : { dashboards })
        : new Response(null, { status });
    }
    if (url.pathname.startsWith('/tests/admin-')) {
      sourceReads += 1;
      if (url.pathname.endsWith('.html')) {
        return new Response('<div class="communities-card-list"><div><div><strong>Fixture community</strong></div><div><ul><li>Council lead</li></ul><a href="https://example.test/channel">Channel</a></div></div><div><div>Add community</div></div></div>');
      }
      return Response.json({ data: [{ title: 'Fixture content', count: 0, visible: false, tags: ['MCP'] }] });
    }
    return originalFetch(input, options);
  };
  const makeBlock = () => {
    const block = document.createElement('div');
    block.className = 'dashboard recordings';
    block.innerHTML = '<div><div>/tests/admin-recordings.json</div></div><div><div><a href="https://example.test/workbook">Workbook</a></div></div>';
    fixture.replaceChildren(block);
    return block;
  };
  try {
    await Promise.all(['dashboard', 'header'].map((name) => loadCSS(`/blocks/${name}/${name}.css`)));
    window.history.replaceState({}, '', '/admin/dashboard');
    for (const deniedStatus of [401, 403, 503]) {
      status = deniedStatus;
      const before = sourceReads;
      const block = makeBlock();
      await decorateDashboard(block);
      assert(sourceReads === before, `HTTP ${status} must not fetch dashboard records`);
      assert(!block.querySelector('table, .dashboard-publishing'), 'Denied access exposes no data or publishing controls');
      assert(Boolean(block.querySelector('a[href^="/api/auth/login"]')) === (status === 401), 'Only a signed-out state offers sign in');
    }
    status = 200;
    malformed = true;
    const broken = makeBlock();
    const before = sourceReads;
    await decorateDashboard(broken);
    assert(sourceReads === before && broken.querySelector('.admin-access-state'), 'Invalid API responses fail closed');
    malformed = false;
    for (const { id } of dashboards) {
      window.history.replaceState({}, '', `/admin/dashboard?dashboard=${id}`);
      const block = makeBlock();
      await decorateDashboard(block);
      assert(block.querySelectorAll('.admin-navigation a').length === 4, 'All four modules are reachable');
      assert(block.querySelector('.admin-navigation [aria-current="page"]').href.includes(`dashboard=${id}`), 'The current module is identified');
      assert(block.querySelector('tbody tr'), `${id} loads its real source format`);
      assert(!block.querySelector('.admin-navigation a[href*="example.test"]'), 'Dashboard navigation stays on this site');
      if (id === 'communities') {
        assert(block.querySelectorAll('tbody tr').length === 1, 'Config rows are not community records');
        assert(block.textContent.includes('Fixture community'), 'The authored community directory is parsed');
        block.querySelector('[data-action="preview"]').click();
        await new Promise((resolve) => { setTimeout(resolve, 20); });
        assert(writes.at(-1) === '/preview/aemsites/tech-council/main/fragments/communities-fragment', 'Community preview targets its fragment, not the page index');
      } else {
        assert(block.textContent.includes('false') && block.textContent.includes('0'), 'Falsy field values remain visible');
        const search = block.querySelector('input[type="search"]');
        search.value = 'unmatched fixture';
        search.dispatchEvent(new Event('input'));
        assert(block.querySelector('tbody tr').hidden, 'All-field search filters records');
      }
      if (id === 'recordings') {
        assert(block.querySelector('.dashboard-edit')?.href === 'https://example.test/workbook', 'Existing authored workbook access is preserved');
      }
      const previousWrites = writes.length;
      status = 403;
      block.querySelector('[data-action="live"]').click();
      await new Promise((resolve) => { setTimeout(resolve, 20); });
      assert(writes.length === previousWrites, 'Revoked admin access prevents publication');
      status = 200;
    }
    const header = document.createElement('header');
    const headerBlock = document.createElement('div');
    header.append(headerBlock);
    fixture.replaceChildren(header);
    for (const adminFlag of [true, false, 'true', undefined]) {
      user = { ...user, isAdmin: adminFlag };
      await decorateHeader(headerBlock);
      await new Promise((resolve) => { setTimeout(resolve, 10); });
      assert(Boolean(header.querySelector('.nav-admin')) === (adminFlag === true), 'Only a strict backend-confirmed admin gets the header button');
    }
    status = 401;
    await decorateHeader(headerBlock);
    await new Promise((resolve) => { setTimeout(resolve, 10); });
    assert(header.querySelector('.nav-signin') && !header.querySelector('.nav-admin'), 'Signed-out navigation remains unchanged');
    return { passed: true, modules: dashboards.length, interceptedWrites: writes.length };
  } finally {
    window.fetch = originalFetch;
    window.history.replaceState({}, '', originalURL);
    if (navMeta) navMeta.content = previousNav;
    else meta.remove();
    fixture.remove();
  }
}

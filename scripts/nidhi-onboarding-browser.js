/* eslint-disable @typescript-eslint/no-unused-expressions -- Playwright CLI evaluates this file as a function expression. */
async page => {
  const config = /* CAPTURE_CONFIG */ null;
  const { origin, output, plan, usernames, password, contextPath } = config;
  const results = [];
  const sessions = new Map();
  const failedRoles = new Map();
  const browser = page.context().browser();
  if (!browser) throw new Error('Playwright CLI did not start a controlled browser');

  async function rolePage(role) {
    if (failedRoles.has(role)) throw new Error(failedRoles.get(role));
    if (sessions.has(role)) return sessions.get(role);
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-IN' });
    try {
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        return url.origin === origin ? route.continue() : route.abort();
      });
      const active = await context.newPage();
      await active.goto(`${origin}/nidhi/login`, { waitUntil: 'domcontentloaded', timeout: 50_000 });
      await active.locator('form[data-hydrated="1"]').waitFor({ timeout: 20_000 });
      await active.locator('#nidhi-username').fill(usernames[role]);
      await active.locator('#nidhi-password').fill(password);
      await Promise.all([
        active.waitForURL(url => url.pathname === '/nidhi/app', { timeout: 35_000 }),
        active.locator('button[type=submit]').click(),
      ]);
      const response = await context.request.get(`${origin}${contextPath}`);
      if (!response.ok()) throw new Error(`Workspace context returned HTTP ${response.status()}`);
      const body = await response.json();
      const workspace = body.data ?? body;
      const permitted = role === 'viewer' ? workspace.isReadOnlyViewer === true :
        role === 'teller' ? workspace.financialAuthority?.teller === true : workspace.financialAuthority?.reviewer === role;
      if (workspace.productionFinancialExecution !== false || workspace.mode !== 'local_demo' || !permitted) {
        throw new Error(`Workspace did not confirm synthetic sandbox authority for ${role}`);
      }
      const errors = [];
      const requestErrors = [];
      active.on('pageerror', error => errors.push(`Page error: ${error.message}`));
      active.on('response', response => {
        const url = new URL(response.url());
        if (url.origin === origin && response.status() >= 500) errors.push(`HTTP ${response.status()} ${url.pathname}`);
        if (url.origin === origin && url.pathname.startsWith('/api/nidhi/') && response.status() >= 400) {
          requestErrors.push(`HTTP ${response.status()} ${url.pathname}`);
        }
      });
      const session = { page: active, context, errors, requestErrors, branch: workspace.activeBranch.code, businessDate: workspace.businessDate };
      sessions.set(role, session);
      return session;
    } catch (error) {
      await context.close();
      failedRoles.set(role, `Unable to establish ${role} sandbox session: ${String(error.message).split('\n')[0]}`);
      throw new Error(failedRoles.get(role));
    }
  }

  try {
    for (const screen of plan) {
      let session;
      try {
        session = await rolePage(screen.role);
        const active = session.page;
        session.errors.length = 0;
        session.requestErrors.length = 0;
        const expected = new URL(screen.path, origin);
        const response = await active.goto(expected.href, { waitUntil: 'domcontentloaded', timeout: 70_000 }).catch(error => {
          if (!String(error.message).includes('ERR_ABORTED')) throw error;
          return active.goto(expected.href, { waitUntil: 'domcontentloaded', timeout: 45_000 });
        });
        if ((response && !response.ok()) || new URL(active.url()).pathname !== expected.pathname) {
          throw new Error(`Expected ${expected.pathname}, received HTTP ${response?.status() ?? 'unknown'}`);
        }
        const main = active.locator('main').first();
        await main.waitFor({ timeout: 8_000 });
        if (await main.getByText(/access denied|admin access required|administrator access required/i).count()) {
          throw new Error(`Screen denied ${screen.role} access`);
        }
        if (screen.actions?.length) await active.waitForLoadState('networkidle', { timeout: 12_000 });
        for (const action of screen.actions ?? []) {
          const control = action.tab === undefined
            ? main.getByRole('button', { name: action.button, exact: action.exact ?? true }).first()
            : main.getByRole('tab', { name: action.tab, exact: false }).first();
          await control.click({ timeout: 7_000 });
        }
        const target = active.locator(screen.target).first();
        await target.waitFor({ timeout: 12_000 });
        if (screen.evidence) await main.getByText(screen.evidence, { exact: false }).first().waitFor({ timeout: 6_000 });
        if (screen.selectedValue && !await main.locator('select:visible').evaluateAll(
          (selects, value) => selects.some(select => select.value === value), screen.selectedValue,
        )) throw new Error(`Expected selected value ${screen.selectedValue}`);
        const phase5Tab = expected.searchParams.get('phase') === '5' ? expected.searchParams.get('tab') : null;
        if (phase5Tab) {
          await main.getByRole('tab', { selected: true, name: new RegExp(screen.id) }).waitFor({ timeout: 6_000 });
        }
        await active.evaluate(() => document.fonts.ready.then(() => true));
        if (session.errors.length) throw new Error(session.errors[0]);
        await target.evaluate(element => {
          element.scrollIntoView({ block: 'start', inline: 'nearest' });
          const headerBottom = document.querySelector('#topbar')?.getBoundingClientRect().bottom ?? 0;
          const targetTop = element.getBoundingClientRect().top;
          if (targetTop < headerBottom + 12) window.scrollBy(0, targetTop - headerBottom - 12);
        });
        const file = `${screen.id.toLowerCase()}.png`;
        await active.screenshot({ path: `${output}/${file}`, animations: 'disabled', caret: 'hide', style: 'nextjs-portal { display: none !important; }' });
        results.push({ id: screen.id, status: 'captured', file, branch: session.branch, businessDate: session.businessDate });
      } catch (error) {
        const excerpt = String(error.message).split('\n').map(line => line.trim()).filter(Boolean);
        const selector = excerpt.find(line => line.startsWith('waiting for'));
        const detail = [excerpt[0], selector, session?.requestErrors.at(-1)].filter(Boolean).join(' | ');
        results.push({ id: screen.id, status: 'blocked', error: detail });
      }
    }
    return `NIDHI_CAPTURE:${Buffer.from(JSON.stringify(results)).toString('base64')}`;
  } finally {
    await Promise.all([...sessions.values()].map(session => session.context.close()));
  }
}

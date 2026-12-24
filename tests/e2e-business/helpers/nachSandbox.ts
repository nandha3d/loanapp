import assert from 'node:assert/strict';

// Intercept all outbound calls in this isolated test process. Never delegate.
export async function withNachSandbox<T>(run: () => Promise<T>) {
  const original = globalThis.fetch;
  const oldId = process.env.RAZORPAY_KEY_ID;
  const oldSecret = process.env.RAZORPAY_KEY_SECRET;
  process.env.RAZORPAY_KEY_ID = 'synthetic';
  process.env.RAZORPAY_KEY_SECRET = 'synthetic';
  const calls: string[] = [];
  globalThis.fetch = async (url, init) => {
    const path = new URL(String(url)).pathname;
    assert.equal(init?.method, 'POST');
    assert.ok(['/v1/orders', '/v1/payments/create/recurring'].includes(path));
    const body = JSON.parse(String(init.body));
    assert.ok(body.notes.instalment_id && body.notes.tenant_id && body.amount > 0);
    calls.push(path);
    if (path === '/v1/orders') return Response.json({ id: 'order_' + body.notes.instalment_id });
    assert.equal(body.order_id, 'order_' + body.notes.instalment_id);
    return Response.json({ razorpay_payment_id: 'pay_' + body.notes.instalment_id });
  };
  try {
    const result = await run();
    assert.deepEqual(calls, ['/v1/orders', '/v1/payments/create/recurring']);
    return result;
  } finally {
    globalThis.fetch = original;
    if (oldId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = oldId;
    if (oldSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = oldSecret;
  }
}

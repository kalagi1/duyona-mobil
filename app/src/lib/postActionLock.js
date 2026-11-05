// Both feed and fullscreen use the same operation; rapid taps cannot duplicate it.
const pending = new Map();
export function runPostAction(id, action, operation) {
  const key = `${id}:${action}`;
  if (pending.has(key)) return pending.get(key);
  const request = Promise.resolve().then(operation).finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

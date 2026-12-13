import { onRequestGet } from './functions/api/n1.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/n1') {
      return onRequestGet({
        request,
        env,
        waitUntil: (promise) => ctx.waitUntil(promise),
      });
    }
    return env.ASSETS.fetch(request);
  },
};

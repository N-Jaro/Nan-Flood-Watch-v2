import { onRequestGet as handleN1 } from './functions/api/n1.js';
import { onRequestGet as handleEvacuation } from './functions/api/evacuation.js';
import { onRequestGet as handleNotice } from './functions/api/notice.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const context = {
      request,
      env,
      waitUntil: (promise) => ctx.waitUntil(promise),
    };

    if (url.pathname === '/api/n1') return handleN1(context);
    if (url.pathname === '/api/evacuation') return handleEvacuation(context);
    if (url.pathname === '/api/notice') return handleNotice(context);

    return env.ASSETS.fetch(request);
  },
};

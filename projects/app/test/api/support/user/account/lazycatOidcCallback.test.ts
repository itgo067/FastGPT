import { describe, expect, it, onTestFinished, vi } from 'vitest';
import callbackApi from '@/pages/api/support/user/account/lazycat/oidc/callback';
import { MongoUser } from '@fastgpt/service/support/user/schema';

const sessionMocks = vi.hoisted(() => ({
  createUserSession: vi.fn(async () => 'lazycat-session-token')
}));

vi.mock('@fastgpt/service/support/user/session', async (importOriginal) => {
  const mod = (await importOriginal()) as Record<string, unknown>;
  return {
    ...mod,
    createUserSession: sessionMocks.createUserSession
  };
});

const createJsonResponse = (body: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body)
  }) as Response;

const createCallbackResponse = () => {
  const res = {
    writableFinished: false,
    redirect: vi.fn(function redirect(this: { writableFinished: boolean }) {
      this.writableFinished = true;
    })
  };

  return res;
};

describe('Lazycat OIDC callback API', () => {
  it('creates a root session for Lazycat ADMIN identities', async () => {
    vi.stubEnv('LAZYCAT_AUTH_OIDC_CLIENT_ID', 'client-id');
    vi.stubEnv('LAZYCAT_AUTH_OIDC_CLIENT_SECRET', 'client-secret');
    vi.stubEnv('LAZYCAT_AUTH_OIDC_AUTH_URI', 'https://box.example/sys/oauth/auth');
    vi.stubEnv('LAZYCAT_AUTH_OIDC_TOKEN_URI', 'https://box.example/sys/oauth/token');
    vi.stubEnv('LAZYCAT_AUTH_OIDC_USERINFO_URI', 'https://box.example/sys/oauth/userinfo');

    const originalFetch = globalThis.fetch;
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse({ access_token: 'access-token' }))
      .mockResolvedValueOnce(
        createJsonResponse({
          sub: 'box-admin',
          preferred_username: 'Box Admin',
          groups: ['ADMIN']
        })
      );

    globalThis.fetch = fetcher as typeof fetch;
    onTestFinished(() => {
      globalThis.fetch = originalFetch;
    });

    sessionMocks.createUserSession.mockClear();

    const res = createCallbackResponse();
    const result = await callbackApi(
      {
        method: 'GET',
        url: '/api/support/user/account/lazycat/oidc/callback',
        query: {
          code: 'auth-code',
          state: JSON.stringify({ language: 'en' })
        },
        headers: {
          host: 'fastgpt.internal:3000',
          'x-forwarded-host': 'fastgpt.lazycat.example',
          'x-forwarded-proto': 'https'
        }
      } as any,
      res as any
    );

    const rootUser = await MongoUser.findOne({ username: 'root' });

    expect(result).toMatchObject({ code: 200 });
    expect(rootUser).toBeDefined();
    expect(sessionMocks.createUserSession).toHaveBeenCalledWith({
      userId: String(rootUser?._id),
      teamId: expect.any(String),
      tmbId: expect.any(String),
      isRoot: true
    });
    expect(res.redirect).toHaveBeenCalledWith(302, '/dashboard/agent');
  });
});

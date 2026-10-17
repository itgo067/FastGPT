import { describe, expect, it, vi } from 'vitest';
import { LangEnum } from '@fastgpt/global/common/i18n/type';

import {
  buildLazycatOidcRedirectUri,
  ensureLazycatOidcUser,
  exchangeLazycatOidcCode,
  getLazycatOidcServerConfig,
  normalizeLazycatOidcUserinfo
} from '../../../support/user/lazycatOidc';

const completeEnv = {
  LAZYCAT_AUTH_OIDC_CLIENT_ID: 'client-id',
  LAZYCAT_AUTH_OIDC_CLIENT_SECRET: 'client-secret',
  LAZYCAT_AUTH_OIDC_AUTH_URI: 'https://box.example/sys/oauth/auth',
  LAZYCAT_AUTH_OIDC_TOKEN_URI: 'https://box.example/sys/oauth/token',
  LAZYCAT_AUTH_OIDC_USERINFO_URI: 'https://box.example/sys/oauth/userinfo'
};

const createJsonResponse = (body: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body)
  }) as Response;

describe('lazycat oidc', () => {
  it('enables OIDC only when every Lazycat OIDC environment variable is present', () => {
    expect(getLazycatOidcServerConfig(completeEnv)).toEqual({
      enabled: true,
      clientId: 'client-id',
      clientSecret: 'client-secret',
      authUri: 'https://box.example/sys/oauth/auth',
      tokenUri: 'https://box.example/sys/oauth/token',
      userinfoUri: 'https://box.example/sys/oauth/userinfo'
    });

    expect(
      getLazycatOidcServerConfig({
        ...completeEnv,
        LAZYCAT_AUTH_OIDC_CLIENT_SECRET: ''
      }).enabled
    ).toBe(false);
  });

  it('builds the callback redirect URI from forwarded public headers', () => {
    expect(
      buildLazycatOidcRedirectUri({
        headers: {
          host: 'fastgpt-app:3000',
          'x-forwarded-host': 'fastgpt.lazycat.example',
          'x-forwarded-proto': 'https'
        },
        callbackPath: '/api/support/user/account/lazycat/oidc/callback'
      })
    ).toBe('https://fastgpt.lazycat.example/api/support/user/account/lazycat/oidc/callback');
  });

  it('falls back to Host when forwarded host is missing', () => {
    expect(
      buildLazycatOidcRedirectUri({
        headers: {
          host: 'fastgpt.lazycat.example'
        },
        callbackPath: '/api/support/user/account/lazycat/oidc/callback'
      })
    ).toBe('https://fastgpt.lazycat.example/api/support/user/account/lazycat/oidc/callback');
  });

  it('normalizes Lazycat userinfo into an isolated FastGPT username', () => {
    expect(
      normalizeLazycatOidcUserinfo({
        sub: 'alice',
        preferred_username: 'Alice',
        name: 'Alice Zhang',
        email: 'ignored@example.com',
        groups: ['ADMIN']
      })
    ).toEqual({
      oidcSub: 'alice',
      username: 'lazycat:alice',
      contact: 'alice@lazycat.local',
      memberName: 'Alice Zhang',
      groups: ['ADMIN']
    });
  });

  it('rejects userinfo that does not identify a Lazycat user', () => {
    expect(() => normalizeLazycatOidcUserinfo({ email: 'missing-sub@example.com' })).toThrow(
      'Cannot identify Lazycat OIDC user'
    );
  });

  it('exchanges authorization code for Lazycat userinfo', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse({ access_token: 'access-token' }))
      .mockResolvedValueOnce(createJsonResponse({ sub: 'alice' }));

    const userinfo = await exchangeLazycatOidcCode({
      code: 'auth-code',
      redirectUri: 'https://fastgpt.lazycat.example/api/support/user/account/lazycat/oidc/callback',
      config: getLazycatOidcServerConfig(completeEnv),
      fetcher
    });

    expect(userinfo).toEqual({ sub: 'alice' });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0][0]).toBe('https://box.example/sys/oauth/token');
    expect(fetcher.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from('client-id:client-secret').toString('base64')}`
      }
    });
    expect(String(fetcher.mock.calls[0][1].body)).toContain('code=auth-code');
    expect(String(fetcher.mock.calls[0][1].body)).toContain(
      'redirect_uri=https%3A%2F%2Ffastgpt.lazycat.example%2Fapi%2Fsupport%2Fuser%2Faccount%2Flazycat%2Foidc%2Fcallback'
    );
    expect(fetcher.mock.calls[1][0]).toBe('https://box.example/sys/oauth/userinfo');
    expect(fetcher.mock.calls[1][1]).toMatchObject({
      headers: {
        Authorization: 'Bearer access-token'
      }
    });
  });

  it('creates a FastGPT user and default team for a new Lazycat normal identity', async () => {
    const { user, profile, isRoot } = await ensureLazycatOidcUser({
      userinfo: {
        sub: 'alice',
        preferred_username: 'Alice',
        groups: ['NORMAL']
      },
      language: LangEnum.en
    });

    expect(profile).toMatchObject({
      oidcSub: 'alice',
      username: 'lazycat:alice',
      contact: 'alice@lazycat.local',
      memberName: 'Alice',
      groups: ['NORMAL']
    });
    expect(isRoot).toBe(false);
    expect(user.username).toBe('lazycat:alice');
    expect(user.contact).toBe('alice@lazycat.local');
    expect(user.language).toBe(LangEnum.en);
    expect(user.team.memberName).toBe('Owner');
    expect(user.team.role).toBe('owner');
  });

  it('maps a Lazycat ADMIN identity to the FastGPT root user', async () => {
    const { user, profile, isRoot } = await ensureLazycatOidcUser({
      userinfo: {
        sub: 'box-admin',
        preferred_username: 'Box Admin',
        groups: ['ADMIN']
      },
      language: LangEnum.en
    });

    expect(profile).toMatchObject({
      oidcSub: 'box-admin',
      username: 'lazycat:box-admin',
      contact: 'box-admin@lazycat.local',
      memberName: 'Box Admin',
      groups: ['ADMIN']
    });
    expect(isRoot).toBe(true);
    expect(user.username).toBe('root');
    expect(user.contact).toBeUndefined();
    expect(user.team.memberName).toBe('Owner');
    expect(user.team.role).toBe('owner');
    expect(user.permission.isOwner).toBe(true);
    expect(user.team.permission.isOwner).toBe(true);
  });
});

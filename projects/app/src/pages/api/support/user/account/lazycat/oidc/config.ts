import { NextAPI } from '@/service/middleware/entry';
import {
  LazycatOidcConfigResponseSchema,
  type LazycatOidcConfigResponseType
} from '@fastgpt/global/openapi/support/user/account/login/api';
import type { ApiRequestProps } from '@fastgpt/next/type';
import {
  getLazycatOidcServerConfig,
  LAZYCAT_OIDC_CALLBACK_PATH
} from '@fastgpt/service/support/user/lazycatOidc';

const LazycatOidcScope = 'openid email profile groups';

async function handler(_req: ApiRequestProps): Promise<LazycatOidcConfigResponseType> {
  const config = getLazycatOidcServerConfig();

  return LazycatOidcConfigResponseSchema.parse({
    enabled: config.enabled,
    authUri: config.enabled ? config.authUri : '',
    clientId: config.enabled ? config.clientId : '',
    callbackPath: LAZYCAT_OIDC_CALLBACK_PATH,
    scope: LazycatOidcScope
  });
}

export default NextAPI(handler);

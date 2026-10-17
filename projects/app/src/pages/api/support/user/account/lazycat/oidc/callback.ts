import { NextAPI } from '@/service/middleware/entry';
import { LanguageSchema } from '@fastgpt/global/common/i18n/type';
import { OAuthEnum } from '@fastgpt/global/support/user/constant';
import { AuditEventEnum } from '@fastgpt/global/support/user/audit/constants';
import {
  LazycatOidcCallbackQuerySchema,
  type LazycatOidcCallbackQueryType
} from '@fastgpt/global/openapi/support/user/account/login/api';
import { getClientIpFromRequest } from '@fastgpt/service/common/security/clientIp';
import { getLogger, LogCategories } from '@fastgpt/service/common/logger';
import { pushTrack } from '@fastgpt/service/common/middle/tracks/utils';
import { parseApiInput } from '@fastgpt/service/common/zod/requestParseError';
import { setCookie } from '@fastgpt/service/support/permission/auth/common';
import { addAuditLog } from '@fastgpt/service/support/user/audit/util';
import { createUserSession } from '@fastgpt/service/support/user/session';
import {
  buildLazycatOidcRedirectUri,
  ensureLazycatOidcUser,
  exchangeLazycatOidcCode,
  getLazycatOidcServerConfig,
  LAZYCAT_OIDC_CALLBACK_PATH
} from '@fastgpt/service/support/user/lazycatOidc';
import type { ApiRequestProps, ApiResponseType } from '@fastgpt/next/type';

const logger = getLogger(LogCategories.MODULE.USER.ACCOUNT);

const redirectWithLoginError = ({ res, message }: { res: ApiResponseType; message: string }) => {
  const safeMessage = encodeURIComponent(message.slice(0, 200));
  res.redirect(302, `/login?lazycat_oidc_error=${safeMessage}`);
};

const getLanguageFromState = (state?: string) => {
  if (!state) return undefined;

  const directLanguage = LanguageSchema.safeParse(state);
  if (directLanguage.success) return directLanguage.data;

  try {
    const parsedState = JSON.parse(state) as { language?: unknown };
    const parsedLanguage = LanguageSchema.safeParse(parsedState.language);
    return parsedLanguage.success ? parsedLanguage.data : undefined;
  } catch {
    return undefined;
  }
};

async function handler(
  req: ApiRequestProps<undefined, LazycatOidcCallbackQueryType>,
  res: ApiResponseType
): Promise<void> {
  const {
    code,
    error,
    error_description: errorDescription,
    state
  } = parseApiInput({
    req,
    querySchema: LazycatOidcCallbackQuerySchema
  }).query;

  if (error || !code) {
    return redirectWithLoginError({
      res,
      message: errorDescription || error || 'Lazycat OIDC callback missing authorization code'
    });
  }

  try {
    const config = getLazycatOidcServerConfig();
    const redirectUri = buildLazycatOidcRedirectUri({
      headers: req.headers,
      callbackPath: LAZYCAT_OIDC_CALLBACK_PATH
    });
    const userinfo = await exchangeLazycatOidcCode({
      code,
      redirectUri,
      config
    });
    const { user, isRoot } = await ensureLazycatOidcUser({
      userinfo,
      language: getLanguageFromState(state)
    });
    const token = await createUserSession({
      userId: String(user._id),
      teamId: user.team.teamId,
      tmbId: user.team.tmbId,
      isRoot,
      ip: getClientIpFromRequest(req)
    });

    setCookie(res, token);

    pushTrack.login({
      type: OAuthEnum.sso,
      uid: String(user._id),
      teamId: user.team.teamId,
      tmbId: user.team.tmbId
    });
    addAuditLog({
      tmbId: user.team.tmbId,
      teamId: user.team.teamId,
      event: AuditEventEnum.LOGIN
    });

    res.redirect(302, '/dashboard/agent');
  } catch (error) {
    logger.error('Lazycat OIDC callback failed', { error });
    return redirectWithLoginError({
      res,
      message: error instanceof Error ? error.message : 'Lazycat OIDC login failed'
    });
  }
}

export default NextAPI(handler);

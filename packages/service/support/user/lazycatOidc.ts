import type { IncomingHttpHeaders } from 'http';

import { LangEnum } from '@fastgpt/global/common/i18n/type';
import { getNanoid } from '@fastgpt/global/common/string/tools';
import type { UserType } from '@fastgpt/global/support/user/type';

import { mongoSessionRun } from '../../common/mongo/sessionRun';
import { getUserDetail } from './controller';
import { MongoUser } from './schema';
import { createDefaultTeam } from './team/controller';

export const LAZYCAT_OIDC_CALLBACK_PATH = '/api/support/user/account/lazycat/oidc/callback';

export type LazycatOidcServerConfig = {
  enabled: boolean;
  clientId: string;
  clientSecret: string;
  authUri: string;
  tokenUri: string;
  userinfoUri: string;
};

export type LazycatOidcUserinfo = {
  sub?: unknown;
  preferred_username?: unknown;
  name?: unknown;
  email?: unknown;
  groups?: unknown;
  [key: string]: unknown;
};

export type LazycatOidcProfile = {
  oidcSub: string;
  username: string;
  contact: string;
  memberName: string;
  groups: string[];
};

type Fetcher = typeof fetch;

const getStringValue = (value: unknown) => {
  if (typeof value !== 'string') return '';
  return value.trim();
};

const getGroupValues = (groups: unknown) => {
  if (!Array.isArray(groups)) return [];

  return groups
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
};

const isLazycatAdminProfile = (profile: LazycatOidcProfile) =>
  profile.groups.some((group) => group.toUpperCase() === 'ADMIN');

const getHeaderValue = (headers: IncomingHttpHeaders, name: string) => {
  const value = headers[name.toLowerCase()];
  const rawValue = Array.isArray(value) ? value[0] : value;
  if (!rawValue) return '';

  return rawValue.split(',')[0]?.trim() ?? '';
};

const readJsonResponse = async (response: Response, source: string) => {
  const text = await response.text();

  if (!response.ok) {
    throw new Error(`Lazycat OIDC ${source} request failed: ${response.status} ${text}`);
  }

  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch (error) {
    throw new Error(`Lazycat OIDC ${source} response is not JSON`);
  }
};

/**
 * 读取懒猫平台注入的 OIDC 环境变量，并用 enabled 明确标识配置是否完整。
 * 只有所有端点和 client 凭据都存在时才允许前端展示登录入口，避免半配置状态触发失败跳转。
 */
export const getLazycatOidcServerConfig = (
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env
): LazycatOidcServerConfig => {
  const config = {
    clientId: env.LAZYCAT_AUTH_OIDC_CLIENT_ID?.trim() ?? '',
    clientSecret: env.LAZYCAT_AUTH_OIDC_CLIENT_SECRET?.trim() ?? '',
    authUri: env.LAZYCAT_AUTH_OIDC_AUTH_URI?.trim() ?? '',
    tokenUri: env.LAZYCAT_AUTH_OIDC_TOKEN_URI?.trim() ?? '',
    userinfoUri: env.LAZYCAT_AUTH_OIDC_USERINFO_URI?.trim() ?? ''
  };

  return {
    enabled: Object.values(config).every(Boolean),
    ...config
  };
};

/**
 * 根据微服网关注入的转发头生成 OIDC redirect_uri。
 * 不能使用容器内 request URL，否则懒猫 OIDC 服务会因为回调地址不匹配而拒绝换 token。
 */
export const buildLazycatOidcRedirectUri = ({
  headers,
  callbackPath = LAZYCAT_OIDC_CALLBACK_PATH
}: {
  headers: IncomingHttpHeaders;
  callbackPath?: string;
}) => {
  const host = getHeaderValue(headers, 'x-forwarded-host') || getHeaderValue(headers, 'host');
  if (!host) {
    throw new Error('Cannot build Lazycat OIDC redirect URI without Host header');
  }

  const proto = getHeaderValue(headers, 'x-forwarded-proto') || 'https';
  const path = callbackPath.startsWith('/') ? callbackPath : `/${callbackPath}`;

  return `${proto}://${host}${path}`;
};

/**
 * 将懒猫 OIDC userinfo 映射为 FastGPT 本地账号标识。
 * username 加 lazycat 前缀是为了避免 OIDC sub 与已有密码账号或 root 账号发生隐式绑定。
 */
export const normalizeLazycatOidcUserinfo = (userinfo: LazycatOidcUserinfo): LazycatOidcProfile => {
  const oidcSub = getStringValue(userinfo.sub) || getStringValue(userinfo.preferred_username);
  if (!oidcSub) {
    throw new Error('Cannot identify Lazycat OIDC user');
  }

  const preferredUsername = getStringValue(userinfo.preferred_username);
  const name = getStringValue(userinfo.name);
  const groups = getGroupValues(userinfo.groups);

  return {
    oidcSub,
    username: `lazycat:${oidcSub}`,
    contact: `${oidcSub}@lazycat.local`,
    memberName: name || preferredUsername || oidcSub,
    groups
  };
};

/**
 * 使用授权码从懒猫 OIDC 服务换取 access_token，再读取 userinfo。
 * fetcher 可注入，便于单测验证请求格式，同时生产环境默认使用全局 fetch。
 */
export const exchangeLazycatOidcCode = async ({
  code,
  redirectUri,
  config,
  fetcher = fetch
}: {
  code: string;
  redirectUri: string;
  config: LazycatOidcServerConfig;
  fetcher?: Fetcher;
}): Promise<LazycatOidcUserinfo> => {
  if (!config.enabled) {
    throw new Error('Lazycat OIDC is not configured');
  }

  const tokenBody = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: config.clientId,
    client_secret: config.clientSecret
  });
  const credentials = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');
  const tokenResponse = await fetcher(config.tokenUri, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${credentials}`
    },
    body: tokenBody
  });
  const tokenJson = await readJsonResponse(tokenResponse, 'token');
  const accessToken = getStringValue(tokenJson.access_token);

  if (!accessToken) {
    throw new Error('Lazycat OIDC token response does not include access_token');
  }

  const userinfoResponse = await fetcher(config.userinfoUri, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  return readJsonResponse(userinfoResponse, 'userinfo');
};

/**
 * 查找或创建懒猫 OIDC 对应的 FastGPT 用户，并保证其拥有默认团队。
 * 返回标准 UserType，调用方可继续复用 FastGPT 现有 session/cookie 登录链路。
 */
export const ensureLazycatOidcUser = async ({
  userinfo,
  language = LangEnum.zh_CN
}: {
  userinfo: LazycatOidcUserinfo;
  language?: `${LangEnum}`;
}): Promise<{
  user: UserType;
  profile: LazycatOidcProfile;
  isRoot: boolean;
}> => {
  const profile = normalizeLazycatOidcUserinfo(userinfo);
  const isRoot = isLazycatAdminProfile(profile);
  let userId = '';

  await mongoSessionRun(async (session) => {
    const username = isRoot ? 'root' : profile.username;
    const existingUser = await MongoUser.findOne({ username }).session(session);

    if (existingUser) {
      userId = String(existingUser._id);
    } else {
      const [{ _id }] = await MongoUser.create(
        [
          {
            username,
            password: getNanoid(48)
          }
        ],
        { session, ordered: true }
      );
      userId = String(_id);
    }

    await createDefaultTeam({ userId, session });
    if (isRoot) {
      await MongoUser.updateOne(
        { _id: userId },
        {
          $set: {
            language,
            'meta.lazycatOidcAdmin': {
              sub: profile.oidcSub,
              groups: profile.groups
            }
          }
        },
        { session }
      );
    } else {
      await MongoUser.updateOne(
        { _id: userId },
        {
          $set: {
            contact: profile.contact,
            language,
            'meta.lazycatOidc': {
              sub: profile.oidcSub,
              groups: profile.groups
            }
          }
        },
        { session }
      );
    }
  });

  const user = await getUserDetail({ userId, isRoot });
  await MongoUser.updateOne(
    { _id: userId },
    {
      $set: {
        lastLoginTmbId: user.team.tmbId
      }
    }
  );

  return { user, profile, isRoot };
};

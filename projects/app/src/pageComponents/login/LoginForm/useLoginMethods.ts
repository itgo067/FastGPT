import { useCallback, useEffect, useMemo, useState, type Dispatch } from 'react';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import { checkIsWecomTerminal } from '@fastgpt/global/support/user/login/constants';
import { OAuthEnum } from '@fastgpt/global/support/user/constant';
import { createAuthorizationUrl } from '@fastgpt/global/support/user/account/verification/authorization';
import { getErrText } from '@fastgpt/global/common/error/utils';
import { getNanoid } from '@fastgpt/global/common/string/tools';
import type { LazycatOidcConfigResponseType } from '@fastgpt/global/openapi/support/user/account/login/api';
import { useToast } from '@fastgpt/web/hooks/useToast';
import { getLazycatOidcConfig, getSsoAuthURL, getWecomRedirectURL } from '@/web/support/user/api';
import { useSystemStore } from '@/web/common/system/useSystemStore';
import type { LoginPageTypeEnum } from '@/web/support/user/login/constants';
import {
  getLastLoginMethodByOAuthProvider,
  getLoginMethodItems,
  saveLastLoginMethod,
  type LoginMethodItem
} from '@/web/support/user/login/utils';

/** 直连 OAuth 的 Provider 映射，登录与重新认证共用同一套授权地址构造逻辑。 */
const directOAuthProviders = {
  github: OAuthEnum.github,
  google: OAuthEnum.google,
  microsoft: OAuthEnum.microsoft
} as const;

/**
 * 统一发起页面切换或 OAuth，并将纯函数生成的渠道列表绑定到当前登录上下文。
 *
 * 懒猫微服（Lazycat MicroServer）登录不走 `/login/provider` 换 token 流程：
 * 懒猫的 OIDC client secret 只存在于服务端，必须由 FastGPT 后端回调路由用授权码换 token，
 * 因此这里只负责把浏览器重定向到懒猫授权端点。
 */
export const useLoginMethods = ({
  mode,
  pageType,
  setPageType
}: {
  mode: 'selection' | 'alternatives';
  pageType?: `${LoginPageTypeEnum}`;
  setPageType: Dispatch<`${LoginPageTypeEnum}`>;
}) => {
  const { t, i18n } = useTranslation();
  const language = i18n?.language;
  const router = useRouter();
  const { toast } = useToast();
  const { feConfigs, setLoginStore } = useSystemStore();
  const { lastRoute = '/dashboard/agent', lastTmbId = '' } = router.query as {
    lastRoute: string;
    lastTmbId?: string;
  };

  /** 懒猫 OIDC 公开配置，只有拿到 enabled=true 才在登录方式列表里出现入口。 */
  const [lazycatConfig, setLazycatConfig] = useState<LazycatOidcConfigResponseType>();

  useEffect(() => {
    let cancelled = false;
    getLazycatOidcConfig()
      .then((config) => {
        if (!cancelled && config.enabled) setLazycatConfig(config);
      })
      .catch(() => {
        // 非懒猫环境没有该配置，忽略即可
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const computedLastRoute = useMemo(
    () => (router.pathname === '/chat' ? router.asPath : lastRoute),
    [lastRoute, router.asPath, router.pathname]
  );

  const methods = useMemo(
    () =>
      getLoginMethodItems({
        mode,
        pageType,
        feConfigs,
        lazycat: lazycatConfig,
        labels: {
          wechat: t('common:support.user.login.Wechat'),
          code: t('common:support.user.login.Verification code login'),
          password: t('common:support.user.login.Password login'),
          google: t('common:support.user.login.Google'),
          github: t('common:support.user.login.Github'),
          microsoft: t('common:support.user.login.Microsoft'),
          lazycat: t('login:lazycat_login')
        }
      }),
    [feConfigs, lazycatConfig, mode, pageType, t]
  );

  const startLogin = useCallback(
    async (method: LoginMethodItem, options?: { skipRemember?: boolean }) => {
      if (method.type === 'page') {
        setPageType(method.pageType);
        return;
      }

      // 懒猫 OIDC：redirect_uri 必须是外部可访问地址（懒猫网关域名），
      // 不能用容器内 request url，否则懒猫换 token 时会因回调地址不匹配被拒绝。
      if (method.type === 'lazycat') {
        const url = new URL(method.config.authUri);
        url.searchParams.set('response_type', 'code');
        url.searchParams.set('client_id', method.config.clientId);
        url.searchParams.set(
          'redirect_uri',
          `${window.location.origin}${method.config.callbackPath}`
        );
        url.searchParams.set('scope', method.config.scope);
        // state 仅用于让后端回调恢复登录页语言，缺失时不传
        if (language) url.searchParams.set('state', language);

        await router.replace(url.toString(), '_self');
        return;
      }

      if (!options?.skipRemember && router.query.rootLogin !== '1') {
        saveLastLoginMethod(getLastLoginMethodByOAuthProvider(method.provider));
      }

      try {
        const callbackUrl = `${window.location.origin}/login/provider`;
        const isWecomWorkTerminal = checkIsWecomTerminal();
        const state = getNanoid(32);
        const url = await (async () => {
          if (method.provider === 'sso') {
            return getSsoAuthURL({ redirectUri: callbackUrl, isWecomWorkTerminal });
          }
          if (method.provider === 'wecom') {
            return getWecomRedirectURL({ redirectUri: callbackUrl, state, isWecomWorkTerminal });
          }

          return createAuthorizationUrl({
            provider: directOAuthProviders[method.provider],
            redirectUri: callbackUrl,
            state,
            interaction: 'login',
            config: feConfigs.oauth
          });
        })();

        setLoginStore({
          provider: method.provider as OAuthEnum,
          lastRoute: computedLastRoute,
          lastTmbId,
          state
        });
        await router.replace(url, '_self');
      } catch (error) {
        toast({
          status: 'warning',
          title: getErrText(error, t('common:support.user.login.error'))
        });
        throw error;
      }
    },
    [
      computedLastRoute,
      feConfigs,
      language,
      lastTmbId,
      router,
      setLoginStore,
      setPageType,
      t,
      toast
    ]
  );

  return { methods, startLogin };
};

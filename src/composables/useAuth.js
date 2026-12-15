import { computed, ref, onBeforeMount } from 'vue'

import { Api } from '@/api'

import { useCore } from './useCore'

const AUTH_MODE_PWD = ['form', 'basic']
const AUTH_MODE_BASIC = ['basic', 'yesBasic']
const AUTH_MODE_BY_FILTER = {
  'org.icij.datashare.session.BasicAuthAdaptorFilter': 'basic',
  'org.icij.datashare.session.FormAuthFilter': 'form'
}

export function useAuthMode() {
  const core = useCore()

  // The `auth` setting (e.g. `--auth form`) takes precedence over the legacy `authFilter` setting.
  const authMode = computed(() => {
    const authFilterMode = AUTH_MODE_BY_FILTER[core.config.get('authFilter')]
    return core.config.get('auth') ?? authFilterMode
  })
  const isBasicAuthMode = computed(() => AUTH_MODE_BASIC.includes(authMode.value))
  const isAuthWithUsersProvider = computed(() => AUTH_MODE_PWD.includes(authMode.value))

  return { authMode, isBasicAuthMode, isAuthWithUsersProvider }
}

export function useSigninUrl() {
  const core = useCore()
  const { authMode } = useAuthMode()

  return computed(() => {
    const isFormAuth = authMode.value === 'form'
    const { href } = core.router.resolve({ name: 'login' })
    const externalSigninUrl = Api.getFullUrl(import.meta.env.VITE_DS_AUTH_SIGNIN)
    return isFormAuth ? href : externalSigninUrl
  })
}

export function useAuth() {
  const core = useCore()
  const { authMode, isBasicAuthMode, isAuthWithUsersProvider } = useAuthMode()

  const username = ref(null)
  const isUsernameResolved = ref(false)
  const isUsernameUnavailable = ref(false)
  const isAuthenticated = computed(() => !!username.value)
  const isBasicAuth = computed(() => isAuthenticated.value && isBasicAuthMode.value)
  // Whether uid is the viewer. Until the username is known, any uid counts as the viewer, so a
  // guard on the viewer's own account can't be bypassed in the meantime.
  const isUsernameKnown = computed(() => isUsernameResolved.value && !isUsernameUnavailable.value)
  const isCurrentUser = uid => !isUsernameKnown.value || username.value === uid
  const signinUrl = useSigninUrl()

  async function resolveUsername() {
    try {
      username.value = await core?.auth.whoAmI()
    }
    catch {
      isUsernameUnavailable.value = true
    }
    isUsernameResolved.value = true
  }

  onBeforeMount(resolveUsername)

  return {
    username,
    authMode,
    isBasicAuth,
    isUsernameResolved,
    isUsernameUnavailable,
    isAuthenticated,
    isAuthWithUsersProvider,
    isCurrentUser,
    signinUrl
  }
}

export default useAuth

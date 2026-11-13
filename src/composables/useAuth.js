import { computed, ref, onBeforeMount } from 'vue'

import { Api } from '@/api'

import { useCore } from './useCore'

const AUTH_MODE_PWD = ['form', 'basic']
const BASIC_AUTH_FILTER = 'org.icij.datashare.session.BasicAuthAdaptorFilter'

export function useSigninUrl() {
  const core = useCore()

  return computed(() => {
    const isFormAuth = core.config.get('auth') === 'form'
    const { href } = core.router.resolve({ name: 'login' })
    const externalSigninUrl = Api.getFullUrl(import.meta.env.VITE_DS_AUTH_SIGNIN)
    return isFormAuth ? href : externalSigninUrl
  })
}

export function useAuth() {
  const core = useCore()

  const username = ref(null)
  const isUsernameResolved = ref(false)
  const isAuthenticated = computed(() => !!username.value)
  const isBasicAuthFilter = computed(() => core.config.get('authFilter') === BASIC_AUTH_FILTER)
  const isBasicAuth = computed(() => isAuthenticated.value && isBasicAuthFilter.value)
  const isAuthWithUsersProvider = computed(() => AUTH_MODE_PWD.includes(core.config.get('auth')))
  // Whether uid is the viewer. Until the username resolves, any uid counts as the viewer, so a
  // guard on the viewer's own account can't be bypassed in the meantime.
  const isCurrentUser = uid => !isUsernameResolved.value || username.value === uid
  const signinUrl = useSigninUrl()

  onBeforeMount(async () => {
    username.value = await core?.auth.getUsername()
    isUsernameResolved.value = true
  })

  return { username, isBasicAuth, isUsernameResolved, isAuthenticated, isAuthWithUsersProvider, isCurrentUser, signinUrl }
}

export default useAuth

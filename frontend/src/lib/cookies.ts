import Cookies from 'js-cookie'

const COOKIE_NAME = 'tf_token'

export function setToken(token: string): void {
  Cookies.set(COOKIE_NAME, token, { expires: 1, sameSite: 'Strict' })
}

export function getToken(): string | null {
  return Cookies.get(COOKIE_NAME) ?? null
}

export function clearToken(): void {
  Cookies.remove(COOKIE_NAME)
}

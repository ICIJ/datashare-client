import { http, HttpResponse } from 'msw'
import settings from '../fixtures/settings.json'
export default [
  http.get('*/api/settings', () => HttpResponse.json(settings)),
  http.get('*/version', () => HttpResponse.json({ 'git.tag': 'X.Y.Z' }))
]

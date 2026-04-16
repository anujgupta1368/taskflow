import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { useAuthStore } from '@/store/authStore'

async function bootstrap() {
  useAuthStore.getState().init()

  if (import.meta.env.VITE_ENABLE_MOCKS === 'true') {
    const { worker } = await import('./mocks/browser')
    await worker.start({ onUnhandledRequest: 'bypass' })
  }

  ReactDOM.createRoot(document.getElementById('root')!).render(<App />)
}

bootstrap()

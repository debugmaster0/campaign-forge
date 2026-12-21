import type { Api } from '../../shared/types'
declare global { interface Window { forge: Api } }
export const api = window.forge
export const errorText = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

import { invoke } from '@tauri-apps/api/core'
import type { BackendResult } from '../platform/backendTypes'

export type CloudProviderSettings = {
  id: string
  enabled: boolean
  clientId: string
  apiKey: string
}

export type CloudSettings = { providers: CloudProviderSettings[] }

const defaultCloudSettings: CloudSettings = {
  providers: [{ id: 'ima', enabled: false, clientId: '', apiKey: '' }],
}

export async function loadCloudSettings(): Promise<CloudSettings> {
  const resp = await invoke<BackendResult<CloudSettings>>('load_cloud_settings')
  if ('Err' in resp) throw new Error(resp.Err.error.message)
  const providers = resp.Ok.data?.providers ?? []
  const ima = providers.find((provider) => provider.id === 'ima')
  return {
    providers: [ima ?? defaultCloudSettings.providers[0], ...providers.filter((provider) => provider.id !== 'ima')],
  }
}

export async function saveCloudSettings(settings: CloudSettings): Promise<void> {
  const resp = await invoke<BackendResult<null>>('save_cloud_settings', { cfg: settings })
  if ('Err' in resp) throw new Error(resp.Err.error.message)
}

export function getImaSettings(settings: CloudSettings): CloudProviderSettings {
  return settings.providers.find((provider) => provider.id === 'ima') ?? defaultCloudSettings.providers[0]
}

export function updateCloudProvider(
  settings: CloudSettings,
  provider: CloudProviderSettings,
): CloudSettings {
  return {
    providers: [provider, ...settings.providers.filter((item) => item.id !== provider.id)],
  }
}

import { invoke } from '@tauri-apps/api/core'
import type { BackendResult } from '../../platform/backendTypes'
import { emptyAgentSettings, type AgentKind, type AgentPlatform, type AgentSettingsState } from '../domain/types'

export type AgentProviderCfg = {
  id: string
  name: string
  base_url: string
  api_key: string
  kind?: string | null
  platform?: string | null
  model_id?: string | null
  default_aspect_ratio?: string | null
}

export type AgentSettingsCfg = {
  providers: AgentProviderCfg[]
  default_provider_id?: string | null
  default_image_generation_provider_id?: string | null
}

export function fromCfg(cfg: AgentSettingsCfg | null | undefined): AgentSettingsState {
  if (!cfg) return emptyAgentSettings

  const toKind = (value?: string | null): AgentKind => {
    if (value === 'image_generation' || value === 'chat') {
      return value
    }
    return 'chat'
  }

  const toPlatform = (value?: string | null): AgentPlatform => {
    if (value === 'coze' || value === 'other' || value === 'dify' || value === 'modelscope_image' || value === 'openai_images') {
      return value
    }
    return 'dify'
  }

  return {
    providers: (cfg.providers ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      baseUrl: p.base_url,
      apiKey: p.api_key,
      kind: toKind(p.kind),
      platform: p.kind === 'image_generation' && p.platform === 'modelscope_image'
        ? 'openai_images'
        : toPlatform(p.platform),
      modelId: p.model_id ?? undefined,
      defaultAspectRatio: p.default_aspect_ratio ?? undefined,
    })),
    defaultProviderId: cfg.default_provider_id ?? undefined,
    defaultImageGenerationProviderId: cfg.default_image_generation_provider_id ?? undefined,
  }
}

export function toCfg(state: AgentSettingsState): AgentSettingsCfg {
  return {
    providers: state.providers.map((p) => ({
      id: p.id,
      name: p.name,
      base_url: p.baseUrl,
      api_key: p.apiKey,
      kind: p.kind,
      platform: p.platform,
      model_id: p.modelId ?? null,
      default_aspect_ratio: p.defaultAspectRatio ?? null,
    })),
    default_provider_id: state.defaultProviderId ?? null,
    default_image_generation_provider_id: state.defaultImageGenerationProviderId ?? null,
  }
}

export async function loadAgentSettingsState(): Promise<AgentSettingsState> {
  const resp = await invoke<BackendResult<AgentSettingsCfg>>('load_agent_settings')
  if ('Ok' in resp) {
    return fromCfg(resp.Ok.data)
  }
  console.warn('[agent/settings] load_agent_settings error', resp.Err.error)
  return emptyAgentSettings
}

export async function saveAgentSettingsState(state: AgentSettingsState): Promise<void> {
  const cfg = toCfg(state)
  await invoke('save_agent_settings', { cfg })
}

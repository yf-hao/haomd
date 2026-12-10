import { useCallback, useEffect, useState } from 'react'
import type { ChatEntryMode, ConversationState, EntryContext, ChatMessageView } from '../../domain/chatSession'
import type { SystemPromptInfo } from '../../application/systemPromptService'
import type { ProviderType, VisionTask, UploadedFileRef } from '../../domain/types'
import type { ChatSession, StartChatOptions } from '../../application/chatSessionService'
import { createChatSession } from '../../application/chatSessionService'
import { aiChatSessionManager } from '../../application/localStorageAiChatSessionManager'
import { mergePendingAttachments } from './attachmentDrafts'
import type { ExportedAiMessage } from '../../export/AiSessionExportModel'

export type UseAiChatOptions = {
  entryMode: ChatEntryMode
  initialContext?: EntryContext
  open: boolean
  /**
   * Tab ID：用于在本地持久化与恢复会话。
   */
  tabId: string
  /**
   * 可选：当前对话关联的文档路径，用于文档会话历史持久化。
   */
  docPath?: string
}

export type UseAiChatResult = {
  loading: boolean
  state: ConversationState | null
  importSessionMessages: (messages: ExportedAiMessage[]) => Promise<{ imported: number; skipped: number }>
  systemPromptInfo: SystemPromptInfo | null
  providerType: ProviderType | null
  error: Error | null
  send: (content: string, options?: { hideUserInView?: boolean }) => Promise<void>
  sendMessage: (
    input: string,
    options?: {
      contextPrefix?: string | null
      contextPrefixUsed?: boolean
      onContextUsed?: () => void
      attachedImageDataUrl?: string | null
      onClearAttachedImage?: () => void
      onRestoreAttachedImage?: (dataUrl: string) => void
    },
  ) => Promise<void>
  generateImageFromContext?: (request: string, aspectRatio?: string) => Promise<unknown>
  sendVisionTask: (task: VisionTask, options?: { hideUserInView?: boolean }) => Promise<void>
  stop: () => void
  stopAndTruncate: (messageId: string, length: number) => void
  changeRole: (roleId: string) => Promise<void>
  changeModel: (modelId: string) => Promise<void>
  resetError: () => void
  availableModels: { id: string; providerName: string }[]
  activeModelId: string | null
  pendingAttachments: UploadedFileRef[]
  uploadFiles: (files: File[]) => Promise<void>
  removeAttachment: (id: string) => void
  isUploading: boolean
  /**
   * 提供给 /remember 等功能使用的“近期会话消息视图”。
   * 只包含未隐藏的 user/assistant 消息，并按时间顺序返回最后 limit 条。
   */
  getRecentMessagesForDigest: (limit: number) => ChatMessageView[]
  clearCurrentConversation?: () => Promise<void>
}

export function useAiChat(options: UseAiChatOptions): UseAiChatResult {
  const { entryMode, initialContext, open, tabId, docPath } = options
  const [session, setSession] = useState<ChatSession | null>(null)
  const [loading, setLoading] = useState(false)
  const [state, setState] = useState<ConversationState | null>(null)
  const [systemPromptInfo, setSystemPromptInfo] = useState<SystemPromptInfo | null>(null)
  const [providerType, setProviderType] = useState<ProviderType | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [activeModelId, setActiveModelId] = useState<string | null>(null)
  const [rawModels, setRawModels] = useState<{ id: string; providerName: string }[]>([])
  const [pendingAttachments, setPendingAttachments] = useState<UploadedFileRef[]>([])
  const [uploadingCount, setUploadingCount] = useState(0)

  useEffect(() => {
    if (!open) {
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)

    const startSession = async () => {
      try {
        const saved = aiChatSessionManager.getOrCreateSession(tabId)
        let createdSession: ChatSession | null = null

        if (saved) {
          // 1. 先用已保存的状态填充 UI
          setState(saved.state)
          setSystemPromptInfo(saved.systemPromptInfo)
          setProviderType(saved.providerType)

          const startOptions: StartChatOptions = {
            entryMode: saved.entryMode,
            initialContext: saved.initialContext,
            initialState: saved.state,
            ...(docPath ? { docPath } : {}),
            onStateChange: (nextState) => {
              if (cancelled) return
              setState(nextState)
              if (createdSession) {
                aiChatSessionManager.saveSession(tabId, {
                  state: nextState,
                  systemPromptInfo: createdSession.getSystemPromptInfo(),
                  providerType: createdSession.getProviderType(),
                  entryMode: saved.entryMode,
                  initialContext: saved.initialContext,
                })
              }
            },
          }

          const created = await createChatSession(startOptions)
          createdSession = created

          if (cancelled) {
            created.dispose()
            return
          }

          setSession(created)
          setState(created.getState())
          setSystemPromptInfo(created.getSystemPromptInfo())
          setProviderType(created.getProviderType())
          setActiveModelId(created.getActiveModelId())
        } else {
          const startOptions: StartChatOptions = {
            entryMode,
            initialContext,
            ...(docPath ? { docPath } : {}),
            onStateChange: (nextState) => {
              if (cancelled) return
              setState(nextState)
              if (createdSession) {
                aiChatSessionManager.saveSession(tabId, {
                  state: nextState,
                  systemPromptInfo: createdSession.getSystemPromptInfo(),
                  providerType: createdSession.getProviderType(),
                  entryMode,
                  initialContext,
                })
              }
            },
          }

          const created = await createChatSession(startOptions)
          createdSession = created

          if (cancelled) {
            created.dispose()
            return
          }

          setSession(created)
          const initialState = created.getState()
          setState(initialState)
          const info = created.getSystemPromptInfo()
          const type = created.getProviderType()
          setSystemPromptInfo(info)
          setProviderType(type)
          setActiveModelId(created.getActiveModelId())

          // 首次创建立即持久化一次
          aiChatSessionManager.saveSession(tabId, {
            state: initialState,
            systemPromptInfo: info,
            providerType: type,
            entryMode,
            initialContext,
          })
        }
      } catch (e) {
        if (cancelled) return
        setError(e as Error)
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void startSession()

    return () => {
      cancelled = true
      setSession((prev) => {
        if (prev) {
          prev.dispose()
        }
        return null
      })
    }
  }, [open, entryMode, initialContext, tabId])

  // Load available models
  useEffect(() => {
    if (!open) return
    const loadModels = async () => {
      const { loadAiSettingsState } = await import('../../config/aiSettingsRepo')
      const settings = await loadAiSettingsState()
      const models = settings.providers.flatMap((p) =>
        p.models.map((m) => ({
          id: m.id,
          providerName: p.name,
        })),
      )
      setRawModels(models)
    }
    void loadModels()
  }, [open])

  const isGenerating = !!state?.viewMessages.some((m) => m.streaming) || loading

  const send = useCallback(
    async (content: string, options?: { hideUserInView?: boolean }) => {
      if (!session) return
      setError(null)
      setLoading(true)
      const attachmentsToSend = pendingAttachments
      if (attachmentsToSend.length > 0) {
        setPendingAttachments([])
      }
      try {
        await session.sendUserMessage(content, {
          hideInView: options?.hideUserInView,
          attachments: attachmentsToSend.length > 0 ? attachmentsToSend : undefined,
        })
      } catch (error) {
        const err = error as Error
        if (err.name !== 'AbortError' && attachmentsToSend.length > 0) {
          setPendingAttachments((current) => mergePendingAttachments(attachmentsToSend, current))
        }
        throw error
      } finally {
        setLoading(false)
        setState(session.getState())
        setSystemPromptInfo(session.getSystemPromptInfo())
      }
    },
    [session, pendingAttachments],
  )

  const uploadFiles = useCallback(async (files: File[]) => {
    if (!session) {
      console.warn('[useAiChat] uploadFiles ignored: no session')
      return
    }
    console.warn('[useAiChat] uploadFiles starting for:', files.map(f => f.name))
    setUploadingCount(prev => prev + files.length)
    try {
      const results = await Promise.all(
        files.map(file => session.uploadAttachment(file))
      )
      console.warn('[useAiChat] uploadFiles success:', results)
      setPendingAttachments(prev => [...prev, ...results])
    } catch (e) {
      console.warn('[useAiChat] uploadFiles error:', e)
      setError(e as Error)
    } finally {
      setUploadingCount(prev => Math.max(0, prev - files.length))
    }
  }, [session])

  const removeAttachment = useCallback((id: string) => {
    console.warn('[useAiChat] removeAttachment:', id)
    setPendingAttachments(prev => prev.filter(a => a.id !== id))
  }, [])

  const sendVisionTask = useCallback(
    async (task: VisionTask, options?: { hideUserInView?: boolean }) => {
      if (!session) return
      setError(null)
      setLoading(true)
      try {
        await session.sendVisionTask(task, { hideInView: options?.hideUserInView })
      } finally {
        setLoading(false)
        setState(session.getState())
        setSystemPromptInfo(session.getSystemPromptInfo())
      }
    },
    [session],
  )

  const changeRole = useCallback(
    async (roleId: string) => {
      if (!session) return
      setError(null)
      await session.setActiveRole(roleId)
      setSystemPromptInfo(session.getSystemPromptInfo())
    },
    [session],
  )

  const changeModel = useCallback(
    async (modelId: string) => {
      if (!session) return
      setError(null)
      try {
        console.warn('[useAiChat] changing model to:', modelId)
        await session.setActiveModel?.(modelId)

        // 关键点：切换后立即重新获取 providerType 并更新 UI 状态
        const nextProviderType = session.getProviderType()
        console.warn('[useAiChat] model change complete. nextProviderType:', nextProviderType)

        setActiveModelId(session.getActiveModelId?.() ?? modelId)
        setProviderType(nextProviderType)
      } catch (e) {
        console.error('[useAiChat] changeModel error:', e)
        setError(e as Error)
      }
    },
    [session],
  )

  const DEFAULT_VISION_PROMPT = '请详细识别并描述这张图片中的内容。如果图片中包含文字、公式、表格、题目或文档，请先完整提取关键信息，再直接回答。若图片信息不足，请明确说明。'

  const sendMessage = useCallback(
    async (
      input: string,
      options?: {
        contextPrefix?: string | null;
        contextPrefixUsed?: boolean;
        onContextUsed?: () => void;
        attachedImageDataUrl?: string | null;
        onClearAttachedImage?: () => void;
        onRestoreAttachedImage?: (dataUrl: string) => void;
      }
    ) => {
      if (!session) return
      setError(null)

      const raw = input
      const trimmed = raw.trim()
      const isDify = providerType === 'dify'
      const attachmentsToSend = isDify ? pendingAttachments : []
      const attachedImageToSend = !isDify ? options?.attachedImageDataUrl ?? null : null
      const hasAttachments = isDify ? attachmentsToSend.length > 0 : !!attachedImageToSend

      // 没有文字、没有上下文、也没有图片时不发送
      if (!trimmed && !options?.contextPrefix && !hasAttachments) return

      const basePrompt = trimmed || (hasAttachments ? DEFAULT_VISION_PROMPT : '')

      let finalContent = basePrompt
      let hideUserInView = false

      if (options?.contextPrefix && !options?.contextPrefixUsed) {
        finalContent = basePrompt ? `${options.contextPrefix}\n\n${basePrompt}` : options.contextPrefix
        options.onContextUsed?.()
        // 有真实输入时在 UI 保留这条“提问”消息；
        // 仅在“纯上下文（只发选区/文件，不输入问题）”时隐藏 user 气泡。
        hideUserInView = !basePrompt
      }

      setLoading(true)
      if (attachmentsToSend.length > 0) {
        setPendingAttachments([])
      }
      if (attachedImageToSend) {
        options?.onClearAttachedImage?.()
      }
      try {
        if (attachedImageToSend && !isDify) {
          const visionTask: VisionTask = {
            prompt: finalContent,
            images: [{ kind: 'data_url', dataUrl: attachedImageToSend }],
          }
          await session.sendVisionTask(visionTask, { hideInView: hideUserInView })
        } else {
          await session.sendUserMessage(finalContent, {
            hideInView: hideUserInView,
            attachments: attachmentsToSend.length > 0 ? attachmentsToSend : undefined,
            // 只在 UI 中展示用户真实输入的问题部分，
            // selection/file 上下文只进入 engineHistory，不出现在气泡里。
            viewContent: basePrompt,
          })
        }
      } catch (e) {
        const error = e as Error
        if (error.name !== 'AbortError') {
          if (attachmentsToSend.length > 0) {
            setPendingAttachments((current) => mergePendingAttachments(attachmentsToSend, current))
          }
          if (attachedImageToSend) {
            options?.onRestoreAttachedImage?.(attachedImageToSend)
          }
          console.error('[useAiChat] sendMessage error:', e)
          setError(error)
        }
      } finally {
        setLoading(false)
        setState(session.getState())
        setSystemPromptInfo(session.getSystemPromptInfo())
      }
    },
    [session, providerType, pendingAttachments],
  )

  const stop = useCallback(() => {
    console.log('[useAiChat] stop called', { hasSession: !!session })
    if (session) {
      session.stopRunningStream()
    }
  }, [session])

  const stopAndTruncate = useCallback(
    (messageId: string, length: number) => {
      console.log('[useAiChat] stopAndTruncate called', { messageId, length, hasSession: !!session })
      if (session) {
        session.stopAndTruncate(messageId, length)
      }
    },
    [session],
  )

  const resetError = useCallback(() => {
    setError(null)
  }, [])

  const getRecentMessagesForDigest: UseAiChatResult['getRecentMessagesForDigest'] = useCallback(
    (limit: number) => {
      const messages = state?.viewMessages ?? []
      const visible = messages.filter((m) => !m.hidden)
      if (limit <= 0 || visible.length <= limit) return visible
      return visible.slice(-limit)
    },
    [state],
  )

  const importSessionMessages = useCallback<UseAiChatResult['importSessionMessages']>(
    async (messages) => {
      if (!session || !state) throw new Error('当前 AI 会话尚未加载完成')
      if (state.viewMessages.some((message) => message.streaming)) {
        throw new Error('当前会话正在生成内容，请生成完成后再导入')
      }

      const existingKeys = new Set(state.engineHistory.map((message) => `${message.role}\u0000${message.content}`))
      const nextEngineHistory = [...state.engineHistory]
      const nextViewMessages = [...state.viewMessages]
      let imported = 0
      let skipped = 0

      messages.forEach((message, index) => {
        const content = message.content.trim()
        if (!content || (message.role !== 'user' && message.role !== 'assistant')) {
          skipped += 1
          return
        }
        const key = `${message.role}\u0000${content}`
        if (existingKeys.has(key)) {
          skipped += 1
          return
        }
        existingKeys.add(key)
        nextEngineHistory.push({ role: message.role, content })
        nextViewMessages.push({
          id: message.id?.trim() || `imported:${Date.now()}:${index}`,
          role: message.role,
          content,
          source: 'original',
        })
        imported += 1
      })

      if (imported === 0) return { imported: 0, skipped }
      const nextState = { ...state, engineHistory: nextEngineHistory, viewMessages: nextViewMessages }
      session.replaceState(nextState)
      setState(nextState)
      return { imported, skipped }
    },
    [session, state],
  )

  return {
    loading: isGenerating, // Rename derived state to loading for UI compatibility
    state,
    importSessionMessages,
    systemPromptInfo,
    providerType,
    error,
    send,
    sendMessage,
    sendVisionTask,
    stop,
    stopAndTruncate,
    changeRole,
    changeModel,
    resetError,
    availableModels: rawModels,
    activeModelId,
    pendingAttachments,
    uploadFiles,
    removeAttachment,
    isUploading: uploadingCount > 0,
    getRecentMessagesForDigest,
  }
}

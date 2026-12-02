import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { UNTITLED_FILE_PATH, isTransientFilePath } from '../modules/files/filePathState'
import type { EditorTab } from '../types/tabs'
import type { MoveOutcome } from '../modules/files/ports/fileMovePort'
import { relocateMarkdown, sameFilePath } from '../modules/markdown/references/relocationPlanner'

export type UseTabsOptions = {
  onRequestCloseCurrentTab?: () => void
  onBeforeActiveTabChange?: (nextTabId: string | null) => void
}

const DEFAULT_UNTITLED = UNTITLED_FILE_PATH

function deriveTitleFromPath(path: string): string {
  if (!path) return DEFAULT_UNTITLED
  const parts = path.split(/[/\\]/)
  const last = parts[parts.length - 1]
  return last || path || DEFAULT_UNTITLED
}

function createEmptyTab(id: string): EditorTab {
  return {
    id,
    title: DEFAULT_UNTITLED,
    path: DEFAULT_UNTITLED,
    content: '',
    dirty: false,
  }
}

function createTabRecord(tab: EditorTab, contents: Map<string, string>, contentOverride?: string): EditorTab {
  const hasInlineContent = Object.prototype.hasOwnProperty.call(tab, 'content')
  const content = contentOverride ?? (hasInlineContent ? tab.content : contents.get(tab.id) ?? '')
  const tabId = tab.id
  contents.set(tab.id, content)

  const record = {
    id: tab.id,
    title: tab.title,
    path: tab.path,
    dirty: tab.dirty,
    source: tab.source,
  } as EditorTab
  Object.defineProperty(record, 'content', {
    configurable: false,
    enumerable: true,
    get: () => contents.get(tabId) ?? '',
  })
  return record
}

export function useTabs(options?: UseTabsOptions) {
  // if (import.meta.env.DEV) {
  //   console.log('[useTabs] hook 已初始化')
  // }
  const idRef = useRef(1)
  const contentsRef = useRef(new Map<string, string>())
  const [tabs, setTabs] = useState<EditorTab[]>(() => {
    // 初始不创建标签，返回空数组
    return []
  })
  const [activeId, setActiveId] = useState<string | null>(() => null)
  useEffect(() => {
    const openIds = new Set(tabs.map((tab) => tab.id))
    for (const id of contentsRef.current.keys()) {
      if (!openIds.has(id)) contentsRef.current.delete(id)
    }
  }, [tabs])
  const onBeforeActiveTabChange = options?.onBeforeActiveTabChange
  const onBeforeActiveTabChangeRef = useRef(onBeforeActiveTabChange)
  useEffect(() => {
    onBeforeActiveTabChangeRef.current = onBeforeActiveTabChange
  }, [onBeforeActiveTabChange])

  const activateTab = useCallback((id: string) => {
    onBeforeActiveTabChangeRef.current?.(id)
    setActiveId(id)
  }, [])

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeId) ?? null,
    [tabs, activeId],
  )

  const createTab = useCallback(
    (opts?: { title?: string; path?: string; content?: string; source?: EditorTab['source'] }) => {
      const nextId = String(++idRef.current)
      const base = createEmptyTab(nextId)
      const path = opts?.path ?? base.path
      const tab = createTabRecord({
        ...base,
        ...opts,
        path,
        title: opts?.title ?? (path ? deriveTitleFromPath(path) : base.title),
        content: opts?.content ?? base.content,
      }, contentsRef.current)
      setTabs((prev) => [...prev, tab])
      activateTab(nextId)
      return tab
    },
    [activateTab],
  )

  const setActiveTab = useCallback((id: string) => {
    activateTab(id)
  }, [activateTab])

  const closeTab = useCallback(
    (id: string) => {
      const closedIndex = tabs.findIndex((tab) => tab.id === id)
      if (closedIndex < 0) return

      const next = tabs.filter((tab) => tab.id !== id)
      setTabs(next)

      if (id !== activeId) return

      // Prefer the previous tab. When closing the first tab, wrap to the
      // last remaining tab to keep tab navigation cyclic.
      const fallback = next[closedIndex - 1] ?? next[next.length - 1]
      onBeforeActiveTabChangeRef.current?.(fallback?.id ?? null)
      if (fallback) {
        setActiveId(fallback.id)
      } else {
        setActiveId(null)
      }
    },
    [activeId, activateTab, tabs],
  )

  const closeTabs = useCallback((ids: string[]) => {
    const closing = new Set(ids)
    const next = tabs.filter((tab) => !closing.has(tab.id))
    if (next.length === tabs.length) return
    setTabs(next)
    if (activeId && closing.has(activeId)) {
      const fallback = next[next.length - 1] ?? null
      onBeforeActiveTabChangeRef.current?.(fallback?.id ?? null)
      setActiveId(fallback?.id ?? null)
    }
  }, [activeId, tabs])

  const updateTabContent = useCallback(
    (id: string, content: string, options?: { markDirty?: boolean }) => {
      const shouldMarkDirty = options?.markDirty ?? true
      if (!contentsRef.current.has(id)) return
      contentsRef.current.set(id, content)
      setTabs((prev) => {
        const current = prev.find((tab) => tab.id === id)
        if (!current) return prev
        const nextDirty = shouldMarkDirty ? true : current.dirty
        if (current.dirty === nextDirty) return prev
        return prev.map((tab) => tab.id === id
          ? createTabRecord({ ...tab, dirty: nextDirty }, contentsRef.current)
          : tab)
      })
    },
    [],
  )

  const updateActiveContent = useCallback(
    (content: string, options?: { markDirty?: boolean }) => {
      if (!activeId) return
      updateTabContent(activeId, content, options)
    },
    [activeId, updateTabContent],
  )

  const updateActiveMeta = useCallback(
    (path: string, dirty: boolean) => {
      if (!activeId) return
      setTabs((prev) => {
        let changed = false
        const next = prev.map((t) => {
          if (t.id !== activeId) return t
          const nextTitle = deriveTitleFromPath(path)
          if (t.path === path && t.title === nextTitle && t.dirty === dirty) return t
          changed = true
          return createTabRecord({
            ...t,
            path,
            title: nextTitle,
            dirty,
          }, contentsRef.current)
        })
        return changed ? next : prev
      })
    },
    [activeId],
  )

  const markTabSaved = useCallback((id: string, path: string, savedContent: string, latestContent?: string) => {
    if (!contentsRef.current.has(id)) return
    if (latestContent !== undefined) contentsRef.current.set(id, latestContent)
    setTabs(prev => {
      let changed = false
      const next = prev.map(tab => {
        if (tab.id !== id) return tab
        const content = contentsRef.current.get(id) ?? ''
        const title = deriveTitleFromPath(path)
        const dirty = content !== savedContent
        if (tab.path === path && tab.title === title && tab.dirty === dirty) return tab
        changed = true
        return createTabRecord({ ...tab, path, title, dirty }, contentsRef.current)
      })
      return changed ? next : prev
    })
  }, [])

  const updateTabsPathByPath = useCallback(
    (oldPath: string, newPath: string) => {
      if (!oldPath || !newPath) return
      setTabs((prev) => {
        let changed = false
        const next = prev.map((t) => {
          if (t.path !== oldPath) return t
          const nextTitle = deriveTitleFromPath(newPath)
          if (t.path === newPath && t.title === nextTitle) return t
          changed = true
          return createTabRecord({
            ...t,
            path: newPath,
            title: nextTitle,
          }, contentsRef.current)
        })
        return changed ? next : prev
      })
    },
    [],
  )

  const applyFileMove = useCallback((outcome: MoveOutcome, contentById: Map<string, string>) => {
    setTabs(previous => {
      let changed = false
      const next = previous.map(tab => {
        if (!tab.path || isTransientFilePath(tab.path)) return tab
        const moved = sameFilePath(tab.path, outcome.oldPath)
        if (!moved) return tab
        changed = true
        const path = outcome.newPath
        const saved = outcome.documents.find(document => sameFilePath(document.path, path))
        const content = contentById.get(tab.id) ?? relocateMarkdown(tab.content, tab.path, outcome)
        return createTabRecord({ ...tab, path, title: deriveTitleFromPath(path), dirty: saved ? content !== saved.content : tab.dirty }, contentsRef.current, content)
      })
      return changed ? next : previous
    })
  }, [])

  const closeCurrentTab = useCallback(
    () => {
      if (import.meta.env.DEV) {
        console.log('[closeCurrentTab] 被调用')
      }
      if (!activeId) {
        if (import.meta.env.DEV) {
          console.warn('[closeCurrentTab] 没有激活标签，跳过')
        }
        return
      }

      const tab = tabs.find(t => t.id === activeId)
      if (!tab) {
        if (import.meta.env.DEV) {
          console.warn('[closeCurrentTab] 未找到当前标签，跳过', { activeId, tabs: tabs.map(t => t.id) })
        }
        return
      }

      if (import.meta.env.DEV) {
        console.log('[closeCurrentTab] 当前标签状态', { tabId: tab.id, title: tab.title, dirty: tab.dirty })
      }

      // 如果提供了 UI 层的确认回调，优先使用（与 TabBar 保持一致）
      if (options?.onRequestCloseCurrentTab) {
        if (import.meta.env.DEV) {
          console.log('[closeCurrentTab] 使用 App 层的确认对话框')
        }
        options.onRequestCloseCurrentTab()
        return
      }

      // 回退实现：如果有未保存变更，使用浏览器确认对话框
      if (tab.dirty) {
        if (import.meta.env.DEV) {
          console.log('[closeCurrentTab] 准备弹出确认对话框...')
        }
        const shouldClose = window.confirm(
          `标签 "${tab.title}" 有未保存的更改。关闭将丢弃所有更改，是否继续？`
        )
        if (import.meta.env.DEV) {
          console.log('[closeCurrentTab] 用户选择:', { shouldClose })
        }
        if (!shouldClose) {
          if (import.meta.env.DEV) {
            console.log('[closeCurrentTab] 用户取消关闭')
          }
          return
        }
      }

      if (import.meta.env.DEV) {
        console.log('[closeCurrentTab] 关闭当前标签', { tabId: tab.id, title: tab.title })
      }
      // 复用现有的 closeTab 逻辑
      closeTab(activeId)
    },
    [activeId, tabs, closeTab, options?.onRequestCloseCurrentTab],
  )

  const getUnsavedTabs = useCallback(() => {
    return tabs.filter(t => t.dirty)
  }, [tabs])

  const markActiveTabDirty = useCallback(() => {
    if (!activeId) return
    setTabs(prev => {
      let changed = false
      const next = prev.map(t => {
        if (t.id !== activeId || t.dirty) return t
        changed = true
        return createTabRecord({ ...t, dirty: true }, contentsRef.current)
      })
      return changed ? next : prev
    })
  }, [activeId])

  return {
    tabs,
    activeId,
    activeTab,
    createTab,
    setActiveTab,
    closeTab,
    closeTabs,
    closeCurrentTab,
    getUnsavedTabs,
    updateTabContent,
    updateActiveContent,
    updateActiveMeta,
    markTabSaved,
    updateTabsPathByPath,
    applyFileMove,
    markActiveTabDirty,
  }
}

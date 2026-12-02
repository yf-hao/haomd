import { moveWorkspaceFile } from '../modules/files/application/moveWorkspaceFile'
import { tauriFileMovePort } from '../modules/files/adapters/tauriFileMovePort'
import { workspaceDocumentOperations } from '../modules/document/documentOperationCoordinator'
import { planWithWorker } from '../modules/files/application/relocationWorker'
import { relocateMarkdown, sameFilePath, type FileRelocation } from '../modules/markdown/references/relocationPlanner'
import { relocateCodeMirrorDocument } from './Editor/relocateDocument'
import { lazy, Suspense, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { EditorView, type ViewUpdate } from '@codemirror/view'
import { invoke } from '@tauri-apps/api/core'
import { open as openDialog } from '@tauri-apps/plugin-dialog'
import { ConflictModal } from './ConflictModal'
import { ConfirmDialog } from './ConfirmDialog'
import PreviewErrorBoundary from './PreviewErrorBoundary'
import { InsertTableDialog } from './InsertTableDialog'
import { AlarmDialog } from './AlarmDialog'
import { AlarmRingDialog } from './AlarmRingDialog'
import { MathSymbolDialog } from './MathSymbolDialog'
import { CalendarDialog } from './CalendarDialog'
import { ReminderToolDialog } from './ReminderToolDialog'
import { PomodoroDialog } from './PomodoroDialog'
import { MusicPlayerDialog } from './MusicPlayerDialog'
import { AboutDialog } from './AboutDialog'
import { IssueReportDialog } from './IssueReportDialog'
import { ReleaseNotesDialog } from './ReleaseNotesDialog'
import { TextColorDialog } from './TextColorDialog'
import { TabBar } from './TabBar'
import { FileContextMenu } from './FileContextMenu'
import { Sidebar, type SidebarContextActionPayload, type SidebarContextTargetKind } from './Sidebar'
import { OutlinePanel } from './OutlinePanel'
import { GlobalSearchPanel } from './GlobalSearchPanel'
import { SessionsPanel } from './SessionsPanel'
import { NotesPanel } from './NotesPanel'
import { SkillsPanel } from './SkillsPanel'
import { WorkflowsPanel } from './WorkflowsPanel'
import { ImaPanel } from './ImaPanel'
import type { EditorTabSource } from '../types/tabs'
import { imaContentToMarkdown } from '../modules/ima/imaContent'
import { SidebarBackgroundShell } from './SidebarBackgroundShell'
import { Welcome } from './Welcome'
import { SearchBar } from './Editor/SearchBar'
import { createCodeMirrorSearchController, type SearchController } from './Editor/searchController'
import type { EditorTransientSearchQuery } from './EditorPane'
import { buildSearchScope } from '../modules/search/searchScopeService'
import type { SearchScope } from '../modules/search/types'
import { useOutlineModel } from '../hooks/useOutlineModel'
import { useEditorDocumentSync } from '../hooks/useEditorDocumentSync'
import { createPreviewScheduler } from '../modules/markdown/preview/previewScheduler'
import { createPreviewStore } from '../hooks/usePreviewStore'
import type { OutlineItem } from '../modules/outline/parser'
import type { OutlineHeading } from '../modules/outline/outlineSource'
import { getMarkdownOutlineFallbackTarget, getWysiwygOutlineNavigationTarget } from '../modules/outline/outlineNavigation'
import { useWorkspaceLayout } from '../hooks/useWorkspaceLayout'
import { AiChatCommandBridgeContext } from '../modules/ai/ui/AiChatCommandBridgeContext'
import type { AiChatSessionKey } from '../modules/ai/application/aiChatSessionService'
import type { ConversationState } from '../modules/ai/domain/chatSession'
import type { ExportedAiMessage, ExportedAiSession } from '../modules/ai/export/AiSessionExportModel'
import { aiChatSessionManager } from '../modules/ai/application/localStorageAiChatSessionManager'
import { registerEditorInsertBelow, registerEditorReplaceSelection, registerEditorCreateAndInsert, insertMarkdownAtCursorBelow } from '../modules/ai/platform/editorInsertService'
import {
  removeBlankLines,
  removeTableCodeGapBlankLines,
  type RemoveBlankLinesScope,
} from '../modules/document/application/removeBlankLinesService'
import { useFilePersistence } from '../hooks/useFilePersistence'
import { useTabs } from '../hooks/useTabs'
import { useCommandSystem } from '../hooks/useCommandSystem'
import { useSidebar } from '../hooks/useSidebar'
import { useSidebarClipboard } from '../hooks/useSidebarClipboard'
import { useSidebarBatchDelete } from '../hooks/useSidebarBatchDelete'
import { entryContainsPath, isDirectoryEntry, type FileBrowserEntry } from '../domain/fileBrowserSelection'
import { batchFailureDetails } from '../modules/files/application/fileBatchOperations'
import { onOpenRecentFile } from '../modules/platform/menuEvents'
import { copyFsEntry, createFolder, deleteFsEntry, listFolder, writeFile, renameFsEntry } from '../modules/files/service'
import { usePdfPanel } from '../hooks/usePdfPanel'
import { useAiChatPanel } from '../hooks/useAiChatPanel'
import { useHugeDoc } from '../hooks/useHugeDoc'
import { useCursorMemory } from '../hooks/useCursorMemory'
import { BrowserDocumentsWorkspace } from './BrowserDocumentsWorkspace'
import { useSidebarResize } from '../hooks/useSidebarResize'
import { useNativeBridge } from '../hooks/useNativeBridge'
import { useNativePaste } from '../hooks/useNativePaste'
import { usePomodoroController } from '../modules/tools/pomodoro/usePomodoroController'
import { useAlarmScheduler } from '../modules/tools/alarm/useAlarmScheduler'
import { useAlarmMusicPauseSync } from '../modules/tools/alarm/useAlarmMusicPauseSync'
import {
  onClipboardImageReady,
  onClipboardImageSaveError,
  onNativePasteImage,
} from '../modules/platform/clipboardEvents'
import { pasteClipboardImage } from '../modules/platform/clipboardPasteService'
import { openTerminalAt } from '../modules/platform/terminalService'
import { openInFileManager } from '../modules/platform/fileExplorerService'
import { getFilePathIdentity } from '../modules/files/filePathState'
import { FileOpenCoordinator } from '../modules/files/fileOpenCoordinator'
import { buildImageSuggestedName, loadDefaultImagePathStrategyConfig, resolveImageTarget } from '../modules/images/imagePasteStrategy'
import {
  hasRemoteImagesInHtml,
  localizeRemoteImagesInHtml,
} from '../modules/images/remoteImagePasteService'
import { htmlToMarkdown } from '../modules/markdown/htmlToMarkdown'
import {
  buildImportedWordTabTitle,
  cleanupImportedWordTemp,
  cleanupStaleImportedWordTemps,
  finalizeImportedWordDocument,
  importWordDocxToTempMarkdown,
  isWordDocxPath,
  pickWordDocxImportPath,
  pickImportedWordSavePath,
} from '../modules/import/word/service'
import type { ImportedWordState } from '../modules/import/word/types'
import {
  registerApplyHeadingLevel,
  registerResetHeadingToParagraph,
  registerEmphasizeSelection,
  registerToggleStrikethrough,
  registerInsertCodeBlock,
  registerInsertMathSymbol,
  registerApplyTextColor,
  registerClearTextColor,
  registerGetCurrentTextColor,
  registerGetCurrentTextColorTarget,
  registerApplyTextColorToTarget,
  registerApplyBackgroundColor,
  registerClearBackgroundColor,
  applyTextColor,
  clearTextColor,
  applyBackgroundColor,
  clearBackgroundColor,
} from '../modules/editor/formatService'
import { useI18n } from '../modules/i18n/I18nContext'
import { useThemeContext } from '../modules/theme/ThemeContext'
import { buildBackgroundImageVars, resolveManagedBackgroundImageUrl } from '../modules/theme/backgroundImageRuntime'
import {
  applyTextColorSyntax,
  applyBackgroundColorSyntax,
  clearTextColorSyntax,
  clearBackgroundColorSyntax,
  getEnclosingTextColorBlock,
  getEnclosingBackgroundColorBlock,
  getTextColorAtRange,
  normalizeTextColor,
} from '../modules/markdown/extensions/colorMark'
import { extractFrontMatter, upsertFrontMatterValue } from '../modules/markdown/frontMatter'
import {
  BACKGROUND_COLOR_PRESETS,
  MAX_RECENT_TEXT_COLORS,
  RECENT_BACKGROUND_COLORS_STORAGE_KEY,
  RECENT_TEXT_COLORS_STORAGE_KEY,
} from '../modules/editor/textColorPalette'
import { createTextColorTarget, isTextColorTargetActive, type TextColorTarget } from '../modules/editor/textColorTarget'
import { setWorkspaceMountedRoots } from '../modules/workspace/workspaceMountedRoots'
import { setActiveWorkspaceDirectory } from '../modules/workspace/workspaceActiveDirectory'
import { computeDirFromPath, resolveSelectionBaseDirectory } from '../modules/workspace/selectionBaseDirectory'
import { resolveCurrentWorkspaceRoot, resolveWorkspaceEntryByName, type WorkspaceEntryKind } from '../modules/workspace/workspaceEntryResolver'
import { isTransientFilePath } from '../modules/files/filePathState'
import { renameCurrentDocument } from '../modules/document/application/documentRenameService'
import { createDirectoryFromSelection } from '../modules/document/application/createDirectoryFromSelectionService'
import { createDirectoryInWorkspace } from '../modules/document/application/createDirectoryInWorkspaceService'
import { renameWorkspaceEntry } from '../modules/document/application/renameWorkspaceEntryService'
import type { WysiwygBlankLineAction, WysiwygFormatActions } from './Wysiwyg/WysiwygPane'
import { buildPdfAiChatDocPathKey } from '../modules/ai/domain/aiChatDocPathKey'
// 改为从内部动态加载，优化编辑性能
// import { exportToHtml } from '../modules/export/html'

const EditorPaneLazy = lazy(() =>
  import('./EditorPane').then((m) => ({ default: m.EditorPane }))
)

const PreviewPaneLazy = lazy(() =>
  import('./PreviewPane').then((m) => ({ default: m.PreviewPane }))
)

const PdfViewerLazy = lazy(() =>
  import('../modules/pdf/components/PdfViewer').then((m) => ({ default: m.PdfViewer }))
)

const AiChatPaneLazy = lazy(() =>
  import('../modules/ai/ui/AiChatPane').then((m) => ({ default: m.AiChatPane }))
)

const AiChatDialogLazy = lazy(() =>
  import('../modules/ai/ui/AiChatDialog').then((m) => ({ default: m.AiChatDialog }))
)

const DocConversationHistoryDialogLazy = lazy(() =>
  import('../modules/ai/ui/DocConversationHistoryDialog').then((m) => ({ default: m.DocConversationHistoryDialog }))
)

const GlobalMemoryDialogLazy = lazy(() =>
  import('../modules/ai/ui/GlobalMemoryDialog').then((m) => ({ default: m.GlobalMemoryDialog }))
)

const RecentFilesDialogLazy = lazy(() =>
  import('./RecentFilesDialog').then((m) => ({ default: m.RecentFilesDialog }))
)

const WysiwygPaneLazy = lazy(() =>
  import('./Wysiwyg/WysiwygPane').then((m) => ({ default: m.WysiwygPane }))
)

function LoadingFallback({ label, className }: { label: string; className: string }) {
  return (
    <div className={className} role="status" aria-label={label}>
      <span className="loading-spinner" aria-hidden="true" />
    </div>
  )
}

export type EditMode = 'source' | 'wysiwyg'
const STORAGE_EDIT_MODE = 'haomd:editMode'

/** 阻止 overflow:hidden 容器被浏览器焦点跟随自动滚动 */
const preventContainerScroll = (e: React.UIEvent<HTMLElement>) => {
  const el = e.currentTarget
  if (el.scrollTop !== 0 || el.scrollLeft !== 0) {
    el.scrollTop = 0
    el.scrollLeft = 0
  }
}

export type LeftPanelId = 'files' | 'search' | 'outline' | 'pdf' | 'sessions' | 'notes' | 'skills' | 'workflows' | 'ima' | 'browser-documents' | null
export type InitialWorkspaceAction = 'new' | 'open' | 'open_folder' | 'open_recent' | null

export interface WorkspaceShellProps {
  activeLeftPanel: LeftPanelId
  onLeftPanelToggle: (id: Exclude<LeftPanelId, null>) => void
  toggleSidebarVisible: () => void
  isTauriEnv: () => boolean
  initialAction: InitialWorkspaceAction
  initialOpenRecentPath?: string | null
  initialOpenRecentIsFolder?: boolean | null
  onInitialActionHandled?: () => void
  onDocumentStatsChange?: (stats: { charCount: number | null }) => void
  /** 将 WorkspaceShell 内部的 statusMessage 透出给上层 App 用于状态栏展示 */
  onStatusMessageChange?: (msg: string) => void
  onSearchScopeChange?: (scope: SearchScope) => void
}

const countDocumentChars = (text: string): number => {
  if (!text) return 0
  // 简单实现：统计非空白字符数，汉字/字母/数字/标点都计入
  const noWhitespace = text.replace(/\s/g, '')
  return noWhitespace.length
}

const PREVIEW_OPEN_DEFER_MS = 120

const seed = ''

function findOutlineItemByPage(items: OutlineItem[], page: number): OutlineItem | null {
  for (const item of items) {
    const childMatch = item.children ? findOutlineItemByPage(item.children, page) : null
    if (childMatch) return childMatch
    if (item.page === page) return item
  }
  return null
}

export function WorkspaceShell({
  activeLeftPanel,
  onLeftPanelToggle,
  toggleSidebarVisible,
  isTauriEnv,
  initialAction,
  initialOpenRecentPath,
  initialOpenRecentIsFolder,
  onInitialActionHandled,
  onDocumentStatsChange,
  onStatusMessageChange,
  onSearchScopeChange,
}: WorkspaceShellProps) {
  const { t } = useI18n()
  const { themeSettings } = useThemeContext()
  const [markdown, setMarkdown] = useState(seed)
  const [editorMarkdown, setEditorMarkdown] = useState(seed)
  const [previewStore] = useState(() => createPreviewStore(seed))
  const [activeLine, setActiveLine] = useState(1)
  // 预览专用的行号：对 activeLine 做轻量节流后再驱动 Preview，降低重渲染频率
  const [previewActiveLine, setPreviewActiveLine] = useState(1)
  const [isPreviewLoading, setIsPreviewLoading] = useState(false)
  const [selectedFolderPath, setSelectedFolderPath] = useState<string | null>(null)
  const [activeWorkspaceDirectoryPath, setActiveWorkspaceDirectoryPath] = useState<string | null>(null)
  const markdownRef = useRef(markdown)
  const activeLineRef = useRef(activeLine)
  activeLineRef.current = activeLine
  const lastActiveIdForPreviewRef = useRef<string | null>(null)
  const sourceEditorRevisionRef = useRef(0)
  const clearSourceDocumentSyncRef = useRef<(() => void) | null>(null)
  const flushSourceEditorRef = useRef<((tabId?: string) => string | null) | null>(null)
  const editorViewRef = useRef<EditorView | null>(null)
  const hasPendingSourceEditsRef = useRef<((tabId: string | null) => boolean) | null>(null)
  const resetSourceDirtyTrackingRef = useRef<(() => void) | null>(null)
  const textColorTargetRef = useRef<TextColorTarget | null>(null)
  const backgroundColorTargetRef = useRef<TextColorTarget | null>(null)
  const preserveTextColorTargetOnNextChangeRef = useRef(false)

  const [aboutOpen, setAboutOpen] = useState(false)
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false)
  const [issueReportOpen, setIssueReportOpen] = useState(false)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [aiChatSessionKey, setAiChatSessionKey] = useState<AiChatSessionKey>('global')
  const [currentAiChatSessionState, setCurrentAiChatSessionState] = useState<ConversationState | null>(null)
  const currentSessionImporterRef = useRef<
    ((messages: ExportedAiMessage[]) => Promise<{ imported: number; skipped: number }>) | null
  >(null)

  useEffect(() => {
    setCurrentAiChatSessionState(null)
  }, [aiChatSessionKey])

  const handleAiChatSessionStateChange = useCallback(
    (sessionKey: string, nextState: ConversationState | null) => {
      if (sessionKey !== aiChatSessionKey) return
      setCurrentAiChatSessionState(nextState)
    },
    [aiChatSessionKey],
  )

  const registerCurrentSessionImporter = useCallback(
    (importer: (messages: ExportedAiMessage[]) => Promise<{ imported: number; skipped: number }>) => {
      currentSessionImporterRef.current = importer
      return () => {
        if (currentSessionImporterRef.current === importer) {
          currentSessionImporterRef.current = null
        }
      }
    },
    [],
  )

  const importCurrentSession = useCallback(async (session: ExportedAiSession) => {
    const importer = currentSessionImporterRef.current
    if (!importer) throw new Error('当前活动栏会话尚未加载完成')
    return importer(session.messages)
  }, [])

  useEffect(() => {
    if (activeLeftPanel !== 'search') {
      setTransientSearchQuery(null)
    }
  }, [activeLeftPanel])

  // Other States
  const [editorZoom, setEditorZoom] = useState(() => {
    if (typeof localStorage === 'undefined') return 1.0
    const stored = localStorage.getItem('haomd:editor:zoom')
    if (!stored) return 1.0
    const n = Number(stored)
    if (!Number.isFinite(n)) return 1.0
    if (n < 0.25) return 0.25
    if (n > 3) return 3
    return n
  })
  useEffect(() => {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem('haomd:editor:zoom', String(editorZoom))
    } catch (e) {
      console.error('Failed to save editor zoom to localStorage', e)
    }
  }, [editorZoom])
  const [activeOutlineId, setActiveOutlineId] = useState<string | null>(null)
  const [wysiwygOutlineHeadings, setWysiwygOutlineHeadings] = useState<OutlineHeading[]>([])
  const [pdfOutlineItems, setPdfOutlineItems] = useState<OutlineItem[]>([])
  const [pdfOutlineLoading, setPdfOutlineLoading] = useState(false)
  const [pdfCurrentPage, setPdfCurrentPage] = useState<number | null>(null)
  const [pdfOutlineRequestedPage, setPdfOutlineRequestedPage] = useState<{ page: number } | null>(null)
  const [isCreatingTab, setIsCreatingTab] = useState(false)
  const [foldRegions, setFoldRegions] = useState<{ fromLine: number; toLine: number }[]>([])
  const [inlineNewFileDir, setInlineNewFileDir] = useState<string | null>(null)
  const [inlineNewFolderDir, setInlineNewFolderDir] = useState<string | null>(null)
  const [inlineRenamePath, setInlineRenamePath] = useState<string | null>(null)
  const [focusRequest, setFocusRequest] = useState<{ localLine: number; columnStart?: number } | null>(null)
  const [wysiwygFocusRequest, setWysiwygFocusRequest] = useState(0)
  const [transientSearchQuery, setTransientSearchQuery] = useState<EditorTransientSearchQuery | null>(null)
  const [, setPreviewSelectionTextState] = useState<string | null>(null)
  const pendingSourceCursorRestoreRef = useRef<{
    tabId: string | null
    globalLine: number
    columnStart?: number
  } | null>(null)
  const pdfSelectionGetterRef = useRef<(() => string | null) | null>(null)
  const previewSelectionGetterRef = useRef<(() => string | null) | null>(null)
  const previewSelectionTextRef = useRef<string | null>(null)
  const transientMenuSelectionRef = useRef<{
    tabId: string
    text: string
    expiresAt: number
  } | null>(null)
  const pdfZoomActionsRef = useRef<{
    zoomIn: () => number | null
    zoomOut: () => number | null
    zoomReset: () => number | null
  } | null>(null)
  const pdfShortcutActionsRef = useRef<{
    selectTool: () => void
    translateSelection: () => void
    activateMarkupTool: (tool: 'highlight' | 'underline' | 'strikeout' | 'squiggly') => void
    activateShapeTool: (tool: 'square' | 'circle' | 'line' | 'arrow') => void
    activateStampTool: () => void
    activateFreeTextTool: () => void
    addNote: () => void
    addDetachedNote: () => void
    deleteSelected: () => void
    selectColorIndex: (index: number) => void
  } | null>(null)
  const wysiwygSelectionGetterRef = useRef<(() => string | null) | null>(null)
  const wysiwygMarkdownGetterRef = useRef<(() => string) | null>(null)
  const wysiwygBlankLineActionRef = useRef<WysiwygBlankLineAction | null>(null)
  const wysiwygSaveSnapshotRef = useRef<(() => string) | null>(null)
  const wysiwygOutlineNavigatorRef = useRef<((target: { headingIndex: number; text: string; level: 1 | 2 | 3 | 4 | 5 | 6 }) => boolean) | null>(null)
  const wysiwygFormatActionsRef = useRef<WysiwygFormatActions | null>(null)
  const beforeActiveTabChangeRef = useRef<(nextTabId: string | null) => void>(() => {})
  type MarkdownSyncOptions = {
    markDirty?: boolean
    immediate?: boolean
    syncEditor?: boolean
    force?: boolean
  }
  const syncWysiwygMarkdownRef = useRef<((markdown: string, options?: MarkdownSyncOptions) => void) | null>(null)
  const skipWysiwygUnmountFlushRef = useRef(false)
  const guardedSaveRef = useRef<(() => Promise<any>) | null>(null)
  // Holds the flush function from WysiwygPane for forcing serialization before save
  const wysiwygFlushRef = useRef<(() => void) | null>(null)
  const wysiwygRelocationRef = useRef<((move: FileRelocation, nextBody: string) => string) | null>(null)
  const handleWysiwygRelocationReady = useCallback((handler: ((move: FileRelocation, nextBody: string) => string) | null) => { wysiwygRelocationRef.current = handler }, [])
  // Tracks the original markdown at the moment WYSIWYG mode was entered, per tab
  const wysiwygEntryMarkdownRef = useRef<string | null>(null)
  // Tracks whether the user has actually made edits while in WYSIWYG mode
  const wysiwygIsDirtyRef = useRef(false)
  const isProgrammaticScrollRef = useRef(false)
  const sourceEditorEpochRef = useRef(0)
  const sourceEditorTabIdRef = useRef<string | null>(null)
  const isWorkspaceMountedRef = useRef(true)

  useEffect(() => {
    isWorkspaceMountedRef.current = true
    return () => {
      isWorkspaceMountedRef.current = false
      sourceEditorEpochRef.current += 1
      sourceEditorTabIdRef.current = null
    }
  }, [])

  // 将编辑器的实时行号节流后再传给预览，使用 rAF 节流（~16ms）降低重渲染频率
  const previewLineRafRef = useRef<number | null>(null)
  useEffect(() => {
    if (previewLineRafRef.current != null) {
      cancelAnimationFrame(previewLineRafRef.current)
    }
    previewLineRafRef.current = requestAnimationFrame(() => {
      previewLineRafRef.current = null
      setPreviewActiveLine((prev) => (prev !== activeLine ? activeLine : prev))
    })

    return () => {
      if (previewLineRafRef.current != null) {
        cancelAnimationFrame(previewLineRafRef.current)
        previewLineRafRef.current = null
      }
    }
  }, [activeLine])

  const {
    layout,
    setLayout,
    setWorkspaceLayout,
    showEditor,
    setShowEditor,
    showPreview,
    setShowPreview,
    dragging,
    workspaceRef,
    effectiveLayout,
    gridTemplateColumns,
    splitGridTemplateColumns,
    splitPreviewWidthForRender,
    previewWidthForRender,
    startDragging,
  } = useWorkspaceLayout()

  // 编辑模式：source（CodeMirror + 预览）或 wysiwyg（Milkdown 所见即所得）
  const [editMode, setEditMode] = useState<EditMode>(() => {
    if (typeof localStorage === 'undefined') return 'source'
    return (localStorage.getItem(STORAGE_EDIT_MODE) as EditMode) || 'source'
  })
  const editModeRef = useRef<EditMode>(editMode)
  const getCurrentEditMode = useCallback(() => editModeRef.current, [])
  const editorMarkdownRef = useRef(markdownRef.current)
  const isPdfActiveRef = useRef(false)
  useEffect(() => {
    editModeRef.current = editMode
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_EDIT_MODE, editMode)
    }
  }, [editMode])

  useEffect(() => {
    if (!isTauriEnv()) return
    void invoke('set_wysiwyg_menu_checked', { checked: editMode === 'wysiwyg' }).catch((error) => {
      console.warn('[WorkspaceShell] failed to sync WYSIWYG menu state:', error)
    })
  }, [editMode, isTauriEnv])

  useEffect(() => {
    if (!isTauriEnv()) return
    void invoke('set_appearance_menu_state', {
      editor: showEditor,
      preview: showPreview,
    }).catch((error) => {
      console.warn('[WorkspaceShell] failed to sync appearance menu state:', error)
    })
  }, [isTauriEnv, showEditor, showPreview])

  const setEditModeWithFlush = useCallback((next: EditMode) => {
    const currentMode = editModeRef.current
    if (currentMode === 'source' && next === 'wysiwyg') {
      const view = editorViewRef.current
      const selection = view?.state.selection.main
      const cursorLine = selection && view
        ? view.state.doc.lineAt(selection.head)
        : null
      pendingSourceCursorRestoreRef.current = {
        tabId: activeIdRef.current,
        globalLine: activeLineRef.current > 0 ? activeLineRef.current : 1,
        columnStart: cursorLine && selection
          ? selection.head - cursorLine.from + 1
          : undefined,
      }
      flushSourceEditorRef.current?.()
      // Save original markdown and reset dirty flag when entering WYSIWYG
      wysiwygEntryMarkdownRef.current = markdownRef.current
      wysiwygIsDirtyRef.current = false
    }
    if (currentMode === 'wysiwyg' && next === 'source') {
      skipWysiwygUnmountFlushRef.current = true
      if (!wysiwygIsDirtyRef.current && wysiwygEntryMarkdownRef.current !== null) {
        // No edits were made — restore the original source to avoid
        // serializer escaping side effects (e.g. \= for lines starting with =)
        flushSync(() => {
          syncWysiwygMarkdownRef.current?.(wysiwygEntryMarkdownRef.current!, {
            markDirty: false,
            immediate: true,
            force: true,
          })
        })
      } else {
        let latest: string | undefined
        try {
          latest = wysiwygMarkdownGetterRef.current?.()
        } catch (error) {
          console.warn('[WorkspaceShell] WYSIWYG markdown snapshot unavailable', error)
          latest = markdownRef.current
        }
        if (latest !== undefined) {
          // Read directly from the WYSIWYG instance before source mode mounts,
          // then force every source-facing state to this same snapshot.
          flushSync(() => {
            syncWysiwygMarkdownRef.current?.(latest, {
              markDirty: false,
              immediate: true,
              force: true,
            })
          })
        } else if (wysiwygFlushRef.current) {
          flushSync(() => {
            wysiwygFlushRef.current?.()
          })
        }
      }
    }
    if (currentMode !== next) {
      // Invalidate source-editor callbacks before React unmounts or mounts
      // the corresponding editor surface.
      sourceEditorEpochRef.current += 1
      sourceEditorTabIdRef.current = null
      editModeRef.current = next
    }
    setEditMode(next)
  }, [])

  beforeActiveTabChangeRef.current = (nextTabId: string | null) => {
    const previousTabId = activeIdRef.current
    if (previousTabId === nextTabId) return

    if (editModeRef.current === 'source' && previousTabId) {
      flushSourceEditorRef.current?.(previousTabId)
    }

    // A keyed WYSIWYG pane unmounts when its tab changes. Persist its snapshot
    // to the outgoing tab before that happens, without touching global content.
    if (editModeRef.current === 'wysiwyg' && previousTabId) {
      const previousTab = tabs.find((tab) => tab.id === previousTabId)
      let snapshot = wysiwygEntryMarkdownRef.current ?? previousTab?.content
      if (wysiwygIsDirtyRef.current) {
        try {
          snapshot = wysiwygMarkdownGetterRef.current?.() ?? snapshot
        } catch (error) {
          console.warn('[WorkspaceShell] WYSIWYG tab snapshot unavailable', error)
        }
      }

      if (previousTab && snapshot !== undefined && snapshot !== previousTab.content) {
        updateTabContent(previousTabId, snapshot)
      }
      skipWysiwygUnmountFlushRef.current = true
    }

    // Invalidate callbacks from the outgoing WYSIWYG instance synchronously.
    sourceEditorEpochRef.current += 1
    sourceEditorTabIdRef.current = null
    activeIdRef.current = nextTabId
  }

  const isPreviewVisible = showPreview
  const prevIsPreviewVisibleRef = useRef(isPreviewVisible)
  const previewScheduler = useMemo(() => createPreviewScheduler(), [])
  const previewSyncTimerRef = useRef<number | null>(null)
  const previewFrameRef = useRef<number | null>(null)
  const skipNextPreviewThrottleRef = useRef(false)

  const commitPreviewValue = useCallback((nextValue: string) => {
    previewStore.set(nextValue)
  }, [previewStore])

  const clearPreviewSyncTimer = useCallback(() => {
    previewScheduler.cancel()
    if (previewSyncTimerRef.current != null) {
      window.clearTimeout(previewSyncTimerRef.current)
      previewSyncTimerRef.current = null
    }
    if (previewFrameRef.current != null) {
      window.cancelAnimationFrame(previewFrameRef.current)
      previewFrameRef.current = null
    }
  }, [previewScheduler])

  const scheduleOpenedPreview = useCallback((content: string) => {
    clearPreviewSyncTimer()
    skipNextPreviewThrottleRef.current = true
    setIsPreviewLoading(true)
    previewFrameRef.current = requestAnimationFrame(() => {
      previewFrameRef.current = null
      previewSyncTimerRef.current = window.setTimeout(() => {
        previewSyncTimerRef.current = null
        commitPreviewValue(content)
        setIsPreviewLoading(false)
      }, PREVIEW_OPEN_DEFER_MS)
    })
  }, [clearPreviewSyncTimer, commitPreviewValue])

  const schedulePreviewDocument = useCallback((
    tabId: string,
    view: EditorView,
    revision: number,
    getContent: () => string,
  ) => {
    if (!isPreviewVisible) return

    const commit = () => {
      if (
        activeIdRef.current !== tabId ||
        editorViewRef.current !== view ||
        sourceEditorRevisionRef.current !== revision
      ) {
        return
      }
      commitPreviewValue(getContent())
    }

    previewScheduler.schedule(commit)
  }, [commitPreviewValue, isPreviewVisible, previewScheduler])

  // 在 editor/preview 区域统一处理滚轮：如果鼠标横坐标落在编辑器列内，就把滚动量转发给编辑器的 .cm-scroller
  useEffect(() => {
    const root = workspaceRef.current as HTMLElement | null
    if (!root) return

    const handleWheel = (e: WheelEvent) => {
      const editorPane = root.querySelector<HTMLElement>('.pane.editor-pane')
      if (!editorPane) return

      const rect = editorPane.getBoundingClientRect()
      const x = e.clientX

      // 只有当鼠标在编辑器这一列（包括右侧空白、分割线附近）时才处理
      if (x < rect.left || x > rect.right) return

      const scroller = editorPane.querySelector<HTMLElement>('.cm-scroller')
      if (!scroller) return

      if (e.deltaY === 0) return
      const prevTop = scroller.scrollTop
      scroller.scrollTop += e.deltaY
      if (scroller.scrollTop !== prevTop) {
        e.preventDefault()
      }
    }

    root.addEventListener('wheel', handleWheel, { passive: false })

    return () => {
      root.removeEventListener('wheel', handleWheel as EventListener)
    }
  }, [workspaceRef])

  // Sidebar resize hook
  const {
    sidebarWidth,
    isSidebarResizing,
    handleSidebarResizeStart,
  } = useSidebarResize({ activeLeftPanel })

  // Register closeCurrentTab callback
  const closeCurrentTabRef = useRef<(() => void) | null>(null)

  const {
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
    updateTabsPathByPath,
    applyFileMove: applyMoveToTabs,
    markActiveTabDirty,
    markTabSaved,
  } = useTabs({
    onRequestCloseCurrentTab: () => {
      if (closeCurrentTabRef.current) {
        closeCurrentTabRef.current()
      }
    },
    onBeforeActiveTabChange: (nextTabId) => {
      beforeActiveTabChangeRef.current(nextTabId)
    },
  })

  const openingPathsRef = useRef(new FileOpenCoordinator())
  const tabIdsByPathRef = useRef(new Map<string, string>())
  tabIdsByPathRef.current = new Map(
    tabs
      .filter((tab) => tab.path && tab.path !== 'untitled')
      .map((tab) => [getFilePathIdentity(tab.path), tab.id]),
  )

  const [importedWordTabs, setImportedWordTabs] = useState<Record<string, ImportedWordState>>({})
  const importedWordTabsRef = useRef<Record<string, ImportedWordState>>({})

  useEffect(() => {
    importedWordTabsRef.current = importedWordTabs
  }, [importedWordTabs])

  useEffect(() => {
    void cleanupStaleImportedWordTemps().catch((error) => {
      console.warn('[word-import] cleanup stale temp failed', error)
    })
  }, [])

  const registerImportedWordTab = useCallback((tabId: string, state: ImportedWordState) => {
    setImportedWordTabs((prev) => ({ ...prev, [tabId]: state }))
  }, [])

  const clearImportedWordTab = useCallback((tabId: string) => {
    setImportedWordTabs((prev) => {
      if (!prev[tabId]) return prev
      const next = { ...prev }
      delete next[tabId]
      return next
    })
  }, [])

  const findImportedWordTabBySourcePath = useCallback((path: string) => {
    return tabs.find((tab) => importedWordTabs[tab.id]?.sourceDocxPath === path) ?? null
  }, [importedWordTabs, tabs])

  const activeImportedWordState = activeId ? (importedWordTabs[activeId] ?? null) : null

  const isImaDocumentSource = (source: EditorTabSource | undefined): source is EditorTabSource =>
    source?.kind === 'ima-note' || source?.kind === 'ima-knowledge-note'
  const isImaDocumentActive = isImaDocumentSource(activeTab?.source)
  const workspaceContentLayout = isImaDocumentActive
    ? layout === 'preview-left' ? 'preview-left' : 'preview-right'
    : effectiveLayout
  const workspaceContentGridTemplate = isImaDocumentActive ? splitGridTemplateColumns : gridTemplateColumns
  const workspacePreviewWidth = isImaDocumentActive ? splitPreviewWidthForRender : previewWidthForRender
  const handleOpenImaDocument = useCallback((document: { source: EditorTabSource; title: string; content: string }) => {
    const markdown = imaContentToMarkdown(document.content)
    const sourceId = document.source.kind === 'ima-note' ? document.source.noteId : document.source.mediaId
    const existing = tabs.find((tab) => {
      if (tab.source?.kind !== document.source.kind) return false
      const tabSourceId = tab.source.kind === 'ima-note' ? tab.source.noteId : tab.source.mediaId
      return tabSourceId === sourceId
    })
    if (existing) {
      updateTabContent(existing.id, markdown, { markDirty: false })
      setActiveTab(existing.id)
    } else {
      createTab({
        title: document.title,
        path: '',
        content: markdown,
        source: document.source,
      })
    }
    setShowEditor(true)
  }, [createTab, setActiveTab, setShowEditor, tabs, updateTabContent])

  const isPdfActive = !!activeTab?.path && activeTab.path.toLowerCase().endsWith('.pdf')
  isPdfActiveRef.current = isPdfActive
  const [isAiChatInputFocused, setIsAiChatInputFocused] = useState(false)
  const shouldSuspendPdfViewer = isPdfActive && isAiChatInputFocused

  // AI Chat hook
  const {
    aiChatState,
    aiChatMode, effectiveAiChatMode, setAiChatMode,
    aiChatOpen, aiChatOpenRef,
    aiChatDockSide, setAiChatDockSide,
    aiChatWidthLeft: _aiChatWidthLeft, aiChatWidthRight: _aiChatWidthRight,
    isAiChatResizing: _isAiChatResizing,
    docHistoryState,
    globalMemoryState,
    openAiChatDialog,
    closeAiChatDialog,
    openDocHistoryDialog,
    closeDocHistoryDialog,
    openGlobalMemoryDialog,
    closeGlobalMemoryDialog,
    handleAiChatResizeStart,
    outerGridTemplateColumns,
    aiChatWidth,
  } = useAiChatPanel({ activeTabId: activeTab?.id })

  useEffect(() => {
    if (aiChatOpen || aiChatSessionKey.startsWith('session:')) return
    setIsAiChatInputFocused(false)
  }, [aiChatOpen, aiChatSessionKey])

  const handlePdfRegisterSelectionGetter = useCallback((getter: (() => string | null) | null) => {
    pdfSelectionGetterRef.current = getter
  }, [])
  const handlePdfRegisterZoomActions = useCallback((actions: {
    zoomIn: () => number | null
    zoomOut: () => number | null
    zoomReset: () => number | null
  } | null) => {
    pdfZoomActionsRef.current = actions
  }, [])
  const handlePdfRegisterShortcutActions = useCallback((actions: {
    selectTool: () => void
    translateSelection: () => void
    activateMarkupTool: (tool: 'highlight' | 'underline' | 'strikeout' | 'squiggly') => void
    activateShapeTool: (tool: 'square' | 'circle' | 'line' | 'arrow') => void
    activateStampTool: () => void
    activateFreeTextTool: () => void
    addNote: () => void
    addDetachedNote: () => void
    deleteSelected: () => void
    selectColorIndex: (index: number) => void
  } | null) => {
    pdfShortcutActionsRef.current = actions
  }, [])
  const handlePdfRequestedOutlinePageHandled = useCallback(() => {
    setPdfOutlineRequestedPage(null)
  }, [])

  const activeIdRef = useRef<string | null>(null)
  activeIdRef.current = activeId

  useEffect(() => {
    if (!activeId || editMode !== 'source' || isPdfActive) return
    const frame = window.requestAnimationFrame(() => {
      const view = editorViewRef.current
      if (activeIdRef.current === activeId && view?.dom.isConnected) {
        sourceEditorTabIdRef.current = activeId
      }
    })
    return () => window.cancelAnimationFrame(frame)
  }, [activeId, editMode, isPdfActive])

  // The original source belongs to one rich-text session. Opening directly in
  // rich-text mode and switching tabs must establish the same baseline as a
  // source-to-rich-text switch, without serializing an untouched document.
  useLayoutEffect(() => {
    wysiwygEntryMarkdownRef.current = activeTab?.content ?? markdownRef.current
    wysiwygIsDirtyRef.current = false
  }, [activeId])

  const getActiveTextColorDocKey = useCallback(() => activeIdRef.current ?? null, [])

  useEffect(() => {
    textColorTargetRef.current = null
    backgroundColorTargetRef.current = null
  }, [activeId, editMode])

  useEffect(() => {
    markdownRef.current = markdown
  }, [markdown])

  // HugeDoc hook
  const {
    hugeDocState: _hugeDocState,
    hugeDocStateRef: _hugeDocStateRef,
    hugeDocEnabled: _hugeDocEnabled,
    applyChunkEdit,
    getChunkContent,
    localToGlobal,
    focusOnGlobalLine,
  } = useHugeDoc({ markdown, markdownRef, activeLine })

  const closeTabWithAiSession = useCallback((id: string) => {
    // 按 tab 维度清理 AI Chat 会话
    aiChatSessionManager.deleteSession(id)
    const imported = importedWordTabsRef.current[id]
    if (imported) {
      void cleanupImportedWordTemp(imported.tempDir).catch((error) => {
        console.warn('[word-import] cleanup temp failed on tab close', error)
      })
      setImportedWordTabs((prev) => {
        if (!prev[id]) return prev
        const next = { ...prev }
        delete next[id]
        return next
      })
    }
    closeTab(id)
  }, [closeTab])

  const cleanupAllImportedWordTemps = useCallback(() => {
    const importedStates = Object.values(importedWordTabsRef.current)
    for (const imported of importedStates) {
      void cleanupImportedWordTemp(imported.tempDir).catch((error) => {
        console.warn('[word-import] cleanup temp failed on quit', error)
      })
    }
    if (importedStates.length > 0) {
      setImportedWordTabs({})
    }
  }, [])

  const sidebar = useSidebar()
  const getActiveSourceView = useCallback(() => {
    if (
      !isWorkspaceMountedRef.current ||
      editModeRef.current !== 'source' ||
      isPdfActiveRef.current ||
      sourceEditorTabIdRef.current !== activeIdRef.current
    ) {
      return null
    }

    const view = editorViewRef.current
    if (!view || !view.dom.isConnected) return null
    return view
  }, [])
  const handleSourceEditorViewChange = useCallback((view: EditorView | null) => {
    sourceEditorEpochRef.current += 1
    sourceEditorTabIdRef.current = view ? activeIdRef.current : null
    setSourceSearchController(view ? createCodeMirrorSearchController(view) : null)
  }, [])

  const openAboutDialog = useCallback(() => {
    setAboutOpen(true)
  }, [])

  const closeAboutDialog = useCallback(() => {
    setAboutOpen(false)
  }, [])

  const openReleaseNotesDialog = useCallback(() => {
    setReleaseNotesOpen(true)
  }, [])

  const closeReleaseNotesDialog = useCallback(() => {
    setReleaseNotesOpen(false)
  }, [])

  const openIssueReportDialog = useCallback(() => {
    setIssueReportOpen(true)
  }, [])

  const closeIssueReportDialog = useCallback(() => {
    setIssueReportOpen(false)
  }, [])

  const getCurrentMarkdown = useCallback(() => {
    if (editModeRef.current === 'source' && !isPdfActiveRef.current) {
      const viewContent = getActiveSourceView()?.state.doc.toString()
      return viewContent == null ? markdownRef.current : applyChunkEdit(viewContent) ?? viewContent
    }
    return markdownRef.current
  }, [applyChunkEdit, getActiveSourceView])
  const getLatestPersistableMarkdown = useCallback(() => {
    if (editModeRef.current === 'source' && !isPdfActiveRef.current) {
      return flushSourceEditorRef.current?.() ?? getCurrentMarkdown()
    }
    if (editModeRef.current === 'wysiwyg' && !isPdfActiveRef.current) {
      if (!wysiwygIsDirtyRef.current) return wysiwygEntryMarkdownRef.current ?? markdownRef.current
      return wysiwygMarkdownGetterRef.current?.() ?? markdownRef.current
    }
    return getCurrentMarkdown()
  }, [getCurrentMarkdown])
  const getCurrentFileName = useCallback(() => {
    const path = activeTab?.path
    if (!path) return null
    return path.split(/[/\\]/).pop() || path
  }, [activeTab])
  const setPreviewSelectionText = useCallback((text: string | null) => {
    previewSelectionTextRef.current = text
    setPreviewSelectionTextState(text)
  }, [])
  const handlePreviewSelectionGetterReady = useCallback((getter: (() => string | null) | null) => {
    previewSelectionGetterRef.current = getter
  }, [])
  const consumeTransientMenuSelection = useCallback(() => {
    const pending = transientMenuSelectionRef.current
    if (!pending) return null
    transientMenuSelectionRef.current = null
    if (pending.tabId !== activeId || pending.expiresAt <= Date.now()) return null
    return pending.text
  }, [activeId])
  const getCurrentSelectionText = useCallback((options?: { allowTransientMenuSelection?: boolean }) => {
    // PDF 标签：优先使用 PdfViewer 提供的实时选区 getter
    if (isPdfActive) {
      const getter = pdfSelectionGetterRef.current
      if (getter) {
        const text = getter()
        if (text && text.trim()) {
          return text
        }
      }
      return options?.allowTransientMenuSelection ? consumeTransientMenuSelection() : null
    }

    if (editMode === 'wysiwyg') {
      const getter = wysiwygSelectionGetterRef.current
      if (getter) {
        const text = getter()
        if (text && text.trim()) {
          return text
        }
      }
    }

    // 预览区只读取浏览器当前实时选区，不回退到上一次选区快照。
    const previewGetter = previewSelectionGetterRef.current
    if (previewGetter) {
      const text = previewGetter()
      if (text && text.trim()) {
        return text
      }
    }

    // 原生菜单导致预览区失焦后，优先消费本次菜单激活时捕获的选区，避免被源码编辑器中的旧选区覆盖。
    if (options?.allowTransientMenuSelection) {
      const transientText = consumeTransientMenuSelection()
      if (transientText) return transientText
    }

    // 回退到编辑器选区
    const view = getActiveSourceView()
    if (view && !view.state.selection.main.empty) {
      return view.state.doc.sliceString(view.state.selection.main.from, view.state.selection.main.to)
    }
    return null
  }, [consumeTransientMenuSelection, editMode, getActiveSourceView, isPdfActive])

  // 原生菜单打开时 WebView 可能先失焦并清空 window.getSelection()。
  // 只在失焦瞬间记录当前选区，供紧接着到达的 Ask AI About Selection 菜单命令消费。
  useEffect(() => {
    const captureSelectionBeforeWindowBlur = () => {
      if (!activeId) return
      const liveText = getCurrentSelectionText()?.trim()
      const text = liveText || previewSelectionTextRef.current?.trim()
      if (!text) return
      transientMenuSelectionRef.current = {
        tabId: activeId,
        text,
        expiresAt: Date.now() + 1500,
      }
    }

    window.addEventListener('blur', captureSelectionBeforeWindowBlur, true)
    return () => window.removeEventListener('blur', captureSelectionBeforeWindowBlur, true)
  }, [activeId, getCurrentSelectionText])

  const isOutlinePanelVisible = activeLeftPanel === 'outline'
  const outlineItems = useOutlineModel({
    mode: editMode,
    markdown,
    wysiwygHeadings: wysiwygOutlineHeadings,
    enabled: isOutlinePanelVisible && !isPdfActive,
    documentKey: activeId,
    debounceMs: 300,
  })

  const activePdfOutlineId = useMemo(() => {
    if (!isPdfActive || pdfCurrentPage == null) return null
    return findOutlineItemByPage(pdfOutlineItems, pdfCurrentPage)?.id ?? null
  }, [isPdfActive, pdfCurrentPage, pdfOutlineItems])

  const outlineItemsForPanel = isPdfActive ? pdfOutlineItems : outlineItems
  const outlineActiveId = isPdfActive ? activePdfOutlineId : activeOutlineId
  const outlineEmptyTitle = isPdfActive
    ? (pdfOutlineLoading ? t('pdf.loadingOutline') : t('pdf.noOutline'))
    : t('outline.noHeadings')
  const outlineEmptyHint = isPdfActive
    ? (pdfOutlineLoading ? t('pdf.loadingOutlineHint') : t('pdf.noOutlineHint'))
    : t('outline.noHeadingsHint')

  const handleWysiwygOutlineItemsChange = useCallback((items: OutlineHeading[]) => {
    setWysiwygOutlineHeadings((prev) => {
      if (prev.length === items.length) {
        let isSame = true
        for (let index = 0; index < prev.length; index += 1) {
          const current = prev[index]
          const next = items[index]
          if (
            current.id !== next.id ||
            current.text !== next.text ||
            current.level !== next.level ||
            current.source !== next.source ||
            current.line !== next.line ||
            current.searchText !== next.searchText ||
            current.headingIndex !== next.headingIndex
          ) {
            isSame = false
            break
          }
        }
        if (isSame) {
          return prev
        }
      }
      return items
    })
  }, [])

  useEffect(() => {
    if (editMode !== 'wysiwyg') {
      setWysiwygOutlineHeadings([])
    }
  }, [editMode])

  useEffect(() => {
    setWysiwygOutlineHeadings([])
  }, [activeId])

  const [confirmDialog, setConfirmDialog] = useState<any>(null)
  const [searchPrefillText, setSearchPrefillText] = useState('')
  const [searchPrefillVersion, setSearchPrefillVersion] = useState(0)
  const [sourceSearchController, setSourceSearchController] = useState<SearchController | null>(null)
  const [wysiwygSearchController, setWysiwygSearchController] = useState<SearchController | null>(null)
  const handleWysiwygSearchControllerReady = useCallback((controller: SearchController | null) => {
    setWysiwygSearchController(controller)
  }, [])
  const [quitConfirmDialog, setQuitConfirmDialog] = useState<any>(null)
  const [isInsertTableDialogOpen, setIsInsertTableDialogOpen] = useState(false)
  const [mathSymbolDialog, setMathSymbolDialog] = useState<{ open: boolean; categoryKey: string }>({ open: false, categoryKey: 'greek' })
  const [calendarDialogOpen, setCalendarDialogOpen] = useState(false)
  const [alarmDialogOpen, setAlarmDialogOpen] = useState(false)
  const [reminderToolDialogOpen, setReminderToolDialogOpen] = useState(false)
  const [musicPlayerDialogOpen, setMusicPlayerDialogOpen] = useState(false)
  const [recentDialogOpen, setRecentDialogOpen] = useState(false)
  const [isTextColorDialogOpen, setIsTextColorDialogOpen] = useState(false)
  const [isBackgroundColorDialogOpen, setIsBackgroundColorDialogOpen] = useState(false)
  const pomodoro = usePomodoroController()
  const alarmScheduler = useAlarmScheduler()
  const [recentTextColors, setRecentTextColors] = useState<string[]>(() => {
    try {
      if (typeof localStorage === 'undefined') return []
      const raw = localStorage.getItem(RECENT_TEXT_COLORS_STORAGE_KEY)
      if (!raw) return []
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed
        .map((value) => normalizeTextColor(String(value)))
        .filter((value): value is string => Boolean(value))
        .slice(0, MAX_RECENT_TEXT_COLORS)
    } catch {
      return []
    }
  })
  const [recentBackgroundColors, setRecentBackgroundColors] = useState<string[]>(() => {
    try {
      if (typeof localStorage === 'undefined') return []
      const raw = localStorage.getItem(RECENT_BACKGROUND_COLORS_STORAGE_KEY)
      if (!raw) return []
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed
        .map((value) => normalizeTextColor(String(value)))
        .filter((value): value is string => Boolean(value))
        .slice(0, MAX_RECENT_TEXT_COLORS)
    } catch {
      return []
    }
  })

  useAlarmMusicPauseSync(alarmScheduler.activeAlarm)

  const workspaceBackground = themeSettings.workspaceBackground
  const workspaceBackgroundUrl = useMemo(
    () => resolveManagedBackgroundImageUrl(workspaceBackground?.path),
    [workspaceBackground?.path],
  )
  const workspaceBackgroundStyle = useMemo(
    () => buildBackgroundImageVars(workspaceBackground, { maxOpacity: 0.4 }),
    [workspaceBackground],
  )
  const hasWorkspaceBackground = Boolean(workspaceBackground?.enabled && workspaceBackgroundUrl)
  const workspaceBackgroundIncludesSidebar = Boolean(
    hasWorkspaceBackground && themeSettings.workspaceBackgroundIncludeSidebar,
  )
  const workspaceBackgroundFitClass = workspaceBackground?.enabled
    ? workspaceBackground.size === 'contain'
      ? 'workspace-bg-fit-contain'
      : workspaceBackground.size === 'height-fill'
        ? 'workspace-bg-fit-height-fill'
        : workspaceBackground.size === 'width-fill'
          ? 'workspace-bg-fit-width-fill'
          : workspaceBackground.size === 'auto'
            ? 'workspace-bg-fit-auto'
            : ''
    : ''

  // 用于在 useEffect 中访问最新的 setConfirmDialog
  const setConfirmDialogRef = useRef(setConfirmDialog)
  setConfirmDialogRef.current = setConfirmDialog

  // restoreCursorForPath 在 useCursorMemory 中定义（位于下方），
  // 这里用 ref 桥接，让 Sync Content effect 可以在不依赖其声明顺序的前提下调用。
  const restoreCursorRef = useRef<((path: string | null) => void) | null>(null)

  // Sync Content：切换激活标签时，同步内容，并仅在 tab 变化时重置 activeLine
  useEffect(() => {
    if (!activeId) {
      clearSourceDocumentSyncRef.current?.()
      clearPreviewSyncTimer()
      lastActiveIdForPreviewRef.current = null
      markdownRef.current = ''
      editorMarkdownRef.current = ''
      setMarkdown('')
      setEditorMarkdown('')
      commitPreviewValue('')
      setIsPreviewLoading(false)
      setActiveLine(1)
      setPreviewActiveLine(1)
      setFoldRegions([])
      setPreviewSelectionText(null)
      setActiveOutlineId(null)
      setPdfOutlineItems([])
      setPdfOutlineLoading(false)
      setPdfCurrentPage(null)
      setPdfOutlineRequestedPage(null)
      return
    }
    const tab = tabs.find((t) => t.id === activeId)
    if (!tab) return

    const isTabSwitch = lastActiveIdForPreviewRef.current !== activeId
    const hasPendingSourceEdits =
      !isTabSwitch &&
      editModeRef.current === 'source' &&
      hasPendingSourceEditsRef.current?.(activeId) === true

    if (hasPendingSourceEdits) {
      return
    }

    // 只有在切换标签页，或者外部强制更新了标签内容（且与当前编辑器不一致）时，才同步回编辑器
    // 这样避免了「输入 -> 更新 tabs -> tabs 触发 effect -> effect 用旧 tab.content 回滚输入」的循环
    if (isTabSwitch || tab.content !== markdownRef.current) {
      markdownRef.current = tab.content
      editorMarkdownRef.current = tab.content
      setEditorMarkdown(tab.content)
      setMarkdown(tab.content)
      if (isTabSwitch && isPreviewVisible) {
        scheduleOpenedPreview(tab.content)
      } else {
        commitPreviewValue(tab.content)
        setIsPreviewLoading(false)
      }

      if (isTabSwitch) {
        lastActiveIdForPreviewRef.current = activeId
        restoreCursorRef.current?.(tab.path ?? null)
      }
    }
  }, [activeId, tabs, isPreviewVisible, scheduleOpenedPreview, commitPreviewValue])

  // Window Title：不再显示文件名，保持标题栏空白
  useEffect(() => {
    const title = ''
    if (isTauriEnv()) {
      void invoke('set_title', { title }).catch(() => { })
    }
  }, [activeTab, isTauriEnv])

  useEffect(() => {
    setWorkspaceMountedRoots(sidebar.folderRoots)
  }, [sidebar.folderRoots])

  const restoreActiveFileSelection = useCallback(() => {
    const path = activeTab?.path
    if (!path || path === 'untitled') return

    setSelectedFolderPath(null)
    void sidebar.ensureFileVisible(path)
  }, [activeTab?.path, sidebar.ensureFileVisible])

  // 切换标签时同步文件浏览器的当前文件，并展开其所在目录。
  useEffect(() => {
    const path = activeTab?.path
    if (!path || path === 'untitled') {
      setSelectedFolderPath(null)
      return
    }

    restoreActiveFileSelection()
  }, [activeTab?.path, restoreActiveFileSelection])

  useEffect(() => {
    setActiveWorkspaceDirectory(activeWorkspaceDirectoryPath)
    return () => {
      setActiveWorkspaceDirectory(null)
    }
  }, [activeWorkspaceDirectoryPath])

  // 如果当前激活标签对应的文件曾经是“从文件分组收编”的高亮文件，则视为已访问，移除高亮
  useEffect(() => {
    const path = activeTab?.path
    if (!path) return
    const normalized = path.replace(/\\/g, '/')
    if (sidebar.highlightedFiles.includes(normalized)) {
      sidebar.markFileVisited(normalized)
    }
  }, [activeTab?.path, sidebar])

  const {
    filePath,
    setFilePath,
    relocatePersistedDocument,
    statusMessage,
    setStatusMessage,
    conflictError,
    setConflictError,
    clearRecentAll,
    save,
    saveAs,
    openFile,
    openFromPath,
    markDirty,
    hasUnsavedChanges,
    confirmLoseChanges,
    newDocument,
  } = useFilePersistence(markdown, {
    getLatestMarkdown: getLatestPersistableMarkdown,
    getDocumentKey: () => activeIdRef.current,
    onSaved: (path, snapshot) => {
      // 方案2：在父组件处理保存后的逻辑

      // 1. 更新标签元数据（名称和 dirty 状态）
      if (snapshot.documentKey) {
        markTabSaved(snapshot.documentKey, path, snapshot.content, snapshot.latestContent)
      }
      if (snapshot.documentKey === activeIdRef.current && snapshot.latestContent === snapshot.content) {
        resetSourceDirtyTrackingRef.current?.()
      }

      // 2. 处理侧边栏文件列表
      const normalizedPath = path.replace(/\\/g, '/')
      const isUnderAnyRoot = sidebar.folderRoots.some((root) => {
        const rootNorm = root.replace(/\\/g, '/')
        return normalizedPath.startsWith(rootNorm + '/')
      })

      if (isUnderAnyRoot) {
        // 如果保存在已打开的文件夹中，刷新该文件夹
        const parentRoot = sidebar.folderRoots.find((root) => {
          const rootNorm = root.replace(/\\/g, '/')
          return normalizedPath.startsWith(rootNorm + '/')
        })
        if (parentRoot) {
          void sidebar.refreshFolderTree(parentRoot)
        }
      } else {
        // 否则添加到独立文件列表
        sidebar.addStandaloneFile(path)
      }
    }
  })

  const {
    clearSourceDocumentSync,
    flushSourceDocumentSync,
    handleSourceDocumentChange,
    hasPendingSourceEdits,
    resetDirtyTracking,
  } = useEditorDocumentSync({
    activeIdRef,
    activeTabId: activeTab?.id ?? null,
    activeTabContent: activeTab?.content,
    activeTabDirty: activeTab?.dirty,
    editorViewRef,
    sourceEditorTabIdRef,
    sourceEditorRevisionRef,
    editModeRef,
    isPdfActiveRef,
    isPreviewVisible,
    skipNextPreviewThrottleRef,
    markdownRef,
    editorMarkdownRef,
    setMarkdown,
    setEditorMarkdown,
    updateActiveContent,
    markActiveTabDirty,
    markDirty,
    applyChunkEdit,
    schedulePreviewDocument,
  })
  clearSourceDocumentSyncRef.current = clearSourceDocumentSync
  const handleSourceEditorDocumentChange = useCallback((change: ViewUpdate | EditorView) => {
    setFocusRequest(null)
    handleSourceDocumentChange(change)
  }, [handleSourceDocumentChange])
  flushSourceEditorRef.current = flushSourceDocumentSync
  hasPendingSourceEditsRef.current = hasPendingSourceEdits
  resetSourceDirtyTrackingRef.current = resetDirtyTracking

  useNativeBridge({
    activeTab,
    isTauriEnv,
    sidebar,
    openRecentFileInNewTab: async (path: string) => await openRecentFileInNewTab(path),
  })

  // 将内部 statusMessage 同步到上层 App 的状态栏
  useEffect(() => {
    if (typeof onStatusMessageChange === 'function') {
      onStatusMessageChange(statusMessage)
    }
  }, [statusMessage, onStatusMessageChange])

  useEffect(() => {
    if (typeof onSearchScopeChange !== 'function') return
    onSearchScopeChange(
      buildSearchScope({
        folderRoots: sidebar.folderRoots,
        standaloneFiles: sidebar.standaloneFiles,
      }),
    )
  }, [sidebar.folderRoots, sidebar.standaloneFiles, onSearchScopeChange])

  // PDF Panel hook
  const {
    pdfRecent, pdfFolders, collapsedPdfFolders,
    pdfRecentLoading, pdfRecentError,
    pdfNotes, setPdfNotes,
    pdfMenuState, setPdfMenuState,
    pdfFolderMenuState, setPdfFolderMenuState,
    creatingPdfFolder, creatingPdfFolderName,
    renamingPdfFolderId, renamingPdfFolderName,
    closePdfMenu, closePdfFolderMenu,
    togglePdfFolderCollapse,
    refreshPdfRecent,
    handleCreatePdfFolder,
    handlePdfFolderInlineNameChange,
    handlePdfFolderInlineCancel,
    handlePdfFolderInlineConfirm,
    startPdfFolderRename,
    handlePdfFolderRenameChange,
    handlePdfFolderRenameCancel,
    handlePdfFolderRenameConfirm,
    handleDeletePdfFolder,
    movePdfToFolder,
    handleRemovePdfFromRecent,
  } = usePdfPanel({
    isTauriEnv,
    setStatusMessage,
    setConfirmDialog,
    activeLeftPanel,
  })

  const handleMarkdownChange = useCallback((val: string, options?: MarkdownSyncOptions) => {
    const shouldMarkDirty = options?.markDirty ?? true
    const shouldSyncEditor = options?.syncEditor ?? true
    if (editModeRef.current === 'source') {
      clearSourceDocumentSync()
    }
    const syncContent = (next: string) => {
      setMarkdown(next)
      editorMarkdownRef.current = next
      updateActiveContent(next, { markDirty: shouldMarkDirty })
    }

    const patchedDoc = applyChunkEdit(val)
    if (patchedDoc !== null) {
      if (patchedDoc === markdownRef.current) {
        return
      }
      markdownRef.current = patchedDoc
      if (shouldSyncEditor) {
        editorMarkdownRef.current = patchedDoc
        setEditorMarkdown(patchedDoc)
      }
      if (options?.immediate) {
        syncContent(patchedDoc)
      } else {
        startTransition(() => syncContent(patchedDoc))
      }
      if (shouldMarkDirty) markDirty()
      return
    }

    // 普通模式：直接用整篇文档更新
    if (val === markdownRef.current && !options?.force) {
      if (shouldSyncEditor && editorMarkdownRef.current !== val) {
        editorMarkdownRef.current = val
        setEditorMarkdown(val)
      }
      return
    }
    markdownRef.current = val
    if (shouldSyncEditor) {
      editorMarkdownRef.current = val
      setEditorMarkdown(val)
    }
    if (options?.immediate) {
      syncContent(val)
    } else {
      startTransition(() => syncContent(val))
    }
    if (shouldMarkDirty) markDirty()
  }, [applyChunkEdit, clearSourceDocumentSync, markDirty, updateActiveContent])

  const removeBlankLinesFromCurrentDocument = useCallback(async (
    scope: RemoveBlankLinesScope = 'all',
  ): Promise<{ ok: boolean; message: string }> => {
    if (isPdfActiveRef.current) {
      return { ok: false, message: '当前打开的是 PDF，无法去除 Markdown 空行。' }
    }

    if (editModeRef.current === 'source') {
      const view = getActiveSourceView()
      if (!view) {
        return { ok: false, message: '当前编辑器不可用，无法去除空行。' }
      }

      const current = view.state.doc.toString()
      const result = scope === 'table_code_gap'
        ? removeTableCodeGapBlankLines(current)
        : removeBlankLines(current)
      if (result.removedCount === 0) {
        return { ok: true, message: '当前文档没有可去除的空行。' }
      }

      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: result.content,
        },
        userEvent: 'input',
      })
      handleSourceEditorDocumentChange(view)
      return { ok: true, message: `已去除 ${result.removedCount} 个空行，可使用 Cmd+Z 撤销。` }
    }

    const wysiwygAction = wysiwygBlankLineActionRef.current
    if (wysiwygAction) {
      const result = wysiwygAction(scope)
      if (result.removedCount === 0) {
        return { ok: true, message: '当前文档没有可去除的空行。' }
      }
      return { ok: true, message: `已去除 ${result.removedCount} 个空行，可使用 Cmd+Z 撤销。` }
    }

    if (scope !== 'all') {
      return { ok: false, message: '当前 WYSIWYG 编辑器不可用，无法删除指定位置的空行。' }
    }

    wysiwygFlushRef.current?.()
    const current = wysiwygMarkdownGetterRef.current?.() ?? markdownRef.current
    const result = removeBlankLines(current)
    if (result.removedCount === 0) {
      return { ok: true, message: '当前文档没有可去除的空行。' }
    }

    handleMarkdownChange(result.content)
    return { ok: true, message: `已去除 ${result.removedCount} 个空行，可使用 Cmd+Z 撤销。` }
  }, [getActiveSourceView, handleMarkdownChange, handleSourceEditorDocumentChange])

  const handleWysiwygChange = useCallback((sourceTabId: string, val: string) => {
    if (activeIdRef.current !== sourceTabId) {
      return
    }
    if (preserveTextColorTargetOnNextChangeRef.current) {
      preserveTextColorTargetOnNextChangeRef.current = false
    } else {
      textColorTargetRef.current = null
      backgroundColorTargetRef.current = null
    }
    handleMarkdownChange(val, { syncEditor: false })
  }, [handleMarkdownChange])
  syncWysiwygMarkdownRef.current = handleMarkdownChange

  const getLatestWysiwygMarkdown = useCallback(() => {
    if (editMode !== 'wysiwyg' || isPdfActive) return null
    return wysiwygMarkdownGetterRef.current?.() ?? null
  }, [editMode, isPdfActive])

  const insertDefaultWordTemplateFrontMatter = useCallback(() => {
    if (isPdfActive) {
      setStatusMessage(t('workspace.insertFrontMatterUnsupportedPdf'))
      return
    }

    const current = getLatestWysiwygMarkdown() ?? markdownRef.current
    const next = upsertFrontMatterValue(current, 'word_template', 'default_plan')
    if (next === current) {
      return
    }
    handleMarkdownChange(next)
  }, [getLatestWysiwygMarkdown, handleMarkdownChange, isPdfActive, setStatusMessage, t])

  const syncLatestWysiwygToReact = useCallback(() => {
    if (editMode !== 'wysiwyg' || isPdfActive) return null
    const latest = wysiwygSaveSnapshotRef.current?.() ?? getLatestWysiwygMarkdown()
    if (latest === null) return null
    flushSync(() => {
      // Saving persists the current Milkdown snapshot. Do not feed it back
      // into this same instance as an external value update.
      handleMarkdownChange(latest, {
        markDirty: false,
        immediate: true,
        syncEditor: false,
      })
    })
    return latest
  }, [editMode, getLatestWysiwygMarkdown, handleMarkdownChange, isPdfActive])

  // 当前激活的 PDF 文件路径（仅在 isPdfActive 时有值）
  const activePdfPath = isPdfActive ? activeTab?.path ?? null : null

  // AI Chat 使用的“文档路径”：
  // - Markdown 标签：使用当前文本文件的路径（filePath）
  // - PDF 标签：使用编码后的稳定 key，避免把 PDF 真实路径写入持久化链路
  const aiChatFilePath = isPdfActive ? activePdfPath : filePath
  const aiChatDocPathOverride = isPdfActive ? buildPdfAiChatDocPathKey(activePdfPath) : null

  // 统一决定编辑器里展示的内容：
  // - Markdown 标签：走原来的 hugeDoc/markdown 逻辑
  // - PDF 标签：按路径从 pdfNotes 中取笔记
  const editorContent = useMemo(() => {
    if (isPdfActive) {
      if (!activePdfPath) return ''
      return pdfNotes[activePdfPath] ?? ''
    }

    return getChunkContent() ?? editorMarkdown
  }, [isPdfActive, activePdfPath, pdfNotes, getChunkContent, editorMarkdown])

  const wysiwygMarkdown = useMemo(() => {
    if (isPdfActive || editMode !== 'wysiwyg') return ''
    return editorMarkdown
  }, [editMode, isPdfActive, editorMarkdown])

  const wysiwygDocument = useMemo(() => {
    if (editMode !== 'wysiwyg') {
      return { rawBlock: '', body: '' }
    }
    return extractFrontMatter(wysiwygMarkdown)
  }, [editMode, wysiwygMarkdown])
  const wysiwygFrontMatterBlock = wysiwygDocument.rawBlock
  const wysiwygBodyMarkdown = wysiwygDocument.body

  // 统一的编辑器 onChange：
  // - PDF 标签：只更新 pdfNotes，不碰 markdown/tab 内容
  // - Markdown 标签：沿用原有 handleMarkdownChange
  const handleEditorChange = useCallback(
    (val: string) => {
      if (isPdfActive) {
        if (!activePdfPath) return
        setPdfNotes((prev) => {
          if (prev[activePdfPath] === val) return prev
          return { ...prev, [activePdfPath]: val }
        })
        return
      }

      if (preserveTextColorTargetOnNextChangeRef.current) {
        preserveTextColorTargetOnNextChangeRef.current = false
      } else {
        textColorTargetRef.current = null
        backgroundColorTargetRef.current = null
      }
      if (editModeRef.current === 'source') {
        const view = getActiveSourceView()
        if (view) handleSourceEditorDocumentChange(view)
      } else {
        handleMarkdownChange(val)
      }
    },
    [activePdfPath, getActiveSourceView, handleMarkdownChange, handleSourceEditorDocumentChange, isPdfActive],
  )

  // Register AI Editor handlers
  useEffect(() => {
    const syncEditorToReactState = () => {
      const view = getActiveSourceView()
      if (!view) return
      handleSourceEditorDocumentChange(view)
    }

    /** WYSIWYG: flush pending idle serialization, get latest markdown,
     *  apply a string-level mutation, then push through handleMarkdownChange
     *  so React state, tabs, and the Milkdown sync effect all update. */
    const wysiwygMutate = (mutator: (md: string) => string) => {
      wysiwygFlushRef.current?.()
      const current = wysiwygMarkdownGetterRef.current?.() ?? markdownRef.current
      const next = mutator(current)
      if (next !== current) {
        handleMarkdownChange(next)
      }
    }

    const getSourceSelectionTarget = () => {
      const view = getActiveSourceView()
      const docKey = getActiveTextColorDocKey()
      if (!view || !docKey) return null

      const { from, to } = view.state.selection.main
      if (from !== to) {
        const target = createTextColorTarget(docKey, 'source', from, to)
        textColorTargetRef.current = target
        return target
      }

      if (isTextColorTargetActive(textColorTargetRef.current, docKey, 'source')) {
        return textColorTargetRef.current
      }

      textColorTargetRef.current = null
      return null
    }

    const getSourceBackgroundTarget = () => {
      const view = getActiveSourceView()
      const docKey = getActiveTextColorDocKey()
      if (!view || !docKey) return null

      const { from, to } = view.state.selection.main
      if (from !== to) {
        const target = createTextColorTarget(docKey, 'source', from, to)
        backgroundColorTargetRef.current = target
        return target
      }

      if (isTextColorTargetActive(backgroundColorTargetRef.current, docKey, 'source')) {
        return backgroundColorTargetRef.current
      }

      backgroundColorTargetRef.current = null
      return null
    }

    const buildSourceColoredTarget = (docKey: string, start: number, color: string, originalText: string) => {
      const content = originalText.replace(/^\{color:#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\}([\s\S]*?)\{\/color\}$/i, '$1')
      const openTagLength = `{color:${color}}`.length
      return createTextColorTarget(docKey, 'source', start + openTagLength, start + openTagLength + content.length)
    }

    const buildSourceBackgroundTarget = (docKey: string, start: number, color: string, originalText: string) => {
      const content = originalText.replace(/^\{background:#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\}([\s\S]*?)\{\/background\}$/i, '$1')
      const openTagLength = `{background:${color}}`.length
      return createTextColorTarget(docKey, 'source', start + openTagLength, start + openTagLength + content.length)
    }

    const getSourceReplacementPayload = (markdownText: string, target: TextColorTarget, color: string | null) => {
      const enclosing = getEnclosingTextColorBlock(markdownText, target.from, target.to)
      if (enclosing) {
        const replacement = color
          ? applyTextColorSyntax(enclosing.content, color)
          : enclosing.content
        if (!replacement || replacement === markdownText.slice(enclosing.blockStart, enclosing.blockEnd)) return null
        return {
          replaceFrom: enclosing.blockStart,
          replaceTo: enclosing.blockEnd,
          replacement,
          nextTarget: color
            ? buildSourceColoredTarget(target.docKey, enclosing.blockStart, color, enclosing.content)
            : createTextColorTarget(target.docKey, 'source', enclosing.blockStart, enclosing.blockStart + enclosing.content.length),
        }
      }

      const selected = markdownText.slice(target.from, target.to)
      const replacement = color
        ? applyTextColorSyntax(selected, color)
        : clearTextColorSyntax(selected)
      if (!replacement || replacement === selected) return null
      return {
        replaceFrom: target.from,
        replaceTo: target.to,
        replacement,
        nextTarget: color
          ? buildSourceColoredTarget(target.docKey, target.from, color, selected)
          : createTextColorTarget(target.docKey, 'source', target.from, target.from + replacement.length),
      }
    }

    const getSourceBackgroundReplacementPayload = (markdownText: string, target: TextColorTarget, color: string | null) => {
      const enclosing = getEnclosingBackgroundColorBlock(markdownText, target.from, target.to)
      if (enclosing) {
        const replacement = color
          ? applyBackgroundColorSyntax(enclosing.content, color)
          : enclosing.content
        if (!replacement || replacement === markdownText.slice(enclosing.blockStart, enclosing.blockEnd)) return null
        return {
          replaceFrom: enclosing.blockStart,
          replaceTo: enclosing.blockEnd,
          replacement,
          nextTarget: color
            ? buildSourceBackgroundTarget(target.docKey, enclosing.blockStart, color, enclosing.content)
            : createTextColorTarget(target.docKey, 'source', enclosing.blockStart, enclosing.blockStart + enclosing.content.length),
        }
      }

      const selected = markdownText.slice(target.from, target.to)
      const replacement = color
        ? applyBackgroundColorSyntax(selected, color)
        : clearBackgroundColorSyntax(selected)
      if (!replacement || replacement === selected) return null
      return {
        replaceFrom: target.from,
        replaceTo: target.to,
        replacement,
        nextTarget: color
          ? buildSourceBackgroundTarget(target.docKey, target.from, color, selected)
          : createTextColorTarget(target.docKey, 'source', target.from, target.from + replacement.length),
      }
    }

    const scrollEditorToSelection = () => {
      const view = getActiveSourceView()
      if (!view) return
      const scroller = view.scrollDOM
      const pos = view.state.selection.main.head
      const sourceEditorEpoch = sourceEditorEpochRef.current
      window.requestAnimationFrame(() => {
        if (
          sourceEditorEpochRef.current !== sourceEditorEpoch ||
          getActiveSourceView() !== view
        ) {
          return
        }
        const coords = view.coordsAtPos(pos)
        if (!coords) return
        const scrollerRect = scroller.getBoundingClientRect()
        const topGap = coords.top - scrollerRect.top
        const bottomGap = coords.bottom - scrollerRect.bottom

        if (topGap < 0) {
          scroller.scrollTop += topGap - 16
        } else if (bottomGap > 0) {
          scroller.scrollTop += bottomGap + 16
        }

        // 重置所有祖先 overflow:hidden 容器的意外滚动偏移
        let el = scroller.parentElement
        while (el) {
          if (el.scrollTop !== 0 || el.scrollLeft !== 0) {
            el.scrollTop = 0
            el.scrollLeft = 0
          }
          el = el.parentElement
        }
      })
    }

    const runInsertBelow = (view: EditorView, text: string) => {
      if (!text) return false
      const { state } = view
      const pos = state.selection.main.head
      const line = state.doc.lineAt(pos)
      const insertText = '\n' + text
      view.dispatch(state.update({
        changes: { from: line.to, to: line.to, insert: insertText },
        selection: { anchor: line.to + insertText.length },
        scrollIntoView: true,
      }))
      view.focus()
      scrollEditorToSelection()
      return true
    }

    const waitForSourceView = (targetTabId: string) => new Promise<EditorView | null>((resolve) => {
      let attempts = 0
      const check = () => {
        if (attempts >= 60) {
          resolve(null)
          return
        }
        if (activeIdRef.current === targetTabId) {
          const view = getActiveSourceView()
          if (view) {
            resolve(view)
            return
          }
        }
        attempts += 1
        window.requestAnimationFrame(check)
      }
      check()
    })

    const insertIntoSourceEditor = async (targetTabId: string, text: string) => {
      const view = await waitForSourceView(targetTabId)
      if (!view || activeIdRef.current !== targetTabId) {
        setStatusMessage('无法插入内容：当前编辑器尚未就绪')
        return
      }
      if (runInsertBelow(view, text)) syncEditorToReactState()
    }

    const runReplaceSelection = (text: string) => {
      const view = getActiveSourceView()
      if (!view || !text) return
      const { state } = view
      const { from, to } = state.selection.main
      view.dispatch(state.update({
        changes: { from, to, insert: text },
        selection: { anchor: from + text.length },
      }))
      scrollEditorToSelection()
    }

    registerEditorInsertBelow(async ({ text, sourceTabId }) => {
      if (!text) return

      if (editModeRef.current === 'wysiwyg') {
        const inserted = wysiwygFormatActionsRef.current?.insertMarkdown(text) ?? false
        if (!inserted) setStatusMessage('无法将内容插入实时编辑器：编辑器尚未准备好')
        return
      }

      const hasSourceTab = !!sourceTabId && tabs.some((t) => t.id === sourceTabId)
      const targetTabId = hasSourceTab ? sourceTabId : activeIdRef.current
      if (!targetTabId) return

      if (hasSourceTab && activeIdRef.current !== sourceTabId) {
        setActiveTab(sourceTabId)
      }
      await insertIntoSourceEditor(targetTabId, text)
    })

    registerEditorReplaceSelection(async ({ text, sourceTabId }) => {
      if (!text) return

      if (editModeRef.current === 'wysiwyg') {
        const selectedText = wysiwygSelectionGetterRef.current?.() ?? ''
        wysiwygMutate((md) => {
          if (selectedText) {
            const idx = md.indexOf(selectedText)
            if (idx >= 0) {
              return md.slice(0, idx) + text + md.slice(idx + selectedText.length)
            }
          }
          // No selection or not found — append
          return md + '\n' + text
        })
        return
      }

      const hasSourceTab = !!sourceTabId && tabs.some((t) => t.id === sourceTabId)
      const targetTabId = hasSourceTab ? sourceTabId : activeIdRef.current
      const performReplace = () => {
        if (!targetTabId || activeIdRef.current !== targetTabId) return
        runReplaceSelection(text)
        syncEditorToReactState()
      }

      if (hasSourceTab && activeIdRef.current !== sourceTabId) {
        setActiveTab(sourceTabId)
        activeIdRef.current = sourceTabId
        setTimeout(performReplace, 50)
      } else {
        performReplace()
      }
    })

    registerEditorCreateAndInsert(async (text: string) => {
      if (!text || isCreatingTab || !isWorkspaceMountedRef.current) return
      setIsCreatingTab(true)
      try {
        createTab({ content: text })
        await new Promise(resolve => setTimeout(resolve, 50))
      } finally {
        if (isWorkspaceMountedRef.current) {
          setIsCreatingTab(false)
        }
      }
    })

    registerApplyHeadingLevel(async (level: number) => {
      if (editModeRef.current === 'wysiwyg') {
        wysiwygFormatActionsRef.current?.setHeading(Math.min(6, Math.max(1, level)) as 1 | 2 | 3 | 4 | 5 | 6)
        return
      }

      const view = getActiveSourceView()
      if (!view) return

      const { state } = view
      const head = state.selection.main.head
      const line = state.doc.lineAt(head)
      const rawText = line.text

      // 去掉已有的 # 和前导空格，只保留正文
      const withoutHashes = rawText.replace(/^\s*#{1,6}\s*/, '')
      const trimmed = withoutHashes.replace(/^\s+/, '')

      const safeLevel = Math.min(6, Math.max(1, level))
      const prefix = '#'.repeat(safeLevel) + ' '
      const nextLine = prefix + trimmed

      view.dispatch(state.update({
        changes: { from: line.from, to: line.to, insert: nextLine },
        selection: { anchor: line.from + nextLine.length },
        scrollIntoView: true,
      }))

      // 保持 React 状态与编辑器内容同步
      syncEditorToReactState()
    })

    registerResetHeadingToParagraph(async () => {
      if (editModeRef.current === 'wysiwyg') {
        wysiwygFormatActionsRef.current?.setHeading(0)
        return
      }

      const view = getActiveSourceView()
      if (!view) return

      const { state } = view
      const head = state.selection.main.head
      const line = state.doc.lineAt(head)
      const rawText = line.text

      // 如果当前行是标题，去掉行首的 # 和多余空格，恢复普通文本
      const withoutHashes = rawText.replace(/^\s*#{1,6}\s*/, '')
      const nextLine = withoutHashes.replace(/^\s+/, '')

      view.dispatch(state.update({
        changes: { from: line.from, to: line.to, insert: nextLine },
        selection: { anchor: line.from + nextLine.length },
        scrollIntoView: true,
      }))

      syncEditorToReactState()
    })

    registerEmphasizeSelection(async () => {
      if (editModeRef.current === 'wysiwyg') {
        wysiwygFormatActionsRef.current?.toggleBold()
        return
      }

      const view = getActiveSourceView()
      if (!view) return

      const { state } = view
      const { from, to } = state.selection.main

      // 没有选区时不做处理
      if (from === to) return

      const selected = state.doc.sliceString(from, to)
      const emphasized = `**${selected}**`

      view.dispatch(state.update({
        changes: { from, to, insert: emphasized },
        selection: { anchor: from + emphasized.length },
        scrollIntoView: true,
      }))

      syncEditorToReactState()
    })

    registerInsertCodeBlock(async () => {
      if (editModeRef.current === 'wysiwyg') {
        wysiwygFormatActionsRef.current?.insertCodeBlock()
        return
      }

      const view = getActiveSourceView()
      if (!view) return

      const { state } = view
      const doc = state.doc
      const sel = state.selection.main
      const head = sel.head
      const line = doc.lineAt(head)

      const fenceRe = /^```(\S*)\s*$/
      let lastLang: string | null = null

      for (let lineNo = line.number; lineNo >= 1; lineNo--) {
        const l = doc.line(lineNo)
        const m = fenceRe.exec(l.text)
        if (!m) continue

        const langCandidate = m[1] || ''
        if (langCandidate) {
          lastLang = langCandidate
          break
        }
        // 空 fence（```）不提供语言，继续向上寻找
      }

      const lang = lastLang ?? ''
      const firstLine = lang ? '```' + lang : '```'
      const snippet = firstLine + '\n\n```'

      const insertFrom = sel.from
      const insertTo = sel.to
      const cursorPos = insertFrom + firstLine.length + 1

      view.dispatch(state.update({
        changes: { from: insertFrom, to: insertTo, insert: snippet },
        selection: { anchor: cursorPos },
        scrollIntoView: true,
      }))

      syncEditorToReactState()
    })

    registerToggleStrikethrough(async () => {
      if (editModeRef.current === 'wysiwyg') {
        wysiwygFormatActionsRef.current?.toggleStrikethrough()
        return
      }

      const view = getActiveSourceView()
      if (!view) return

      const { state } = view
      const { from, to } = state.selection.main
      if (from === to) return

      const selected = state.doc.sliceString(from, to)
      const struck = `~~${selected}~~`

      view.dispatch(state.update({
        changes: { from, to, insert: struck },
        selection: { anchor: from + struck.length },
        scrollIntoView: true,
      }))

      syncEditorToReactState()
    })

    registerApplyTextColor(async (color: string) => {
      const normalizedColor = normalizeTextColor(color)
      if (!normalizedColor) return

      if (editModeRef.current === 'wysiwyg') {
        wysiwygFormatActionsRef.current?.applyTextColor(normalizedColor)
        return
      }

      const view = getActiveSourceView()
      const target = getSourceSelectionTarget()
      if (!view || !target) return

      const { state } = view
      const payload = getSourceReplacementPayload(state.doc.toString(), target, normalizedColor)
      if (!payload) return

      preserveTextColorTargetOnNextChangeRef.current = true
      textColorTargetRef.current = payload.nextTarget
      const cursorPos = payload.replaceFrom + payload.replacement.length
      view.dispatch(state.update({
        changes: { from: payload.replaceFrom, to: payload.replaceTo, insert: payload.replacement },
        selection: { anchor: cursorPos, head: cursorPos },
        scrollIntoView: true,
      }))

      syncEditorToReactState()
    })

    registerClearTextColor(async () => {
      if (editModeRef.current === 'wysiwyg') {
        wysiwygFormatActionsRef.current?.clearTextColor()
        return
      }

      const view = getActiveSourceView()
      const target = getSourceSelectionTarget()
      if (!view || !target) return

      const { state } = view
      const payload = getSourceReplacementPayload(state.doc.toString(), target, null)
      if (!payload) return

      preserveTextColorTargetOnNextChangeRef.current = true
      textColorTargetRef.current = payload.nextTarget
      const cursorPos = payload.replaceFrom + payload.replacement.length
      view.dispatch(state.update({
        changes: { from: payload.replaceFrom, to: payload.replaceTo, insert: payload.replacement },
        selection: { anchor: cursorPos, head: cursorPos },
        scrollIntoView: true,
      }))

      syncEditorToReactState()
    })

    registerApplyBackgroundColor(async (color: string) => {
      const normalizedColor = normalizeTextColor(color)
      if (!normalizedColor) return

      if (editModeRef.current === 'wysiwyg') {
        wysiwygFormatActionsRef.current?.applyBackgroundColor(normalizedColor)
        return
      }

      const view = getActiveSourceView()
      const target = getSourceBackgroundTarget()
      if (!view || !target) return

      const payload = getSourceBackgroundReplacementPayload(view.state.doc.toString(), target, normalizedColor)
      if (!payload) return

      preserveTextColorTargetOnNextChangeRef.current = true
      backgroundColorTargetRef.current = payload.nextTarget
      const cursorPos = payload.replaceFrom + payload.replacement.length
      view.dispatch(view.state.update({
        changes: { from: payload.replaceFrom, to: payload.replaceTo, insert: payload.replacement },
        selection: { anchor: cursorPos, head: cursorPos },
        scrollIntoView: true,
      }))
      syncEditorToReactState()
    })

    registerClearBackgroundColor(async () => {
      if (editModeRef.current === 'wysiwyg') {
        wysiwygFormatActionsRef.current?.clearBackgroundColor()
        return
      }

      const view = getActiveSourceView()
      const target = getSourceBackgroundTarget()
      if (!view || !target) return

      const payload = getSourceBackgroundReplacementPayload(view.state.doc.toString(), target, null)
      if (!payload) return

      preserveTextColorTargetOnNextChangeRef.current = true
      backgroundColorTargetRef.current = payload.nextTarget
      const cursorPos = payload.replaceFrom + payload.replacement.length
      view.dispatch(view.state.update({
        changes: { from: payload.replaceFrom, to: payload.replaceTo, insert: payload.replacement },
        selection: { anchor: cursorPos, head: cursorPos },
        scrollIntoView: true,
      }))
      syncEditorToReactState()
    })

    registerGetCurrentTextColor(async () => {
      if (editModeRef.current === 'wysiwyg') {
        return wysiwygFormatActionsRef.current?.getCurrentTextColor() ?? null
      }

      const view = getActiveSourceView()
      const target = getSourceSelectionTarget()
      if (!view || !target) return null

      const markdownText = view.state.doc.toString()
      return getTextColorAtRange(markdownText, target.from, target.to)
    })

    registerGetCurrentTextColorTarget(async () => {
      if (editModeRef.current === 'wysiwyg') {
        return wysiwygFormatActionsRef.current?.getCurrentTextColorTarget() ?? null
      }
      return getSourceSelectionTarget()
    })

    registerApplyTextColorToTarget(async (color, target) => {
      if (editModeRef.current === 'wysiwyg') {
        return wysiwygFormatActionsRef.current?.applyTextColorToTarget(color, target) ?? false
      }

      const view = getActiveSourceView()
      const docKey = getActiveTextColorDocKey()
      if (!view || !isTextColorTargetActive(target, docKey, 'source')) return false

      const payload = getSourceReplacementPayload(view.state.doc.toString(), target, color)
      if (!payload) return false

      preserveTextColorTargetOnNextChangeRef.current = true
      textColorTargetRef.current = payload.nextTarget
      const cursorPos = payload.replaceFrom + payload.replacement.length
      view.dispatch(view.state.update({
        changes: { from: payload.replaceFrom, to: payload.replaceTo, insert: payload.replacement },
        selection: { anchor: cursorPos, head: cursorPos },
        scrollIntoView: true,
      }))
      syncEditorToReactState()
      return true
    })

    registerInsertMathSymbol(async (latex: string) => {
      const view = getActiveSourceView()
      if (!view) return

      const { state } = view
      const { from, to } = state.selection.main

      view.dispatch(state.update({
        changes: { from, to, insert: latex },
        selection: { anchor: from + latex.length },
        scrollIntoView: true,
      }))

      syncEditorToReactState()
    })

    return () => {
      registerEditorInsertBelow(null)
      registerEditorReplaceSelection(null)
      registerEditorCreateAndInsert(null)
      registerApplyHeadingLevel(null)
      registerResetHeadingToParagraph(null)
      registerEmphasizeSelection(null)
      registerInsertCodeBlock(null)
      registerToggleStrikethrough(null)
      registerInsertMathSymbol(null)
      registerApplyTextColor(null)
      registerClearTextColor(null)
      registerGetCurrentTextColor(null)
      registerGetCurrentTextColorTarget(null)
      registerApplyTextColorToTarget(null)
      registerApplyBackgroundColor(null)
      registerClearBackgroundColor(null)
    }
  }, [
    createTab,
    getActiveSourceView,
    getActiveTextColorDocKey,
    handleMarkdownChange,
    handleSourceEditorDocumentChange,
    isCreatingTab,
    setStatusMessage,
    setActiveTab,
    tabs,
  ])

  const getCurrentFilePath = useCallback(() => {
    if (isPdfActive) {
      return activePdfPath ?? null
    }
    return filePath ?? null
  }, [isPdfActive, activePdfPath, filePath])

  const getCurrentWorkspaceRoot = useCallback((): string | null => {
    return resolveCurrentWorkspaceRoot({
      selectedFolderPath,
      currentFilePath: activeTab?.path ?? null,
      folderRoots: sidebar.folderRoots,
    })
  }, [selectedFolderPath, activeTab?.path, sidebar.folderRoots])

  const handleAiDocumentSaved = useCallback((savedPath: string) => {
    if (/\.md$/i.test(savedPath)) {
      setFilePath(savedPath)
      updateActiveMeta(savedPath, false)
    }

    const normalizedSavedPath = savedPath.replace(/\\/g, '/')
    const matchedRoot = sidebar.folderRoots.find((root) => {
      const normalizedRoot = root.replace(/\\/g, '/').replace(/[\\/]+$/, '')
      return (
        normalizedSavedPath === normalizedRoot ||
        normalizedSavedPath.startsWith(`${normalizedRoot}/`)
      )
    })

    if (matchedRoot) {
      void sidebar.refreshFolderTree(matchedRoot)
    }
  }, [setFilePath, updateActiveMeta, sidebar.folderRoots, sidebar.refreshFolderTree])

  const handleAiRenameCurrentDocument = useCallback(async (targetFileName: string) => {
    const result = await renameCurrentDocument(
      { fileName: targetFileName },
      {
        getCurrentFilePath,
      },
    )

    if (!result.ok) {
      return { ok: false, message: result.message }
    }

    const { oldFilePath, renamedPath } = result
    const normalizedNew = renamedPath.replace(/\\/g, '/')
    const parentRoot = sidebar.folderRoots.find((rootPath) => {
      const rootNorm = rootPath.replace(/\\/g, '/')
      return normalizedNew === rootNorm || normalizedNew.startsWith(rootNorm + '/')
    }) ?? null

    if (parentRoot) {
      await sidebar.refreshFolderTree(parentRoot)
    } else {
      sidebar.removeStandaloneFile(oldFilePath)
      sidebar.addStandaloneFile(renamedPath)
    }

    updateTabsPathByPath(oldFilePath, renamedPath)
    if (activeTab?.path === oldFilePath) {
      setFilePath(renamedPath)
      updateActiveMeta(renamedPath, false)
    }

    return { ok: true, message: result.message }
  }, [
    getCurrentFilePath,
    sidebar.folderRoots,
    sidebar.refreshFolderTree,
    sidebar.removeStandaloneFile,
    sidebar.addStandaloneFile,
    updateTabsPathByPath,
    activeTab?.path,
    setFilePath,
    updateActiveMeta,
  ])

  const handleAiCreateDirectoryUnderSelection = useCallback(async (directoryName: string) => {
    const result = await createDirectoryFromSelection(
      { directoryName },
      {
        getBaseDirectory: () =>
          resolveSelectionBaseDirectory({
            selectedFolderPath,
            currentFilePath: activeTab?.path ?? null,
            fallbackRoot: sidebar.folderRoots[0] ?? null,
          }),
      },
    )

    if (!result.ok) {
      return { ok: false, message: result.message }
    }

    const normalizedCreatedPath = result.createdDirectoryPath.replace(/\\/g, '/')
    const matchedRoot = sidebar.folderRoots.find((rootPath) => {
      const rootNorm = rootPath.replace(/\\/g, '/').replace(/[\\/]+$/, '')
      return normalizedCreatedPath === rootNorm || normalizedCreatedPath.startsWith(`${rootNorm}/`)
    }) ?? null

    if (matchedRoot) {
      await sidebar.refreshFolderTree(matchedRoot)
    }

    setSelectedFolderPath(result.createdDirectoryPath)
    setActiveWorkspaceDirectoryPath(result.createdDirectoryPath)

    return { ok: true, message: result.message }
  }, [
    selectedFolderPath,
    activeTab?.path,
    sidebar.folderRoots,
    sidebar.refreshFolderTree,
    setSelectedFolderPath,
  ])

  const handleAiCreateDirectoryInWorkspace = useCallback(async (parentPath: string, directoryName: string) => {
    const result = await createDirectoryInWorkspace(
      { parentPath, directoryName },
      {
        getWorkspaceRoot: getCurrentWorkspaceRoot,
      },
    )

    if (!result.ok) {
      return { ok: false, message: result.message }
    }

    const normalizedCreatedPath = result.createdDirectoryPath.replace(/\\/g, '/')
    const matchedRoot = sidebar.folderRoots.find((rootPath) => {
      const rootNorm = rootPath.replace(/\\/g, '/').replace(/[\\/]+$/, '')
      return normalizedCreatedPath === rootNorm || normalizedCreatedPath.startsWith(`${rootNorm}/`)
    }) ?? null

    if (matchedRoot) {
      await sidebar.refreshFolderTree(matchedRoot)
    }

    setSelectedFolderPath(result.createdDirectoryPath)
    setActiveWorkspaceDirectoryPath(result.createdDirectoryPath)
    return { ok: true, message: result.message }
  }, [getCurrentWorkspaceRoot, sidebar.folderRoots, sidebar.refreshFolderTree])

  const handleAiRenameWorkspaceEntry = useCallback(async (
    targetPath: string,
    newName: string,
    targetKind?: WorkspaceEntryKind,
  ) => {
    const result = await renameWorkspaceEntry(
      { targetPath, newName, targetKind },
      { getWorkspaceRoot: getCurrentWorkspaceRoot },
    )

    if (!result.ok) {
      return { ok: false, message: result.message }
    }

    const normalizedNew = result.renamedPath.replace(/\\/g, '/')
    const parentRoot = sidebar.folderRoots.find((rootPath) => {
      const rootNorm = rootPath.replace(/\\/g, '/')
      return normalizedNew === rootNorm || normalizedNew.startsWith(rootNorm + '/')
    }) ?? null

    if (parentRoot) {
      await sidebar.refreshFolderTree(parentRoot)
    }

    updateTabsPathByPath(result.oldPath, result.renamedPath)
    if (activeTab?.path === result.oldPath) {
      setFilePath(result.renamedPath)
      updateActiveMeta(result.renamedPath, false)
    }

    if (result.targetKind === 'dir') {
      if (selectedFolderPath === result.oldPath) {
        setSelectedFolderPath(result.renamedPath)
      }
      if (activeWorkspaceDirectoryPath === result.oldPath) {
        setActiveWorkspaceDirectoryPath(result.renamedPath)
      }
    }

    return { ok: true, message: result.message }
  }, [
    getCurrentWorkspaceRoot,
    sidebar.folderRoots,
    sidebar.refreshFolderTree,
    updateTabsPathByPath,
    activeTab?.path,
    setFilePath,
    updateActiveMeta,
    selectedFolderPath,
    activeWorkspaceDirectoryPath,
  ])

  useEffect(() => {
    if (activeTab && !isPdfActive) setFilePath(activeTab.path)
  }, [activeTab, isPdfActive, setFilePath])

  const handleCurrentTabClose = useCallback(() => {
    if (isCreatingTab || !activeId) return
    const tab = tabs.find((t) => t.id === activeId)
    if (!tab) return
    if (tab.dirty) {
      setConfirmDialog({
        title: t('workspace.saveChangesToTitle', { title: tab.title }),
        message: t('workspace.saveChangesMessage'),
        confirmText: t('common.save'),
        cancelText: t('common.cancel'),
        extraText: t('workspace.dontSave'),
        variant: 'stacked',
        onConfirm: async () => {
          setConfirmDialog(null)
          const res = await guardedSaveRef.current?.()
          if ((res as any)?.ok !== false) closeTabWithAiSession(activeId)
        },
        onExtra: () => {
          setConfirmDialog(null)
          closeTabWithAiSession(activeId)
        }
      })
    } else {
      closeTabWithAiSession(activeId)
    }
  }, [isCreatingTab, activeId, tabs, closeTabWithAiSession])

  const previousLeftPanelRef = useRef(activeLeftPanel)
  useEffect(() => {
    const previousPanel = previousLeftPanelRef.current
    previousLeftPanelRef.current = activeLeftPanel
    if (previousPanel === 'pdf' && activeLeftPanel === 'files' && isPdfActive) {
      handleCurrentTabClose()
    }
  }, [activeLeftPanel, isPdfActive, handleCurrentTabClose])

  closeCurrentTabRef.current = handleCurrentTabClose

  const handleQuit = useCallback(() => {
    if (isCreatingTab) return
    const unsaved = getUnsavedTabs()

    // 无论是否存在未保存标签，都先弹出确认模态
    if (unsaved.length === 0) {
      setConfirmDialog({
        title: t('workspace.quitTitle'),
        message: t('workspace.quitMessage'),
        confirmText: t('workspace.quit'),
        cancelText: t('common.cancel'),
        onConfirm: () => {
          setConfirmDialog(null)
          cleanupAllImportedWordTemps()
          if (isTauriEnv()) invoke('quit_app').catch(() => { })
          else window.close()
        },
      })
      return
    }

    // 存在未保存标签：使用带 Save All / Don't Save 的退出确认对话框
    setQuitConfirmDialog({
      unsavedCount: unsaved.length,
      onSaveAll: async () => {
        setQuitConfirmDialog(null)
        for (const tab of unsaved) {
          setActiveTab(tab.id)
          await new Promise(r => setTimeout(r, 10))
          const res = await guardedSaveRef.current?.()
          if ((res as any)?.ok === false) return
        }
        cleanupAllImportedWordTemps()
        if (isTauriEnv()) invoke('quit_app').catch(() => { })
        else window.close()
      },
      onQuitWithoutSaving: () => {
        setQuitConfirmDialog(null)
        cleanupAllImportedWordTemps()
        if (isTauriEnv()) invoke('quit_app').catch(() => { })
        else window.close()
      }
    })
  }, [isCreatingTab, getUnsavedTabs, isTauriEnv, setActiveTab, setConfirmDialog, cleanupAllImportedWordTemps, t])

  // Live preview is submitted on the next frame, without a typing delay. Source updates
  // already supply a lazy native snapshot and skip this React snapshot path.
  useEffect(() => {
    if (!isPreviewVisible) {
      clearPreviewSyncTimer()
      return
    }
    // Source editor changes are scheduled directly from CodeMirror; this path only
    // handles WYSIWYG and other React-owned Markdown updates.
    if (editMode === 'source') return
    if (skipNextPreviewThrottleRef.current) {
      skipNextPreviewThrottleRef.current = false
      return
    }
    const tabId = activeIdRef.current
    previewScheduler.schedule(() => {
      if (tabId === activeIdRef.current) commitPreviewValue(markdown)
    })
  }, [markdown, isPreviewVisible, editMode, previewScheduler, commitPreviewValue, clearPreviewSyncTimer])

  useEffect(() => {
    if (!prevIsPreviewVisibleRef.current && isPreviewVisible) {
      const latest = editModeRef.current === 'source'
        ? flushSourceEditorRef.current?.() ?? markdownRef.current
        : markdownRef.current
      previewScheduler.cancel()
      commitPreviewValue(latest)
      setIsPreviewLoading(false)
    }
    prevIsPreviewVisibleRef.current = isPreviewVisible
  }, [isPreviewVisible, commitPreviewValue, previewScheduler])

  useEffect(() => {
    return () => {
      clearPreviewSyncTimer()
      clearSourceDocumentSync()
    }
  }, [clearPreviewSyncTimer, clearSourceDocumentSync])

  // 轻量节流的字数统计：在用户停止输入一小段时间后上报当前文档的总字数
  useEffect(() => {
    if (!onDocumentStatsChange) return

    // PDF 标签：当前编辑器内容对应的是笔记，而不是正文，这里不统计
    if (isPdfActive) {
      onDocumentStatsChange({ charCount: null })
      return
    }

    const textForCount = markdown
    let cancelled = false

    const timer = window.setTimeout(() => {
      if (cancelled) return
      const count = countDocumentChars(textForCount)
      onDocumentStatsChange({ charCount: count })
    }, 500)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [markdown, isPdfActive, onDocumentStatsChange])

  const applyOpenedContent = useCallback((content: string) => {
    clearSourceDocumentSync()
    resetDirtyTracking()
    markdownRef.current = content
    wysiwygEntryMarkdownRef.current = content
    wysiwygIsDirtyRef.current = false
    editorMarkdownRef.current = content
    setEditorMarkdown(content)
    setMarkdown(content)
    setWysiwygFocusRequest((request) => request + 1)
    if (isPreviewVisible) {
      scheduleOpenedPreview(content)
    } else {
      commitPreviewValue(content)
      setIsPreviewLoading(false)
    }
    activeLineRef.current = 1
    setActiveLine(1)
    // 注意：不再调用 updateActiveContent。调用方 (open_file 命令) 在此之前已通过
    // createTab({ path, content }) 创建了新标签并设置了内容。而 updateActiveContent
    // 闭包中的 activeId 仍指向旧标签，会误将旧标签内容覆写为新文件内容。
  }, [
    clearSourceDocumentSync,
    commitPreviewValue,
    isPreviewVisible,
    scheduleOpenedPreview,
    resetDirtyTracking,
  ])

  const openImportedWordDocument = useCallback(async (path: string) => {
    if (isCreatingTab) {
      return { ok: false as const, error: { code: 'CANCELLED', message: '正在创建新标签，请稍候…', traceId: undefined } }
    }

    const existing = findImportedWordTabBySourcePath(path)
    if (existing) {
      setActiveTab(existing.id)
      return { ok: true as const, data: { path } }
    }

    try {
      setStatusMessage(t('workspace.importingWordPleaseWait'))
      const imported = await importWordDocxToTempMarkdown(path)
      const tab = createTab({
        title: buildImportedWordTabTitle(path),
        path: 'untitled',
        content: imported.markdown,
      })
      registerImportedWordTab(tab.id, {
        kind: 'word-import',
        sourceDocxPath: imported.sourceDocxPath,
        tempDir: imported.tempDir,
        tempMarkdownPath: imported.tempMarkdownPath,
        tempImagesDir: imported.tempImagesDir,
        needsSaveAs: true,
      })
      setActiveTab(tab.id)
      applyOpenedContent(imported.markdown)
      setFilePath('untitled')
      if (imported.warnings.length > 0) {
        setStatusMessage(imported.warnings[0])
      } else {
        setStatusMessage(t('workspace.wordImportedToTemp'))
      }
      return { ok: true as const, data: { path } }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setStatusMessage(t('workspace.wordImportFailed', { message }))
      return { ok: false as const, error: { code: 'UNKNOWN', message, traceId: undefined } }
    }
  }, [
    applyOpenedContent,
    createTab,
    findImportedWordTabBySourcePath,
    isCreatingTab,
    registerImportedWordTab,
    setActiveTab,
    setFilePath,
    setStatusMessage,
    t,
  ])

  const importWordFile = useCallback(async () => {
    try {
      const path = await pickWordDocxImportPath()
      if (!path) {
        setStatusMessage(t('workspace.importCancelled'))
        return { ok: false as const, error: { code: 'CANCELLED', message: '用户取消', traceId: undefined } }
      }
      return await openImportedWordDocument(path)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setStatusMessage(t('workspace.wordImportFailed', { message }))
      return { ok: false as const, error: { code: 'UNKNOWN', message, traceId: undefined } }
    }
  }, [openImportedWordDocument, setStatusMessage, t])

  const saveImportedWordDocumentAs = useCallback(async (markdownContent: string) => {
    if (!activeImportedWordState || !activeId) {
      return { ok: false as const, error: { code: 'UNKNOWN', message: '当前文档不是 Word 导入态', traceId: undefined } }
    }

    const outputPath = await pickImportedWordSavePath(activeImportedWordState.sourceDocxPath)
    if (!outputPath) {
      setStatusMessage(t('workspace.saveCancelled'))
      return { ok: false as const, error: { code: 'CANCELLED', message: '用户取消', traceId: undefined } }
    }

    try {
      setStatusMessage(t('workspace.savingImportedWord'))
      const finalized = await finalizeImportedWordDocument(activeImportedWordState, markdownContent, outputPath)
      const reopened = await openFromPath(finalized.savedPath)
      if (!reopened.ok) {
        setStatusMessage(reopened.error.message)
        return reopened
      }
      updateActiveContent(reopened.data.content, { markDirty: false })
      updateActiveMeta(reopened.data.path, false)
      applyOpenedContent(finalized.markdown)
      clearImportedWordTab(activeId)
      sidebar.addStandaloneFile(finalized.savedPath)
      setStatusMessage(t('workspace.wordImportSaved', { path: finalized.savedPath }))
      return { ok: true as const, data: { path: finalized.savedPath } }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setStatusMessage(t('workspace.wordImportSaveFailed', { message }))
      return { ok: false as const, error: { code: 'UNKNOWN', message, traceId: undefined } }
    }
  }, [
    activeId,
    activeImportedWordState,
    applyOpenedContent,
    clearImportedWordTab,
    openFromPath,
    setStatusMessage,
    sidebar,
    t,
    updateActiveContent,
    updateActiveMeta,
  ])

  const saveWithPdfGuard = useCallback(async () => {
    if (isImaDocumentActive) {
      const message = t('ima.readOnly')
      setStatusMessage(message)
      return { ok: false as const, error: { code: 'UNSUPPORTED', message, traceId: undefined } }
    }
    if (isPdfActive) {
      setStatusMessage(t('workspace.saveUnsupportedPdf'))
      return { ok: false as const, error: { code: 'UNSUPPORTED', message: t('workspace.saveUnsupportedPdfError'), traceId: undefined } }
    }
    if (activeImportedWordState) {
      const latestImported = syncLatestWysiwygToReact() ?? markdownRef.current
      return await saveImportedWordDocumentAs(latestImported)
    }
    if (editMode === 'source') {
      const latest = flushSourceEditorRef.current?.() ?? getCurrentMarkdown()
      return await save(latest)
    }
    const latest = syncLatestWysiwygToReact()
    if (latest !== null) {
      return await save(latest)
    }
    if (wysiwygFlushRef.current) {
      flushSync(() => { wysiwygFlushRef.current!() })
    }
    return await save()
  }, [
    activeImportedWordState,
    editMode,
    getCurrentMarkdown,
    isImaDocumentActive,
    isPdfActive,
    save,
    saveImportedWordDocumentAs,
    setStatusMessage,
    syncLatestWysiwygToReact,
    t,
  ])
  guardedSaveRef.current = saveWithPdfGuard

  const saveAsWithPdfGuard = useCallback(async () => {
    if (isImaDocumentActive) {
      const message = t('ima.readOnly')
      setStatusMessage(message)
      return { ok: false as const, error: { code: 'UNSUPPORTED', message, traceId: undefined } }
    }
    if (isPdfActive) {
      if (!activePdfPath) {
        setStatusMessage(t('workspace.saveUnsupportedPdf'))
        return { ok: false as const, error: { code: 'UNSUPPORTED', message: t('workspace.saveAsUnsupportedPdfError'), traceId: undefined } }
      }
      try {
        const { exportAnnotatedPdf } = await import('../modules/pdf/export/exportAnnotatedPdf')
        await exportAnnotatedPdf({
          filePath: activePdfPath,
          setStatusMessage,
          t,
        })
        return { ok: true as const, data: { path: activePdfPath } }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        setStatusMessage(t('workspace.exportAnnotatedPdfFailed', { message }))
        return { ok: false as const, error: { code: 'UNKNOWN', message, traceId: undefined } }
      }
    }
    if (activeImportedWordState) {
      const latestImported = syncLatestWysiwygToReact() ?? markdownRef.current
      return await saveImportedWordDocumentAs(latestImported)
    }
    if (editMode === 'source') {
      const latest = flushSourceEditorRef.current?.() ?? getCurrentMarkdown()
      return await saveAs(latest)
    }
    const latest = syncLatestWysiwygToReact()
    if (latest !== null) {
      return await saveAs(latest)
    }
    return await saveAs()
  }, [
    activeImportedWordState,
    activePdfPath,
    editMode,
    getCurrentMarkdown,
    isImaDocumentActive,
    isPdfActive,
    saveAs,
    saveImportedWordDocumentAs,
    setStatusMessage,
    syncLatestWysiwygToReact,
    t,
  ])

  const markPendingRestoreRef = useRef<((tabId: string) => void) | null>(null)

  const openFileInNewTab = useCallback(async (path: string) => {
    if (isCreatingTab) return { ok: false } as any

    const pathKey = getFilePathIdentity(path)
    const existingTabId = tabIdsByPathRef.current.get(pathKey)
    if (existingTabId) {
      setActiveTab(existingTabId)
      return { ok: true, data: { path } } as any
    }

    return await openingPathsRef.current.run(path, async () => {
      const existingTabIdBeforeOpen = tabIdsByPathRef.current.get(pathKey)
      if (existingTabIdBeforeOpen) {
        setActiveTab(existingTabIdBeforeOpen)
        return { ok: true, data: { path } } as any
      }

      const isPdf = path.toLowerCase().endsWith('.pdf')
      const isDocx = isWordDocxPath(path)

      if (isPdf) {
        const tab = createTab({ path, content: '' })
        tabIdsByPathRef.current.set(pathKey, tab.id)
        setActiveTab(tab.id)
        return { ok: true, data: { path } } as any
      }

      if (isDocx) {
        return await openImportedWordDocument(path)
      }

      const resp = await openFromPath(path)
      if (resp.ok) {
        const tab = createTab({ path: resp.data.path, content: resp.data.content })
        tabIdsByPathRef.current.set(getFilePathIdentity(resp.data.path), tab.id)
        setActiveTab(tab.id)
        applyOpenedContent(resp.data.content)
        markPendingRestoreRef.current?.(tab.id)
      }
      return resp
    })
  }, [isCreatingTab, openFromPath, createTab, setActiveTab, applyOpenedContent, openImportedWordDocument])

  const openFileFromSidebar = useCallback(async (path: string) => {
    if (isCreatingTab) return { ok: false } as any
    // 点击文件时，清空文件夹选中状态
    setSelectedFolderPath(null)
    return await openFileInNewTab(path)
  }, [isCreatingTab, setSelectedFolderPath, openFileInNewTab])

  const openRecentFileInNewTab = useCallback(async (path: string) => {
    // 复用 Sidebar 打开逻辑：如果已存在同路径标签，只激活，不新建
    const resp = await openFileFromSidebar(path)
    if (resp?.ok) sidebar.addStandaloneFile(resp.data.path)
    return resp
  }, [openFileFromSidebar, sidebar])

  const openFolderInSidebar = useCallback(async () => {
    if (!isTauriEnv()) return
    const selected = await openDialog({ directory: true, multiple: false })
    if (selected) {
      const path = Array.isArray(selected) ? selected[0] : selected
      await sidebar.openFolderAsRoot(path as string)
    }
  }, [isTauriEnv, sidebar])

  const closeTabsByPath = useCallback((path: string) => {
    tabs.forEach(t => { if (t.path === path) closeTabWithAiSession(t.id) })
  }, [tabs, closeTabWithAiSession])

  const performDeletePath = useCallback(async (path: string, kind: SidebarContextTargetKind) => {
    const resp = await deleteFsEntry(path)
    if (!resp.ok) {
      return { ok: false as const, message: resp.error.message ?? `删除失败：${path}` }
    }

    if (kind === 'standalone-file') {
      sidebar.removeStandaloneFile(path)
    } else if (kind === 'tree-file' || kind === 'tree-dir') {
      const normalizedPath = path.replace(/\\/g, '/')
      const parentRoot = sidebar.folderRoots.find((root) => {
        const rootNorm = root.replace(/\\/g, '/')
        return normalizedPath.startsWith(rootNorm + '/')
      })
      if (parentRoot) {
        await sidebar.refreshFolderTree(parentRoot)
      }
    } else if (kind === 'folder-root') {
      sidebar.removeFolderRoot(path)
    }

    closeTabsByPath(path)
    return { ok: true as const }
  }, [sidebar, closeTabsByPath])

  const resolveDeleteKindForPath = useCallback((path: string): SidebarContextTargetKind => {
    const normalizedPath = path.replace(/\\/g, '/')
    const isStandalone = sidebar.standaloneFiles.some((file) => file.path.replace(/\\/g, '/') === normalizedPath)
    if (isStandalone) {
      return 'standalone-file'
    }

    const isFolderRoot = sidebar.folderRoots.some((root) => root.replace(/\\/g, '/') === normalizedPath)
    if (isFolderRoot) {
      return 'folder-root'
    }

    return 'tree-file'
  }, [sidebar.folderRoots, sidebar.standaloneFiles])

  const requestDeletePathWithConfirm = useCallback((path: string, kind: SidebarContextTargetKind) => {
    return new Promise<{ ok: boolean; message: string }>((resolve) => {
      setConfirmDialog({
        title: t('workspace.confirmDeleteTitle'),
        message: t('workspace.confirmDeleteMessage', { path }),
        confirmText: t('workspace.delete'),
        onConfirm: async () => {
          setConfirmDialog(null)
          const result = await performDeletePath(path, kind)
          if (!result.ok) {
            resolve({ ok: false, message: result.message })
            return
          }
          resolve({ ok: true, message: `已删除：${path}` })
        },
        onCancel: () => {
          setConfirmDialog(null)
          resolve({ ok: false, message: t('common.cancel') })
        },
      })
    })
  }, [performDeletePath, t])

  const handleAiDeleteCurrentDocument = useCallback((path: string) => {
    const kind = resolveDeleteKindForPath(path)
    return performDeletePath(path, kind).then((result) => {
      if (!result.ok) {
        return { ok: false, message: result.message }
      }
      return { ok: true, message: `已删除：${path}` }
    })
  }, [resolveDeleteKindForPath, performDeletePath])

  const handleAiDeleteCurrentFolder = useCallback((path: string) => {
    const kind = resolveDeleteKindForPath(path)
    return performDeletePath(path, kind).then((result) => {
      if (!result.ok) {
        return { ok: false, message: result.message }
      }
      return { ok: true, message: `已删除：${path}` }
    })
  }, [resolveDeleteKindForPath, performDeletePath])

  const handleAiDeleteWorkspaceEntry = useCallback(async (
    targetPath: string,
    targetKind?: WorkspaceEntryKind,
  ) => {
    const normalizedTargetPath = targetPath.replace(/\\/g, '/')
    const matchedRoot = sidebar.folderRoots.find((root) => {
      const normalizedRoot = root.replace(/\\/g, '/')
      return (
        normalizedTargetPath === normalizedRoot ||
        normalizedTargetPath.startsWith(`${normalizedRoot}/`)
      )
    })

    if (matchedRoot) {
      const kind =
        targetKind === 'dir'
          ? (
              sidebar.folderRoots.some((root) => root.replace(/\\/g, '/') === normalizedTargetPath)
                ? 'folder-root'
                : 'tree-dir'
            )
          : resolveDeleteKindForPath(normalizedTargetPath)

      const result = await performDeletePath(normalizedTargetPath, kind)
      if (!result.ok) {
        return { ok: false, message: result.message }
      }
      return { ok: true, message: `已删除：${normalizedTargetPath}` }
    }

    const resolved = await resolveWorkspaceEntryByName({
      workspaceRoot: getCurrentWorkspaceRoot(),
      targetPath,
      expectedKind: targetKind,
    })

    if (!resolved.ok) {
      return { ok: false, message: resolved.message }
    }

    const kind =
      resolved.kind === 'dir'
        ? (
            sidebar.folderRoots.some((root) => root.replace(/\\/g, '/') === resolved.resolvedPath)
              ? 'folder-root'
              : 'tree-dir'
          )
        : resolveDeleteKindForPath(resolved.resolvedPath)

    const result = await performDeletePath(resolved.resolvedPath, kind)
    if (!result.ok) {
      return { ok: false, message: result.message }
    }
    return { ok: true, message: `已删除：${resolved.resolvedPath}` }
  }, [getCurrentWorkspaceRoot, sidebar.folderRoots, resolveDeleteKindForPath, performDeletePath])

  const normalizeDirPath = (dir: string): string => {
    if (!dir) return dir
    return dir.replace(/\\/g, '/').replace(/[\\/]+$/, '')
  }

  const generateUniqueMarkdownPath = async (baseFolder: string, rawName: string): Promise<string | null> => {
    const trimmed = rawName.trim()
    if (!trimmed) return null

    if (/[\\/]/.test(trimmed)) {
      setStatusMessage(t('workspace.fileNameCannotContainSeparator'))
      return null
    }

    // 规则：
    // - 输入 demo       → demo.md
    // - 输入 demo.html → demo.html
    // - 输入 demo.md   → demo.md
    const fileName = trimmed
    const dotIndex = fileName.lastIndexOf('.')
    const hasExt = dotIndex > 0 && dotIndex < fileName.length - 1
    const baseName = hasExt ? fileName.slice(0, dotIndex) : fileName
    const ext = hasExt ? fileName.slice(dotIndex) : '.md'

    const normalizedFolder = normalizeDirPath(baseFolder)

    const resp = await listFolder(normalizedFolder)
    if (!resp.ok) {
      setStatusMessage(resp.error.message)
      return null
    }

    const usedNames = new Set(resp.data.map((e) => e.name.toLowerCase()))

    let index = 1
    let candidateName = ''
    while (true) {
      candidateName = index === 1 ? `${baseName}${ext}` : `${baseName}${index}${ext}`
      if (!usedNames.has(candidateName.toLowerCase())) break
      index += 1
    }

    return `${normalizedFolder}/${candidateName}`
  }

  const generateUniqueFolderPath = async (baseFolder: string, rawName: string): Promise<string | null> => {
    const trimmed = rawName.trim()
    console.log('[WorkspaceShell.generateUniqueFolderPath] start', { baseFolder, rawName, trimmed })
    if (!trimmed) {
      console.log('[WorkspaceShell.generateUniqueFolderPath] empty-name, abort')
      return null
    }

    if (/[\\/]/.test(trimmed)) {
      console.log('[WorkspaceShell.generateUniqueFolderPath] invalid-name-has-separator', { trimmed })
      setStatusMessage(t('workspace.folderNameCannotContainSeparator'))
      return null
    }

    const normalizedFolder = normalizeDirPath(baseFolder)
    console.log('[WorkspaceShell.generateUniqueFolderPath] normalizedFolder =', normalizedFolder)

    const resp = await listFolder(normalizedFolder)
    console.log('[WorkspaceShell.generateUniqueFolderPath] listFolder resp =', resp)
    if (!resp.ok) {
      setStatusMessage(resp.error.message)
      return null
    }

    const usedNames = new Set(resp.data.map((e) => e.name.toLowerCase()))

    let index = 1
    let candidateName = ''
    while (true) {
      candidateName = index === 1 ? trimmed : `${trimmed} ${index}`
      if (!usedNames.has(candidateName.toLowerCase())) break
      index += 1
    }

    const fullPath = `${normalizedFolder}/${candidateName}`
    console.log('[WorkspaceShell.generateUniqueFolderPath] resolved fullPath =', fullPath)
    return fullPath
  }

  const getCurrentSelectionBaseDirectory = useCallback((): string | null => {
    return resolveSelectionBaseDirectory({
      selectedFolderPath,
      currentFilePath: activeTab?.path ?? null,
      fallbackRoot: sidebar.folderRoots[0] ?? null,
    })
  }, [selectedFolderPath, activeTab?.path, sidebar.folderRoots])

  const getCurrentAiDirectoryPath = useCallback((): string | null => {
    return resolveSelectionBaseDirectory({
      selectedFolderPath,
      currentFilePath: activeTab?.path ?? null,
    })
  }, [selectedFolderPath, activeTab?.path])

  const getCurrentFolderForNewFile = (): string | null => {
    const baseDirectory = getCurrentSelectionBaseDirectory()
    if (baseDirectory) {
      return baseDirectory
    }
    setStatusMessage(t('workspace.openFileOrFolderFirst'))
    return null
  }

  const handleTabBarClick = useCallback((tabId: string) => {
    if (tabId !== activeId) {
      setSelectedFolderPath(null)
    }
    setActiveTab(tabId)
  }, [activeId, setActiveTab])

  const handleDirClick = useCallback((path: string) => {
    setSelectedFolderPath(path)
    setActiveWorkspaceDirectoryPath(path)
  }, [])

  const handleClearDirectorySelection = useCallback(() => {
    setSelectedFolderPath(null)
  }, [])

  const handleToolbarNewFileInCurrentFolder = useCallback(() => {
    if (isCreatingTab) {
      setStatusMessage(t('workspace.creatingTabPleaseWait'))
      return
    }

    const baseFolder = getCurrentFolderForNewFile()
    if (!baseFolder) return

    // 确保目标文件夹展开
    sidebar.expandPath(baseFolder)
    setInlineNewFileDir(baseFolder)
  }, [isCreatingTab, getCurrentFolderForNewFile, setStatusMessage, sidebar])

  const handleInlineNewFileConfirm = useCallback((rawName: string) => {
    if (!inlineNewFileDir) return

    void (async () => {
      const fullPath = await generateUniqueMarkdownPath(inlineNewFileDir, rawName)
      if (!fullPath) {
        setInlineNewFileDir(null)
        return
      }

      const writeResp = await writeFile({ path: fullPath, content: '' })
      if (!writeResp.ok) {
        setStatusMessage(writeResp.error.message)
        return
      }

      sidebar.addFileToTree(fullPath)

      const existingTab = tabs.find((t) => t.path === fullPath)
      if (existingTab) {
        setActiveTab(existingTab.id)
      } else {
        const tab = createTab({ path: fullPath, content: '' })
        setActiveTab(tab.id)
      }

      // 清空文件夹选中状态，让侧边栏高亮显示新建的文件
      setSelectedFolderPath(null)

      const normalized = fullPath.replace(/\\/g, '/')
      const root = sidebar.folderRoots.find((rootPath) => {
        const rootNorm = rootPath.replace(/\\/g, '/')
        return normalized === rootNorm || normalized.startsWith(rootNorm + '/')
      }) ?? sidebar.folderRoots[0]

      if (root) {
        void sidebar.refreshFolderTree(root)
      }

      setInlineNewFileDir(null)
    })()
  }, [inlineNewFileDir, tabs, setActiveTab, createTab, setStatusMessage, sidebar])

  const handleInlineNewFileCancel = useCallback(() => {
    setInlineNewFileDir(null)
  }, [])

  const handleToolbarNewFolderInCurrentFolder = useCallback(async (selectedEntries: FileBrowserEntry[]) => {
    if (isCreatingTab) {
      setStatusMessage(t('workspace.creatingTabPleaseWait'))
      return
    }

    const selectedEntry = selectedEntries.length === 1 ? selectedEntries[0] : null
    let targetFolder = selectedFolderPath ?? (selectedEntry
      ? isDirectoryEntry(selectedEntry)
        ? selectedEntry.path
        : computeDirFromPath(selectedEntry.path)
      : null)
    if (!targetFolder) {
      if (!isTauriEnv()) {
        setStatusMessage(t('workspace.openFileOrFolderFirst'))
        return
      }
      try {
        const selected = await openDialog({ directory: true, multiple: false })
        if (!selected) return
        const pickedPath = Array.isArray(selected) ? selected[0] : selected
        if (!pickedPath) return
        targetFolder = pickedPath
        await sidebar.openFolderAsRoot(pickedPath)
      } catch (error) {
        console.warn('[WorkspaceShell] Failed to choose parent directory for new folder', error)
        setStatusMessage(t('workspace.openFileOrFolderFirst'))
        return
      }
    }
    if (!targetFolder) return

    // 确保目标文件夹展开
    sidebar.expandPath(targetFolder)
    setInlineNewFolderDir(targetFolder)
  }, [isCreatingTab, selectedFolderPath, isTauriEnv, setStatusMessage, sidebar])

  const handleInlineNewFolderConfirm = useCallback((rawName: string) => {
    console.log('[WorkspaceShell.handleInlineNewFolderConfirm] called', { rawName, inlineNewFolderDir })
    if (!inlineNewFolderDir) {
      console.log('[WorkspaceShell.handleInlineNewFolderConfirm] no inlineNewFolderDir, abort')
      return
    }

    void (async () => {
      const folderPath = await generateUniqueFolderPath(inlineNewFolderDir, rawName)
      console.log('[WorkspaceShell.handleInlineNewFolderConfirm] folderPath =', folderPath)
      if (!folderPath) {
        console.log('[WorkspaceShell.handleInlineNewFolderConfirm] folderPath null, clear inlineNewFolderDir')
        setInlineNewFolderDir(null)
        return
      }

      const resp = await createFolder(folderPath)
      console.log('[WorkspaceShell.handleInlineNewFolderConfirm] createFolder resp =', resp)
      if (!resp.ok) {
        setStatusMessage(resp.error.message)
        return
      }

      // 选中新建的文件夹
      setSelectedFolderPath(folderPath)
      setActiveWorkspaceDirectoryPath(folderPath)

      // 刷新父文件夹树
      const normalized = folderPath.replace(/\\/g, '/')
      const root = sidebar.folderRoots.find((rootPath) => {
        const rootNorm = rootPath.replace(/\\/g, '/')
        return normalized.startsWith(rootNorm + '/')
      }) ?? sidebar.folderRoots[0]

      console.log('[WorkspaceShell.handleInlineNewFolderConfirm] refresh root =', root)
      if (root) {
        void sidebar.refreshFolderTree(root)
      }

      setInlineNewFolderDir(null)
    })()
  }, [inlineNewFolderDir, setStatusMessage, sidebar.folderRoots, sidebar])

  const handleInlineNewFolderCancel = useCallback(() => {
    setInlineNewFolderDir(null)
  }, [])

  const startFsEntryInlineRename = useCallback(() => {
    // 行内新建文件/文件夹时不再触发重命名，避免交叉状态
    if (inlineNewFileDir || inlineNewFolderDir) {
      return
    }

    const targetPath = selectedFolderPath ?? activeTab?.path ?? null
    if (!targetPath) {
      setStatusMessage(t('workspace.selectFileOrFolderInBrowserFirst'))
      return
    }

    const normalizedTarget = targetPath.replace(/\\/g, '/')
    const isRoot = sidebar.folderRoots.some((root) => {
      const rootNorm = root.replace(/\\/g, '/')
      return rootNorm === normalizedTarget
    })
    if (isRoot) {
      setStatusMessage(t('workspace.renameRootNotSupported'))
      return
    }

    setInlineRenamePath(targetPath)
  }, [inlineNewFileDir, inlineNewFolderDir, selectedFolderPath, activeTab?.path, sidebar.folderRoots, setStatusMessage])

  const requestDeleteSelectedFsEntry = useCallback(() => {
    if (inlineNewFileDir || inlineNewFolderDir || inlineRenamePath) {
      return
    }

    const targetPath = selectedFolderPath ?? activeTab?.path ?? null
    if (!targetPath) {
      setStatusMessage(t('workspace.selectFileOrFolderInBrowserFirst'))
      return
    }

    const kind = resolveDeleteKindForPath(targetPath)
    void requestDeletePathWithConfirm(targetPath, kind)
  }, [
    inlineNewFileDir,
    inlineNewFolderDir,
    inlineRenamePath,
    selectedFolderPath,
    activeTab?.path,
    setStatusMessage,
    t,
    resolveDeleteKindForPath,
    requestDeletePathWithConfirm,
  ])

  const handleInlineRenameCancel = useCallback(() => {
    setInlineRenamePath(null)
  }, [])

  const handleInlineRenameConfirm = useCallback((rawName: string) => {
    const targetPath = inlineRenamePath
    if (!targetPath) return

    const name = rawName.trim()
    if (!name) {
      setStatusMessage(t('workspace.nameCannotBeEmpty'))
      setInlineRenamePath(null)
      return
    }

    if (/[\\/]/.test(name)) {
      setStatusMessage(t('workspace.nameCannotContainSeparator'))
      return
    }

    const hasBackslash = targetPath.includes('\\')
    const normalized = targetPath.replace(/\\/g, '/')
    const lastSlash = normalized.lastIndexOf('/')
    let baseDir: string | null = null
    if (lastSlash >= 0) {
      baseDir = normalized.slice(0, lastSlash)
    }
    const originalName = lastSlash >= 0 ? normalized.slice(lastSlash + 1) : normalized

    const isDirTarget = !!selectedFolderPath && selectedFolderPath === targetPath

    // 文件重命名时，如果用户未显式输入扩展名，则继承原扩展名
    let finalName = name
    if (!isDirTarget) {
      const originalDot = originalName.lastIndexOf('.')
      const originalHasExt = originalDot > 0 && originalDot < originalName.length - 1
      const originalExt = originalHasExt ? originalName.slice(originalDot) : ''

      const newDot = name.lastIndexOf('.')
      const userHasExt = newDot > 0 && newDot < name.length - 1

      if (!userHasExt && originalHasExt) {
        finalName = `${name}${originalExt}`
      }
    }

    const newPathNormalized = baseDir ? `${baseDir}/${finalName}` : finalName
    let newPath = newPathNormalized
    if (hasBackslash) {
      newPath = newPath.replace(/\//g, '\\')
    }

    if (newPath === targetPath) {
      setInlineRenamePath(null)
      return
    }

    const normalizedDir = isDirTarget ? normalized : null

    // 对目录：如果存在打开的子文件，暂不支持重命名，避免路径不一致
    if (isDirTarget && normalizedDir) {
      const hasOpenedUnderDir = tabs.some((t) => {
        if (!t.path) return false
        const tabNorm = t.path.replace(/\\/g, '/')
        return tabNorm === normalizedDir || tabNorm.startsWith(normalizedDir + '/')
      })
      if (hasOpenedUnderDir) {
        setStatusMessage(t('workspace.renameFolderWithOpenFilesNotSupported'))
        setInlineRenamePath(null)
        return
      }
    }

    void (async () => {
      const resp = await renameFsEntry(targetPath, newPath)
      if (!resp.ok) {
        setStatusMessage(resp.error.message)
        setInlineRenamePath(null)
        return
      }

      // 更新选中目录
      if (isDirTarget) {
        setSelectedFolderPath(newPath)
        setActiveWorkspaceDirectoryPath(newPath)
      }

      const normalizedNew = newPath.replace(/\\/g, '/')
      const parentRoot = sidebar.folderRoots.find((rootPath) => {
        const rootNorm = rootPath.replace(/\\/g, '/')
        return normalizedNew === rootNorm || normalizedNew.startsWith(rootNorm + '/')
      }) ?? null

      if (parentRoot) {
        await sidebar.refreshFolderTree(parentRoot)
      } else {
        // 独立文件：从列表中移除旧路径并添加新路径
        sidebar.removeStandaloneFile(targetPath)
        sidebar.addStandaloneFile(newPath)
      }

      // 如果是文件：更新所有对应标签的路径和标题
      if (!isDirTarget) {
        updateTabsPathByPath(targetPath, newPath)
        // 如果是当前活动标签对应的文件，同时同步 filePath
        if (activeTab?.path === targetPath) {
          setFilePath(newPath)
        }
      }

      setInlineRenamePath(null)
    })()
  }, [inlineRenamePath, selectedFolderPath, tabs, setStatusMessage, setSelectedFolderPath, sidebar, activeTab, updateTabsPathByPath, setFilePath])

  const handleToolbarRefreshCurrentFolder = useCallback(() => {
    const baseFolder = getCurrentFolderForNewFile()
    if (!baseFolder) return

    const normalizedBase = baseFolder.replace(/\\/g, '/')
    const root = sidebar.folderRoots.find((rootPath) => {
      const rootNorm = rootPath.replace(/\\/g, '/')
      return normalizedBase === rootNorm || normalizedBase.startsWith(rootNorm + '/')
    }) ?? sidebar.folderRoots[0]

    if (root) {
      void sidebar.refreshFolderTree(root)
    }
  }, [getCurrentFolderForNewFile, sidebar.folderRoots, sidebar])

  const moveUiRef = useRef({ tabs, getLatestPersistableMarkdown })
  moveUiRef.current = { tabs, getLatestPersistableMarkdown }
  const handleFileMove = useCallback(async (sourcePath: string, targetDirectory: string) => {
    setStatusMessage('正在移动文件并更新链接…')
    try {
      const outcome = await moveWorkspaceFile({ sourcePath, targetDirectory }, {
        files: tauriFileMovePort,
        operations: workspaceDocumentOperations,
        plan: planWithWorker,
        onProgress: progress => {
          const messages = {
            waiting: '正在等待前一次保存完成…',
            preparing: '正在读取要移动的文件…',
            analyzing: '正在调整此文件的图片和链接…',
            committing: '正在校验并提交文件移动…',
            applying: '正在同步标签页和文件列表…',
          }
          setStatusMessage(messages[progress.phase])
        },
        validateOpenDocuments: move => {
          for (const tab of moveUiRef.current.tabs) {
            if (!tab.path || !sameFilePath(tab.path, move.oldPath)) continue
            const value = tab.id === activeIdRef.current ? moveUiRef.current.getLatestPersistableMarkdown() : tab.content
            relocateMarkdown(value, tab.path, move, true)
          }
        },
        apply: outcome => {
          const currentTabs = moveUiRef.current.tabs
          const contentById = new Map<string, string>()
          const active = currentTabs.find(tab => tab.id === activeIdRef.current)
          for (const tab of currentTabs) {
            if (!tab.path || !sameFilePath(tab.path, outcome.oldPath)) continue
            const value = tab.id === activeIdRef.current ? moveUiRef.current.getLatestPersistableMarkdown() : tab.content
            contentById.set(tab.id, relocateMarkdown(value, tab.path, outcome))
          }
          flushSync(() => {
            if (active?.path && sameFilePath(active.path, outcome.oldPath) && !isPdfActiveRef.current) {
              clearSourceDocumentSync()
              clearPreviewSyncTimer()
              const content = contentById.get(active.id) ?? active.content
              const view = getActiveSourceView()
              if (editModeRef.current === 'source' && view) {
                relocateCodeMirrorDocument(view, active.path, outcome)
              } else if (editModeRef.current === 'wysiwyg' && wysiwygRelocationRef.current) {
                const wasDirty = wysiwygIsDirtyRef.current
                if (wysiwygEntryMarkdownRef.current !== null) {
                  wysiwygEntryMarkdownRef.current = relocateMarkdown(wysiwygEntryMarkdownRef.current, active.path, outcome)
                }
                wysiwygRelocationRef.current(outcome, extractFrontMatter(content).body)
                wysiwygIsDirtyRef.current = wasDirty
              }
              // Native editor updates notify normal input listeners. The move
              // supplies its own saved baseline and preview, so discard those
              // scheduled input snapshots before they can mark a clean tab dirty.
              clearSourceDocumentSync()
              clearPreviewSyncTimer()
              resetDirtyTracking()
              markdownRef.current = content
              editorMarkdownRef.current = content
              setMarkdown(content)
              setEditorMarkdown(content)
              skipNextPreviewThrottleRef.current = true
              commitPreviewValue(content)
            }
            for (const document of outcome.documents) {
              const oldPath = sameFilePath(document.path, outcome.newPath) ? outcome.oldPath : document.path
              const owner = currentTabs.find(tab => sameFilePath(tab.path, oldPath))
              relocatePersistedDocument(oldPath, document, owner ? contentById.get(owner.id) ?? owner.content : document.content)
            }
            applyMoveToTabs(outcome, contentById)
            sidebar.applyFileMove(outcome.oldPath, outcome.newPath)
            setSelectedFolderPath(null)
          })
          window.dispatchEvent(new CustomEvent('haomd:file-relocated', { detail: outcome }))
        },
      })
      const name = outcome.newPath.split(/[/\\]/).pop()
      setStatusMessage(outcome.reconciliationRequired ? `已移动为 ${name}，部分记录需要刷新` : `已移动为 ${name}`)
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : String(error))
    }
  }, [sidebar, applyMoveToTabs, clearSourceDocumentSync, clearPreviewSyncTimer, getActiveSourceView,
    commitPreviewValue, relocatePersistedDocument, resetDirtyTracking, setStatusMessage])

  const deleteSelectedEntries = useSidebarBatchDelete({
    confirm: entries => new Promise(resolve => {
      const dirty = getUnsavedTabs().filter(tab => tab.path && entries.some(entry => entryContainsPath(entry, tab.path!)))
      const paths = entries.slice(0, 8).map(entry => entry.path)
      if (entries.length > 8) paths.push(t('sidebar.moreEntries', { count: entries.length - 8 }))
      setConfirmDialog({
        title: t('sidebar.batchDeleteTitle', { count: entries.length }),
        message: [t('sidebar.batchDeleteMessage', { count: entries.length }), ...paths,
          dirty.length ? t('sidebar.batchDeleteUnsaved', { count: dirty.length }) : '',
        ].filter(Boolean).join('\n'),
        confirmText: t('workspace.delete'),
        onConfirm: () => { setConfirmDialog(null); resolve(true) },
        onCancel: () => { setConfirmDialog(null); resolve(false) },
      })
    }),
    remove: async entry => {
      const result = await deleteFsEntry(entry.path)
      if (!result.ok) throw new Error(result.error.message)
    },
    onDeleted: async entries => {
      const removed = (path: string) => entries.some(entry => entryContainsPath(entry, path))
      sidebar.applyEntriesDeleted(entries)
      for (const tab of tabs) if (tab.path && removed(tab.path)) closeTabWithAiSession(tab.id)
      if (selectedFolderPath && removed(selectedFolderPath)) setSelectedFolderPath(null)
      const roots = sidebar.folderRoots.filter(root => !removed(root) && entries.some(entry =>
        entryContainsPath({ path: root, kind: 'folder-root' }, entry.path)))
      await Promise.all(roots.map(root => sidebar.refreshFolderTree(root)))
    },
    report: result => setStatusMessage([
      t('sidebar.batchDeleteResult', { succeeded: result.succeeded.length, failed: result.failed.length }),
      batchFailureDetails(result),
    ].filter(Boolean).join('\n')),
    onError: error => setStatusMessage(error instanceof Error ? error.message : String(error)),
  })

  const fileClipboard = useSidebarClipboard({
    copyEntry: copyFsEntry,
    notify: setStatusMessage,
    onPasted: async (items, directory) => {
      sidebar.expandPath(directory)
      const roots = sidebar.folderRoots.filter(root => entryContainsPath({ path: root, kind: 'folder-root' }, directory))
      for (const { entry, value: rawPath } of items) {
        const path = rawPath.replace(/\\/g, '/').replace(/^\/\/\?\/UNC\//, '//').replace(/^\/\/\?\//, '')
        if (!isDirectoryEntry(entry)) sidebar.addFileToTree(path)
        if (roots.length === 0) {
          if (isDirectoryEntry(entry)) await sidebar.openFolderAsRoot(path)
          else sidebar.addStandaloneFile(path)
        }
      }
      await Promise.all(roots.map(root => sidebar.refreshFolderTree(root)))
    },
  })

  const handleSidebarContextAction = useCallback(async (payload: SidebarContextActionPayload) => {
    const { path, kind, action } = payload
    if (action === 'copy') {
      fileClipboard.copy(payload.targets ?? [payload])
    } else if (action === 'paste') {
      await fileClipboard.paste(payload)
    } else if (action === 'open') {
      await openFileFromSidebar(path)
    } else if (action === 'new-file' || action === 'new-folder') {
      if (kind !== 'tree-dir' && kind !== 'folder-root') return
      if (isCreatingTab) {
        setStatusMessage(t('workspace.creatingTabPleaseWait'))
        return
      }

      setSelectedFolderPath(path)
      setActiveWorkspaceDirectoryPath(path)
      sidebar.expandPath(path)
      if (action === 'new-file') {
        setInlineNewFolderDir(null)
        setInlineNewFileDir(path)
      } else {
        setInlineNewFileDir(null)
        setInlineNewFolderDir(path)
      }
    } else if (action === 'remove') {
      if (kind === 'standalone-file') sidebar.removeStandaloneFile(path)
      else sidebar.removeFolderRoot(path)
    } else if (action === 'delete') {
      await deleteSelectedEntries(payload.targets ?? [payload])
    } else if (action === 'open-terminal') {
      // 对文件：取所在目录；对文件夹：直接使用其自身路径
      const cwd = kind === 'standalone-file' || kind === 'tree-file'
        ? computeDirFromPath(path)
        : path

      const result = await openTerminalAt(cwd)
      if (!result.ok && result.message) {
        setStatusMessage(result.message)
      }
    } else if (action === 'open-in-file-manager') {
      const targetPath = kind === 'standalone-file' || kind === 'tree-file'
        ? computeDirFromPath(path)
        : path

      const result = await openInFileManager(targetPath)
      if (!result.ok && result.message) {
        setStatusMessage(result.message)
      }
    } else if (action === 'rename') {
      // 禁止重命名根目录，保持与键盘 Enter 行为一致
      if (kind === 'folder-root') {
        setStatusMessage(t('workspace.renameRootNotSupported'))
        return
      }

      // 行内新建文件/文件夹时不再触发重命名，避免交叉状态
      if (inlineNewFileDir || inlineNewFolderDir) {
        return
      }

      // 对目录：同步更新选中的目录路径，便于后续逻辑判断目录重命名
      if (kind === 'tree-dir') {
        setSelectedFolderPath(path)
        setActiveWorkspaceDirectoryPath(path)
      }

      setInlineRenamePath(path)
    }
  }, [
    fileClipboard,
    deleteSelectedEntries,
    openFileFromSidebar,
    sidebar,
    requestDeletePathWithConfirm,
    setStatusMessage,
    inlineNewFileDir,
    inlineNewFolderDir,
    setSelectedFolderPath,
    setInlineRenamePath,
    isCreatingTab,
    t,
    setActiveWorkspaceDirectoryPath,
  ])

  useEffect(() => {
    const unlisten = onOpenRecentFile(({ path, isFolder }) => {
      if (isFolder) {
        void sidebar.openFolderAsRoot(path)
      } else {
        void openRecentFileInNewTab(path)
      }
    })
    return () => unlisten()
  }, [openRecentFileInNewTab, sidebar])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeLeftPanel !== 'files') return

      const isRenameShortcut =
        e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey
      const isDeleteShortcut =
        (e.key === 'Delete' || e.key === 'Backspace') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey

      if (!isRenameShortcut && !isDeleteShortcut) return

      if (typeof document !== 'undefined') {
        const active = document.activeElement as HTMLElement | null
        const sidebarEl = document.querySelector('.sidebar') as HTMLElement | null
        if (!active || !sidebarEl || !sidebarEl.contains(active)) {
          return
        }

        const tagName = active.tagName
        if (
          tagName === 'INPUT'
          || tagName === 'TEXTAREA'
          || active.isContentEditable
        ) {
          return
        }
      }

      e.preventDefault()
      e.stopPropagation()

      if (isRenameShortcut) {
        startFsEntryInlineRename()
        return
      }

      requestDeleteSelectedFsEntry()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [activeLeftPanel, requestDeleteSelectedFsEntry, startFsEntryInlineRename])

  const isExportingHtmlRef = useRef(false)
  const isExportingWordRef = useRef(false)
  const activeTabPathRef = useRef<string | null>(null)

  // 同步 Ref 以保持回调函数稳定
  useEffect(() => {
    activeTabPathRef.current = activeTab?.path ?? null
  }, [activeTab?.path])

  const handleExportHtml = useCallback(async () => {
    // 防重入
    if (isExportingHtmlRef.current) {
      setStatusMessage(t('workspace.preparingExportPleaseWait'))
      return
    }

    isExportingHtmlRef.current = true
    try {
      // --- 关键优化：动态加载整个导出模块 ---
      // 这样生成的代码体积和运行时开销在不点击导出时为 0
      const { exportToHtml: dynamicExport } = await import('../modules/export/html')

      await dynamicExport({
        setStatusMessage,
        getCurrentMarkdown,
        getCurrentFileName,
        getFilePath: () => activeTabPathRef.current,
        t,
      })
    } catch (e) {
      console.error('[Export] 动态加载失败:', e)
      setStatusMessage(t('workspace.exportFeatureLoadFailed'))
    } finally {
      isExportingHtmlRef.current = false
    }
  }, [setStatusMessage, getCurrentMarkdown, getCurrentFileName])

  const handleExportWord = useCallback(async () => {
    if (isExportingWordRef.current) {
      setStatusMessage(t('workspace.preparingExportPleaseWait'))
      return
    }
    if (isPdfActive) {
      setStatusMessage(t('workspace.exportWordUnsupportedPdf'))
      return
    }

    isExportingWordRef.current = true
    try {
      const { exportToWord: dynamicWordExport } = await import('../modules/export/word')
      await dynamicWordExport({
        setStatusMessage,
        getCurrentMarkdown,
        getCurrentFileName: () =>
          activeImportedWordState?.kind === 'word-import'
            ? activeTab?.title ?? null
            : getCurrentFileName(),
        getFilePath: () => activeTabPathRef.current,
        confirmContinue: ({ title, message, confirmText, cancelText }) =>
          new Promise<boolean>((resolve) => {
            setConfirmDialog({
              title,
              message,
              confirmText,
              cancelText,
              onConfirm: () => {
                setConfirmDialog(null)
                resolve(true)
              },
              onCancel: () => {
                setConfirmDialog(null)
                resolve(false)
              },
            })
          }),
        t,
      })
    } catch (e) {
      console.error('[Export Word] 动态加载失败:', e)
      setStatusMessage(t('workspace.exportWordLoadFailed'))
    } finally {
      isExportingWordRef.current = false
    }
  }, [activeImportedWordState, activeTab?.title, isPdfActive, setStatusMessage, getCurrentMarkdown, getCurrentFileName, t])

  const openSearchWithSelection = useCallback(() => {
    const view = getActiveSourceView()
    const selection = view?.state?.selection?.main
    const nextSearchText =
      view && selection && !selection.empty
        ? view.state.sliceDoc(selection.from, selection.to)
        : editModeRef.current === 'wysiwyg'
          ? wysiwygSearchController?.getInitialSearchText() ?? ''
          : ''

    setSearchPrefillText(nextSearchText)
    setSearchPrefillVersion((prev) => prev + 1)
    setIsSearchOpen(true)
  }, [getActiveSourceView, wysiwygSearchController])

  const openInsertTableDialog = useCallback(() => {
    if (isPdfActive) {
      setStatusMessage(t('workspace.insertTableUnsupportedPdf'))
      return
    }
    setIsInsertTableDialogOpen(true)
  }, [isPdfActive, setStatusMessage, t])

  const openMathSymbolDialog = useCallback((categoryKey: string) => {
    setMathSymbolDialog({ open: true, categoryKey })
  }, [])

  const rememberRecentTextColor = useCallback((color: string) => {
    const normalized = normalizeTextColor(color)
    if (!normalized) return
    setRecentTextColors((prev) => {
      const next = [normalized, ...prev.filter((item) => item !== normalized)].slice(0, MAX_RECENT_TEXT_COLORS)
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(RECENT_TEXT_COLORS_STORAGE_KEY, JSON.stringify(next))
        }
      } catch {
        // ignore local persistence failures
      }
      return next
    })
  }, [])

  const openTextColorDialog = useCallback(() => {
    if (isPdfActive) {
      setStatusMessage(t('workspace.textColorUnsupportedPdf'))
      return
    }
    setIsTextColorDialogOpen(true)
  }, [isPdfActive, setStatusMessage, t])

  const rememberRecentBackgroundColor = useCallback((color: string) => {
    const normalized = normalizeTextColor(color)
    if (!normalized) return
    setRecentBackgroundColors((prev) => {
      const next = [normalized, ...prev.filter((item) => item !== normalized)].slice(0, MAX_RECENT_TEXT_COLORS)
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(RECENT_BACKGROUND_COLORS_STORAGE_KEY, JSON.stringify(next))
        }
      } catch {
        // ignore local persistence failures
      }
      return next
    })
  }, [])

  const openBackgroundColorDialog = useCallback(() => {
    if (isPdfActive) {
      setStatusMessage(t('workspace.backgroundColorUnsupportedPdf'))
      return
    }
    setIsBackgroundColorDialogOpen(true)
  }, [isPdfActive, setStatusMessage, t])

  const handleTextColorDialogConfirm = useCallback(async (color: string) => {
    const normalized = normalizeTextColor(color)
    if (!normalized) return
    await applyTextColor(normalized)
    rememberRecentTextColor(normalized)
    setStatusMessage(t('commands.formatTextColorApplied', { color: normalized }))
    setIsTextColorDialogOpen(false)
  }, [rememberRecentTextColor, setStatusMessage, t])

  const handleTextColorDialogClear = useCallback(async () => {
    await clearTextColor()
    setStatusMessage(t('commands.formatTextColorCleared'))
    setIsTextColorDialogOpen(false)
  }, [setStatusMessage, t])

  const handleBackgroundColorDialogConfirm = useCallback(async (color: string) => {
    const normalized = normalizeTextColor(color)
    if (!normalized) return
    await applyBackgroundColor(normalized)
    rememberRecentBackgroundColor(normalized)
    setStatusMessage(t('commands.formatBackgroundColorApplied', { color: normalized }))
    setIsBackgroundColorDialogOpen(false)
  }, [rememberRecentBackgroundColor, setStatusMessage, t])

  const handleBackgroundColorDialogClear = useCallback(async () => {
    await clearBackgroundColor()
    setStatusMessage(t('commands.formatBackgroundColorCleared'))
    setIsBackgroundColorDialogOpen(false)
  }, [setStatusMessage, t])

  const generateMarkdownTable = useCallback((rows: number, cols: number): string => {
    const safeRows = Math.max(1, rows)
    const safeCols = Math.max(1, cols)

    const headerCells = Array.from({ length: safeCols }, (_, i) => `Col ${i + 1}`)
    const header = `| ${headerCells.join(' | ')} |`

    const separatorCells = Array.from({ length: safeCols }, () => '---')
    const separator = `| ${separatorCells.join(' | ')} |`

    const bodyRow = `| ${Array.from({ length: safeCols }, () => '').join(' | ')} |`
    const body = Array.from({ length: safeRows }, () => bodyRow).join('\n')

    return `${header}\n${separator}\n${body}\n`
  }, [])

  const handleInsertTableConfirm = useCallback(
    async (rows: number, cols: number) => {
      setIsInsertTableDialogOpen(false)

      if (isPdfActive) {
        setStatusMessage(t('workspace.insertTableUnsupportedPdf'))
        return
      }

      if (editMode === 'wysiwyg') {
        wysiwygFormatActionsRef.current?.insertTable(rows, cols)
        return
      }

      const tableMarkdown = generateMarkdownTable(rows, cols)
      await insertMarkdownAtCursorBelow(tableMarkdown)
    },
    [editMode, generateMarkdownTable, insertMarkdownAtCursorBelow, isPdfActive, setStatusMessage, t],
  )

  const { dispatchAction } = useCommandSystem({
    layout, setLayout: setLayout as any, setWorkspaceLayout, setShowEditor, setShowPreview, setStatusMessage,
    aiChatMode, setAiChatMode, aiChatDockSide, setAiChatDockSide, aiChatOpen, aiChatOpenRef,
    editorZoom, setEditorZoom,
    isPdfActive,
    onPdfZoomIn: () => pdfZoomActionsRef.current?.zoomIn() ?? null,
    onPdfZoomOut: () => pdfZoomActionsRef.current?.zoomOut() ?? null,
    onPdfZoomReset: () => pdfZoomActionsRef.current?.zoomReset() ?? null,
    onPdfSelectTool: () => pdfShortcutActionsRef.current?.selectTool(),
    onPdfTranslateSelection: () => pdfShortcutActionsRef.current?.translateSelection(),
    onPdfActivateMarkupTool: (tool: 'highlight' | 'underline' | 'strikeout' | 'squiggly') => pdfShortcutActionsRef.current?.activateMarkupTool(tool),
    onPdfActivateShapeTool: (tool: 'square' | 'circle' | 'line' | 'arrow') => pdfShortcutActionsRef.current?.activateShapeTool(tool),
    onPdfActivateStampTool: () => pdfShortcutActionsRef.current?.activateStampTool(),
    onPdfActivateFreeTextTool: () => pdfShortcutActionsRef.current?.activateFreeTextTool(),
    onPdfAddNote: () => pdfShortcutActionsRef.current?.addNote(),
    onPdfAddDetachedNote: () => pdfShortcutActionsRef.current?.addDetachedNote(),
    onPdfDeleteSelected: () => pdfShortcutActionsRef.current?.deleteSelected(),
    onPdfSelectColorIndex: (index: number) => pdfShortcutActionsRef.current?.selectColorIndex(index),
    editMode, getEditMode: getCurrentEditMode, setEditMode: setEditModeWithFlush,
    confirmLoseChanges, hasUnsavedChanges, newDocument, setFilePath, applyOpenedContent,
    openFile, openFileInNewTab, importWordFile, openImportedWordDocument, save: saveWithPdfGuard, saveAs: saveAsWithPdfGuard, handleShowRecent: undefined, clearRecentAll,
    createTab, updateActiveMeta, openFolderInSidebar, toggleSidebarVisible, closeCurrentTab,
    toggleLeftPanel: onLeftPanelToggle,
    openLeftPanel: (panel: Exclude<LeftPanelId, null>) => {
      if (activeLeftPanel !== panel) onLeftPanelToggle(panel)
    },
    openSearch: openSearchWithSelection,
    openInsertTableDialog,
    openMathSymbolDialog,
    openTextColorDialog,
    openBackgroundColorDialog,
    insertWordTemplateFrontMatter: insertDefaultWordTemplateFrontMatter,
    openCalendarDialog: () => setCalendarDialogOpen(true),
    openAlarmDialog: () => setAlarmDialogOpen(true),
    openReminderToolDialog: () => setReminderToolDialogOpen(true),
    openMusicPlayerDialog: () => setMusicPlayerDialogOpen(true),
    openPomodoroDialog: pomodoro.openDialog,
    openAiChatDialog: (options: any) => openAiChatDialog(options as any),
    closeAiChatDialog,
    openGlobalMemoryDialog,
    openAboutDialog,
    openReleaseNotesDialog,
    openIssueReportDialog,
    getCurrentMarkdown, getCurrentFileName, getCurrentSelectionText, getCurrentFilePath,
    onRequestCloseCurrentTab: () => closeCurrentTabRef.current?.(),
    onRequestQuit: handleQuit, isTauriEnv,
    addStandaloneFile: sidebar.addStandaloneFile,
    openDocConversationsHistory: (docPath: string) => openDocHistoryDialog(docPath),
    refreshPdfRecent,
    hasOpenTabs: () => tabs.length > 0,
    exportHtml: handleExportHtml,
    exportWord: handleExportWord,
    openRecentDialog: () => setRecentDialogOpen(true),
    t,
  } as any)

  const aiChatCommandBridge = useMemo(
    () => ({
      runAppCommand: (id: string) => dispatchAction(id),
    }),
    [dispatchAction],
  )

  const handlePasteImage = useCallback(async (): Promise<boolean> => {
    const view = editorViewRef.current
    const isWysiwyg = editMode === 'wysiwyg' && !isPdfActive
    const active = typeof document !== 'undefined' ? document.activeElement : null
    const wysiwygFocused = Boolean(active?.closest('.wysiwyg-editor'))

    if (isWysiwyg && !wysiwygFocused) {
      console.warn('[WorkspaceShell] handlePasteImage: WYSIWYG is not focused')
      return false
    }
    if (!isWysiwyg && !view) {
      console.warn('[WorkspaceShell] handlePasteImage: no editor view')
      return false
    }

    if (typeof document !== 'undefined') {
      const contains = active
        ? (isWysiwyg ? wysiwygFocused : Boolean(view?.dom.contains(active)))
        : false
      console.log('[WorkspaceShell] handlePasteImage: active in editor =', contains)
      if (active && !contains) {
        return false
      }
    }

    if (isTransientFilePath(filePath)) {
      console.warn('[WorkspaceShell] handlePasteImage: no filePath, cannot determine images dir')
      setConfirmDialogRef.current({
        title: t('workspace.cannotInsertImageTitle'),
        message: t('workspace.cannotInsertImageMessage'),
        confirmText: t('workspace.ok'),
        onConfirm: () => setConfirmDialogRef.current(null),
      })
      return true
    }

    const cfg = loadDefaultImagePathStrategyConfig()
    const { targetDir, relDir } = resolveImageTarget(filePath, null, cfg)
    console.log('[WorkspaceShell] handlePasteImage: resolved targetDir=', targetDir, 'relDir=', relDir)

    const suggestedName = buildImageSuggestedName(filePath)
    console.log('[WorkspaceShell] handlePasteImage: suggestedName =', suggestedName)

    try {
      const fileName = await pasteClipboardImage(targetDir, suggestedName)
      console.log('[WorkspaceShell] handlePasteImage: pasted fileName =', fileName)

      const relPath = `${relDir}/${fileName}`

      if (isWysiwyg) {
        const inserted = wysiwygFormatActionsRef.current?.insertImage(relPath) ?? false
        if (!inserted) {
          setStatusMessage(t('workspace.pasteImageFailed', { message: '无法插入图片' }))
        }
        return inserted
      }

      if (!view) return false

      const snippet = `
![图片](${relPath})
`
      console.log('[WorkspaceShell] handlePasteImage: inserting snippet', snippet)

      const { state } = view
      const { from, to } = state.selection.main
      view.dispatch(state.update({
        changes: { from, to, insert: snippet },
        selection: { anchor: from + snippet.length },
        scrollIntoView: true,
      }))
      return true
    } catch (err) {
      console.error('[WorkspaceShell] handlePasteImage: paste failed', err)
      return false
    }
  }, [editMode, editorViewRef, filePath, isPdfActive, setStatusMessage, t])

  const handlePasteMatchStyle = useCallback(async (
    content: { html: string; text: string },
    expectedView: EditorView | null,
  ): Promise<boolean> => {
    const active = typeof document !== 'undefined' ? document.activeElement : null
    if (active?.closest('.wysiwyg-editor')) {
      const pasteHtml = wysiwygFormatActionsRef.current?.pasteHtml
      if (!pasteHtml) return false
      return pasteHtml(content)
    }

    const view = getActiveSourceView()
    if (!view || view !== expectedView || view.dom.isConnected === false) return false

    if (!active || !view.dom.contains(active)) return false

    const initialDoc = view.state.doc
    const { from, to } = view.state.selection.main
    let html = content.html
    let failedCount = 0

    const hasRemoteImages = html.trim() && hasRemoteImagesInHtml(html)
    if (hasRemoteImages && !isTransientFilePath(filePath)) {
      const cfg = loadDefaultImagePathStrategyConfig()
      const { targetDir, relDir } = resolveImageTarget(filePath, null, cfg)
      try {
        const localized = await localizeRemoteImagesInHtml(
          html,
          targetDir,
          relDir,
          buildImageSuggestedName(filePath),
        )
        html = localized.html
        failedCount = localized.failedCount
      } catch (error) {
        console.error('[WorkspaceShell] paste and match style image localization failed', error)
        setStatusMessage(t('workspace.pasteImageFailed', {
          message: error instanceof Error ? error.message : String(error),
        }))
      }
    } else if (hasRemoteImages && isTransientFilePath(filePath)) {
      setStatusMessage(t('commands.pasteMatchStyleNeedsSavedDoc'))
    }

    const markdown = htmlToMarkdown(html) || content.text
    if (!markdown) return false
    if (getActiveSourceView() !== view || !view.state.doc.eq(initialDoc)) {
      setStatusMessage(t('commands.pasteMatchStyleStale'))
      return false
    }

    view.dispatch(view.state.update({
      changes: { from, to, insert: markdown },
      selection: { anchor: from + markdown.length },
      userEvent: 'input.paste',
      scrollIntoView: true,
    }))
    view.focus()

    if (failedCount > 0) {
      setStatusMessage(t('workspace.remoteImageDownloadFailed', { count: failedCount }))
    }
    return true
  }, [filePath, getActiveSourceView, setStatusMessage, t])

  useNativePaste(editorViewRef, setStatusMessage, {
    tryPasteImage: handlePasteImage,
    pasteMatchStyle: handlePasteMatchStyle,
    onPasteMatchStyleUnavailable: () => {
      setStatusMessage(t('commands.pasteMatchStyleFailed'))
    },
  }, getActiveSourceView)

  // 监听剪贴板图片后台编码完成/失败事件（所有平台）
  useEffect(() => {
    const unlistenReady = onClipboardImageReady((payload) => {
      console.log('[WorkspaceShell] clipboard image ready:', payload.fileName)
    })
    const unlistenError = onClipboardImageSaveError((payload) => {
      console.error('[WorkspaceShell] clipboard image save error:', payload)
      setStatusMessage(
        t('workspace.pasteImageFailed', { message: payload.error || '编码失败' }),
      )
    })

    return () => {
      unlistenReady()
      unlistenError()
    }
  }, [setStatusMessage, t])

  // macOS/Linux：通过 native://paste_image 事件桥接图片粘贴
  useEffect(() => {
    console.log('[WorkspaceShell] image paste effect mounted')
    const unlisten = onNativePasteImage(async () => {
      if (!isWorkspaceMountedRef.current) return
      console.log('[WorkspaceShell] onNativePasteImage fired')
      const startedMode = editModeRef.current
      const startedIsPdfActive = isPdfActiveRef.current
      const startedTabId = activeIdRef.current
      const startedSourceEditorEpoch = sourceEditorEpochRef.current
      const isWysiwyg = startedMode === 'wysiwyg' && !startedIsPdfActive
      const view = getActiveSourceView()
      const active = typeof document !== 'undefined' ? document.activeElement : null
      const wysiwygFocused = Boolean(active?.closest('.wysiwyg-editor'))

      if (isWysiwyg && !wysiwygFocused) {
        console.warn('[WorkspaceShell] onNativePasteImage: WYSIWYG is not focused')
        return
      }
      if (!isWysiwyg && !view) {
        console.warn('[WorkspaceShell] onNativePasteImage: no editor view')
        return
      }

      // 仅当焦点在编辑器内部时才处理粘贴，避免与其他输入框冲突
      if (typeof document !== 'undefined') {
        const contains = active
          ? (isWysiwyg ? wysiwygFocused : Boolean(view?.dom.contains(active)))
          : false
        console.log('[WorkspaceShell] onNativePasteImage: active in editor =', contains)
        if (active && !contains) {
          return
        }
      }

      if (isTransientFilePath(filePath)) {
        console.warn('[WorkspaceShell] onNativePasteImage: no filePath, cannot determine images dir')
        setConfirmDialogRef.current({
          title: t('workspace.cannotInsertImageTitle'),
          message: t('workspace.cannotInsertImageMessage'),
          confirmText: t('workspace.ok'),
          onConfirm: () => setConfirmDialogRef.current(null),
        })
        return
      }

      const placeholder = '[正在粘贴图片...](...)'
      const placeholderFrom = view ? view.state.selection.main.from : null
      const replaceSourcePlaceholder = (replacement: string): boolean => {
        if (!view || placeholderFrom == null) return false
        const currentText = view.state.doc.toString()
        const exactIndex = currentText.indexOf(placeholder, placeholderFrom)
        if (exactIndex < 0) return false

        const { state } = view
        view.dispatch(state.update({
          changes: {
            from: exactIndex,
            to: exactIndex + placeholder.length,
            insert: replacement,
          },
          selection: { anchor: exactIndex + replacement.length },
          userEvent: 'input.paste',
          scrollIntoView: true,
        }))
        return true
      }

      if (!isWysiwyg && view) {
        const { state } = view
        const { from, to } = state.selection.main
        view.dispatch(state.update({
          changes: { from, to, insert: placeholder },
          selection: { anchor: from + placeholder.length },
          userEvent: 'input.paste',
          scrollIntoView: true,
        }))
      }

      const cfg = loadDefaultImagePathStrategyConfig()
      const { targetDir, relDir } = resolveImageTarget(filePath, null, cfg)
      console.log('[WorkspaceShell] onNativePasteImage: resolved targetDir=', targetDir, 'relDir=', relDir)

      const suggestedName = buildImageSuggestedName(filePath)
      console.log('[WorkspaceShell] onNativePasteImage: suggestedName =', suggestedName)

      try {
        const result = await invoke('save_clipboard_image_to_dir', {
          targetDir,
          suggestedName,
        }) as any
        console.log('[WorkspaceShell] onNativePasteImage: invoke result =', result)

        // 后端返回的是 ResultPayload<T>，形如 { Ok: { data: { file_name }, trace_id }, Err: { error } }
        const okPart = result && 'Ok' in result ? result.Ok : null
        if (!okPart) {
          console.error('[WorkspaceShell] onNativePasteImage: backend returned Err', result?.Err)
          replaceSourcePlaceholder('图片粘贴失败')
          setStatusMessage(result?.Err?.error?.message || t('workspace.pasteImageBackendError'))
          return
        }

        const fileName = okPart?.data?.file_name as string | undefined
        if (!fileName) {
          console.error('[WorkspaceShell] onNativePasteImage: missing file_name in Ok.data')
          replaceSourcePlaceholder('图片粘贴失败')
          setStatusMessage(t('workspace.pasteImageMissingFileName'))
          return
        }

        if (
          !isWorkspaceMountedRef.current ||
          activeIdRef.current !== startedTabId ||
          editModeRef.current !== startedMode ||
          isPdfActiveRef.current !== startedIsPdfActive
        ) {
          return
        }

        const relPath = `${relDir}/${fileName}`

        if (isWysiwyg) {
          const inserted = wysiwygFormatActionsRef.current?.insertImage(relPath) ?? false
          if (!inserted) {
            setStatusMessage(t('workspace.pasteImageFailed', { message: '无法插入图片' }))
          }
          return
        }

        if (sourceEditorEpochRef.current !== startedSourceEditorEpoch) return
        const currentView = getActiveSourceView()
        if (!currentView || currentView !== view) return

        const snippet = `![图片](${relPath})`
        console.log('[WorkspaceShell] onNativePasteImage: inserting snippet', snippet)

        if (!replaceSourcePlaceholder(snippet)) {
          setStatusMessage(t('workspace.pasteImageFailed', { message: '粘贴位置已被修改' }))
        }
      } catch (err) {
        console.error('[WorkspaceShell] onNativePasteImage: invoke failed', err)
        replaceSourcePlaceholder('图片粘贴失败')
        setStatusMessage(t('workspace.pasteImageFailed', { message: String(err) }))
      }
    })

    return () => {
      unlisten()
    }
  }, [editMode, filePath, getActiveSourceView, isPdfActive, setStatusMessage, t])

  const saveCursorPositionRef = useRef<((globalLine: number) => void) | null>(null)

  const handleCursorChange = useCallback((localLine: number) => {
    // 程序性滚动期间不更新 activeLine，避免触发大文档 effect 重算 chunk
    if (isProgrammaticScrollRef.current) return

    const globalLine = localToGlobal(localLine)
    activeLineRef.current = globalLine
    setActiveLine(globalLine)

    saveCursorPositionRef.current?.(globalLine)
  }, [localToGlobal, setActiveLine])

  const focusEditorOnGlobalLine = useCallback((globalLine: number, searchText?: string, columnStart?: number) => {
    const safeGlobal = globalLine > 0 ? globalLine : 1
    const result = focusOnGlobalLine(safeGlobal, searchText, columnStart)
    activeLineRef.current = safeGlobal
    setActiveLine(safeGlobal)
    setFocusRequest(result)
  }, [focusOnGlobalLine])

  // Cursor memory hook
  const {
    saveCursorPosition,
    restoreCursorForPath,
    handleEditorReady,
    markPendingRestore,
  } = useCursorMemory({
    activeId,
    tabs,
    isPdfActive,
    getCurrentFilePath,
    focusEditorOnGlobalLine,
  })
  restoreCursorRef.current = restoreCursorForPath
  saveCursorPositionRef.current = saveCursorPosition
  markPendingRestoreRef.current = markPendingRestore

  const handleSourceEditorReady = useCallback(() => {
    handleEditorReady()
    const pending = pendingSourceCursorRestoreRef.current
    if (pending && pending.tabId === activeIdRef.current) {
      pendingSourceCursorRestoreRef.current = null
      focusEditorOnGlobalLine(pending.globalLine, undefined, pending.columnStart)
    }
  }, [focusEditorOnGlobalLine, handleEditorReady])

  const handlePreviewLineClick = useCallback((line: number) => {
    focusEditorOnGlobalLine(line)
  }, [focusEditorOnGlobalLine])

  const handleOutlineSelect = useCallback((item: OutlineItem) => {
    if (isPdfActive && item.source === 'pdf' && typeof item.page === 'number') {
      setPdfOutlineRequestedPage({ page: item.page })
      return
    }
    setActiveOutlineId(item.id)
    if (effectiveLayout === 'preview-only') setLayout('preview-left')
    const wysiwygTarget = getWysiwygOutlineNavigationTarget(item)
    if (editModeRef.current === 'wysiwyg' && wysiwygTarget) {
      const didNavigate = wysiwygOutlineNavigatorRef.current?.(wysiwygTarget)
      if (didNavigate) return
    }
    const markdownTarget = getMarkdownOutlineFallbackTarget(item)
    if (markdownTarget) {
      focusEditorOnGlobalLine(markdownTarget.line, markdownTarget.searchText)
    }
  }, [effectiveLayout, focusEditorOnGlobalLine, isPdfActive, setLayout])

  const handleSearchResultOpen = useCallback(async (params: {
    path: string
    line: number
    columnStart: number
    searchText: string
    caseSensitive: boolean
    wholeWord: boolean
    regex: boolean
  }) => {
    const resp = await openFileFromSidebar(params.path)
    if (!resp?.ok) {
      setStatusMessage(t('searchPanel.openResultFailed'))
      return
    }
    setTransientSearchQuery({
      searchText: params.searchText,
      caseSensitive: params.caseSensitive,
      wholeWord: params.wholeWord,
      regex: params.regex,
    })
    focusEditorOnGlobalLine(params.line, params.searchText, params.columnStart)
  }, [focusEditorOnGlobalLine, openFileFromSidebar, setStatusMessage, t])

  const handleTabSaveAndClose = useCallback(async (id: string) => {
    const isActive = id === activeId
    const tab = tabs.find(t => t.id === id)
    if (!isActive) {
      setConfirmDialog({
        title: t('workspace.cannotSaveBackgroundTab'),
        message: t('workspace.closeAndDiscardChanges', { title: tab?.title ?? '' }),
        confirmText: t('workspace.discardAndClose'),
        onConfirm: () => { setConfirmDialog(null); closeTabWithAiSession(id); }
      })
    } else {
      handleCurrentTabClose()
    }
  }, [activeId, tabs, closeTabWithAiSession, handleCurrentTabClose, t])

  const handleCloseTabs = useCallback((ids: string[]) => {
    const targets = tabs.filter((tab) => ids.includes(tab.id))
    if (targets.length === 0) return
    const dirtyTabs = targets.filter((tab) => tab.dirty)
    const closeTargets = () => {
      for (const tab of targets) {
        aiChatSessionManager.deleteSession(tab.id)
        const imported = importedWordTabsRef.current[tab.id]
        if (imported) {
          void cleanupImportedWordTemp(imported.tempDir).catch((error) => console.warn('[word-import] cleanup temp failed on tab close', error))
        }
      }
      setImportedWordTabs((prev) => {
        const next = { ...prev }
        for (const tab of targets) delete next[tab.id]
        return next
      })
      closeTabs(targets.map((tab) => tab.id))
    }
    if (dirtyTabs.length === 0) {
      closeTargets()
      return
    }
    setConfirmDialog({
      title: t('workspace.discardAndClose'),
      message: `${t('workspace.closeAndDiscardChanges', { title: dirtyTabs.map((tab) => tab.title).join(', ') })}`,
      confirmText: t('workspace.discardAndClose'),
      onConfirm: () => { setConfirmDialog(null); closeTargets() },
    })
  }, [tabs, closeTabs, aiChatSessionManager, setConfirmDialog, t])

  const initialActionHandledRef = useRef(false)
  const handleRequestConfirmDeleteFileVirtualFolder = useCallback(({
    folder,
    onConfirm,
  }: {
    folder: { name: string }
    onConfirm: () => void
  }) => {
    setConfirmDialog({
      title: t('workspace.deleteVirtualFolderTitle'),
      message: t('workspace.deleteVirtualFolderMessage', { name: folder.name }),
      confirmText: t('workspace.delete'),
      cancelText: t('common.cancel'),
      onConfirm: () => {
        setConfirmDialog(null)
        onConfirm()
      },
    })
  }, [setConfirmDialog, t])

  useEffect(() => {
    if (!initialAction || initialActionHandledRef.current) return
    if (initialAction === 'new') createTab()
    else if (initialAction === 'open') void dispatchAction('open_file')
    else if (initialAction === 'open_folder') openFolderInSidebar()
    else if (initialAction === 'open_recent' && initialOpenRecentPath) {
      if (initialOpenRecentIsFolder) {
        void sidebar.openFolderAsRoot(initialOpenRecentPath)
      } else {
        void openRecentFileInNewTab(initialOpenRecentPath)
      }
    }
    initialActionHandledRef.current = true
    onInitialActionHandled?.()
  }, [
    initialAction,
    initialOpenRecentPath,
    initialOpenRecentIsFolder,
    createTab,
    dispatchAction,
    openFolderInSidebar,
    openRecentFileInNewTab,
    sidebar,
    onInitialActionHandled,
  ])

  const isSessionWorkspaceVisible = aiChatSessionKey.startsWith('session:') && activeLeftPanel === 'sessions'

  return (
    <AiChatCommandBridgeContext.Provider value={aiChatCommandBridge}>
      <>
        <div
          className={`workspace-region ${hasWorkspaceBackground ? 'has-workspace-background' : ''} ${workspaceBackgroundIncludesSidebar ? 'workspace-background-includes-sidebar' : ''} ${workspaceBackgroundFitClass}`.trim()}
          style={workspaceBackgroundIncludesSidebar ? workspaceBackgroundStyle : undefined}
          onScroll={preventContainerScroll}
        >
          {hasWorkspaceBackground && workspaceBackgroundIncludesSidebar ? (
            <>
              <img className="workspace-background" src={workspaceBackgroundUrl ?? ''} alt="" aria-hidden="true" />
              <div className="workspace-background-overlay" aria-hidden="true" />
            </>
          ) : null}
          <div className={`workspace-region-content ${activeLeftPanel === 'browser-documents' ? 'workspace-region-content-browser-documents' : ''}`}>
        {activeLeftPanel === 'files' && (
          <Sidebar
            standaloneFiles={sidebar.standaloneFiles} folderRoots={sidebar.folderRoots}
            treesByRoot={sidebar.treesByRoot} expanded={sidebar.expanded}
            onToggle={sidebar.toggleNode} onFileClick={openFileFromSidebar}
            onDirClick={handleDirClick}
            onClearDirectorySelection={handleClearDirectorySelection}
            onMoveFile={handleFileMove}
            canPaste={fileClipboard.canPaste}
            onContextAction={handleSidebarContextAction} activePath={selectedFolderPath ?? activeTab?.path?.replace(/\\/g, '/') ?? null}
            activeTabPath={activeTab?.path ?? null}
            panelWidth={sidebarWidth}
            highlightedPaths={sidebar.highlightedFiles}
            onFileVisited={sidebar.markFileVisited}
            onToolbarNewFileInCurrentFolder={handleToolbarNewFileInCurrentFolder}
            onToolbarNewFolderInCurrentFolder={handleToolbarNewFolderInCurrentFolder}
            onToolbarRefreshCurrentFolder={handleToolbarRefreshCurrentFolder}
            inlineNewFileDir={inlineNewFileDir}
            onInlineNewFileConfirm={handleInlineNewFileConfirm}
            onInlineNewFileCancel={handleInlineNewFileCancel}
            inlineNewFolderDir={inlineNewFolderDir}
            onInlineNewFolderConfirm={handleInlineNewFolderConfirm}
            onInlineNewFolderCancel={handleInlineNewFolderCancel}
            inlineRenamePath={inlineRenamePath}
            onInlineRenameConfirm={handleInlineRenameConfirm}
            onInlineRenameCancel={handleInlineRenameCancel}
            onRequestConfirmDeleteFileVirtualFolder={handleRequestConfirmDeleteFileVirtualFolder}
            onNotify={setStatusMessage}
          />
        )}
        {activeLeftPanel === 'search' && (
          <GlobalSearchPanel
            panelWidth={sidebarWidth}
            folderRoots={sidebar.folderRoots}
            standaloneFiles={sidebar.standaloneFiles}
            onOpenResult={handleSearchResultOpen}
            onStatusMessage={setStatusMessage}
          />
        )}
        {activeLeftPanel === 'outline' && (
          <OutlinePanel
            items={outlineItemsForPanel}
            activeId={outlineActiveId}
            onSelect={handleOutlineSelect}
            panelWidth={sidebarWidth}
            emptyTitle={outlineEmptyTitle}
            emptyHint={outlineEmptyHint}
          />
        )}
        {activeLeftPanel === 'pdf' && (
          <SidebarBackgroundShell as="div" className="pdf-panel" style={{ width: sidebarWidth }}>
            <div className="pdf-panel-header">
              <span>{t('pdf.title')}</span>
              <button
                type="button"
                className="pdf-folder-add-btn"
                title={t('workspace.newVirtualFolder')}
                onClick={() => handleCreatePdfFolder()}
              >
                +
              </button>
            </div>
            <div className="pdf-panel-content">
              {creatingPdfFolder && (
                <div className="pdf-folder-inline-create sidebar-virtual-folder-inline-create">
                  <input
                    type="text"
                    className="pdf-folder-inline-input sidebar-virtual-folder-inline-input"
                    placeholder={t('workspace.virtualFolderPlaceholder')}
                    autoFocus
                    value={creatingPdfFolderName}
                    onChange={(e) => handlePdfFolderInlineNameChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handlePdfFolderInlineConfirm()
                      } else if (e.key === 'Escape') {
                        e.preventDefault()
                        handlePdfFolderInlineCancel()
                      }
                    }}
                  />
                </div>
              )}
              {pdfRecentLoading && (
                <p style={{ color: 'var(--theme-text-muted)', padding: '12px', fontSize: '13px' }}>{t('pdf.loadingRecent')}</p>
              )}
              {!pdfRecentLoading && pdfRecentError && (
                <p style={{ color: 'var(--theme-accent-danger)', padding: '12px', fontSize: '13px' }}>{pdfRecentError}</p>
              )}
              {!pdfRecentLoading && !pdfRecentError && pdfRecent.length === 0 && (
                <p style={{ color: 'var(--theme-text-muted)', padding: '12px', fontSize: '13px' }}>
                  {t('pdf.noRecent')}
                </p>
              )}
              {!pdfRecentLoading && !pdfRecentError && pdfRecent.length > 0 && (
                <>
                  {/* 根列表：未分配虚拟文件夹的 PDF */}
                  {pdfRecent.filter((item) => !item.folderId).length > 0 && (
                    <ul className="pdf-recent-list">
                      {pdfRecent.filter((item) => !item.folderId).map((item) => {
                        const name = item.displayName || item.path.split(/[/\\]/).pop() || item.path
                        const isActive = activeTab?.path === item.path
                        return (
                          <li
                            key={item.path}
                            className={`pdf-recent-item ${isActive ? 'active' : ''}`}
                            onClick={() => { void openRecentFileInNewTab(item.path) }}
                            onContextMenu={(e) => {
                              e.preventDefault()
                              e.stopPropagation()
                              setPdfMenuState({
                                visible: true,
                                x: e.clientX,
                                y: e.clientY,
                                targetPath: item.path,
                              })
                            }}
                          >
                            <div className="pdf-recent-title">{name}</div>
                          </li>
                        )
                      })}
                    </ul>
                  )}

                  {/* 虚拟文件夹分组 */}
                  {pdfFolders.map((folder) => {
                    const items = pdfRecent.filter((item) => item.folderId === folder.id)
                    const isCollapsed = collapsedPdfFolders[folder.id] ?? false
                    const isRenaming = renamingPdfFolderId === folder.id
                    return (
                      <div key={folder.id} className="pdf-folder-section">
                        <div
                          className="pdf-folder-header"
                          onClick={() => {
                            if (!isRenaming) {
                              togglePdfFolderCollapse(folder.id)
                            }
                          }}
                        >
                          {isRenaming ? (
                            <input
                              className="pdf-folder-rename-input"
                              autoFocus
                              value={renamingPdfFolderName}
                              onChange={(e) => handlePdfFolderRenameChange(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  handlePdfFolderRenameConfirm()
                                } else if (e.key === 'Escape') {
                                  e.preventDefault()
                                  handlePdfFolderRenameCancel()
                                }
                              }}
                              onBlur={() => handlePdfFolderRenameCancel()}
                            />
                          ) : (
                            <>
                              <span className="pdf-folder-toggle-icon">{isCollapsed ? '▸' : '▾'}</span>
                              <span
                                className="pdf-folder-name"
                                onDoubleClick={(e) => {
                                  e.stopPropagation()
                                  startPdfFolderRename(folder)
                                }}
                              >
                                {folder.name}
                              </span>
                              <button
                                type="button"
                                className="pdf-folder-delete-btn"
                                title={t('sidebar.deleteVirtualFolder')}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleDeletePdfFolder(folder)
                                }}
                              >
                                x
                              </button>
                            </>
                          )}
                        </div>
                        {isCollapsed ? null : (
                          items.length === 0 ? (
                            <div className="pdf-folder-empty" style={{ padding: '4px 12px', fontSize: '12px', color: 'var(--theme-text-muted)' }}>
                              {t('workspace.pdfFolderEmpty')}
                            </div>
                          ) : (
                            <ul className="pdf-recent-list">
                              {items.map((item) => {
                                const name = item.displayName || item.path.split(/[/\\]/).pop() || item.path
                                const isActive = activeTab?.path === item.path
                                return (
                                  <li
                                    key={item.path}
                                    className={`pdf-recent-item ${isActive ? 'active' : ''}`}
                                    onClick={() => { void openRecentFileInNewTab(item.path) }}
                                    onContextMenu={(e) => {
                                      e.preventDefault()
                                      e.stopPropagation()
                                      setPdfMenuState({
                                        visible: true,
                                        x: e.clientX,
                                        y: e.clientY,
                                        targetPath: item.path,
                                      })
                                    }}
                                  >
                                    <div className="pdf-recent-title">{name}</div>
                                  </li>
                                )
                              })}
                            </ul>
                          )
                        )}
                      </div>
                    )
                  })}
                </>
              )}
              {pdfMenuState.visible && pdfMenuState.targetPath && (
                <FileContextMenu
                  x={pdfMenuState.x}
                  y={pdfMenuState.y}
                  onRequestClose={closePdfMenu}
                  items={[
                    {
                      id: 'open',
                      label: t('workspace.open'),
                      onClick: () => {
                        void openRecentFileInNewTab(pdfMenuState.targetPath!)
                        closePdfMenu()
                      },
                    },
                    {
                      id: 'move-to-folder-menu',
                      label: t('workspace.moveToVirtualFolder'),
                      onClick: () => {
                        const targetPath = pdfMenuState.targetPath!
                        const offsetX = 180
                        setPdfFolderMenuState({
                          visible: true,
                          x: pdfMenuState.x + offsetX,
                          y: pdfMenuState.y,
                          targetPath,
                        })
                        closePdfMenu()
                      },
                    },
                    {
                      id: 'open-in-file-manager',
                      label: t('workspace.openInFileManager'),
                      onClick: () => {
                        const dir = computeDirFromPath(pdfMenuState.targetPath!)
                        void (async () => {
                          const result = await openInFileManager(dir)
                          if (!result.ok && result.message) {
                            setStatusMessage(result.message)
                          }
                        })()
                        closePdfMenu()
                      },
                    },
                    {
                      id: 'remove-from-recent',
                      label: t('workspace.removeFromRecent'),
                      onClick: () => {
                        handleRemovePdfFromRecent(pdfMenuState.targetPath!)
                        closePdfMenu()
                      },
                    },
                  ]}
                />
              )}

              {pdfFolderMenuState.visible && pdfFolderMenuState.targetPath && (
                <FileContextMenu
                  x={pdfFolderMenuState.x}
                  y={pdfFolderMenuState.y}
                  onRequestClose={closePdfFolderMenu}
                  items={[
                    {
                      id: 'move-to-root',
                      label: t('workspace.moveToRootNoFolder'),
                      onClick: () => {
                        const targetPath = pdfFolderMenuState.targetPath!
                        movePdfToFolder(targetPath, null)
                        closePdfFolderMenu()
                      },
                    },
                    ...pdfFolders.map((folder) => ({
                      id: `move-to-folder-${folder.id}`,
                      label: folder.name,
                      onClick: () => {
                        const targetPath = pdfFolderMenuState.targetPath!
                        movePdfToFolder(targetPath, folder.id)
                        closePdfFolderMenu()
                      },
                    })),
                  ]}
                />
              )}
            </div>
          </SidebarBackgroundShell>
        )}
        {activeLeftPanel === 'sessions' && (
          <SessionsPanel
            panelWidth={sidebarWidth}
            activeSessionKey={aiChatSessionKey}
            onSelectSession={(key) => {
              setAiChatSessionKey(key as AiChatSessionKey)
            }}
          />
        )}
        {activeLeftPanel === 'notes' && (
          <NotesPanel
            panelWidth={sidebarWidth}
            onOpenFile={openFileFromSidebar}
          />
        )}
        {activeLeftPanel === 'skills' && <SkillsPanel panelWidth={sidebarWidth} />}
        {activeLeftPanel === 'workflows' && <WorkflowsPanel panelWidth={sidebarWidth} />}
        {activeLeftPanel === 'ima' && <ImaPanel panelWidth={sidebarWidth} onOpenDocument={handleOpenImaDocument} />}
        {activeLeftPanel === 'browser-documents' && !isTauriEnv() && <BrowserDocumentsWorkspace />}
        {(activeLeftPanel === 'files' || activeLeftPanel === 'search' || activeLeftPanel === 'outline' || activeLeftPanel === 'pdf' || activeLeftPanel === 'sessions' || activeLeftPanel === 'notes' || activeLeftPanel === 'skills' || activeLeftPanel === 'workflows' || activeLeftPanel === 'ima') && (
          <div className={`sidebar-resizer ${isSidebarResizing ? 'active' : ''}`} onMouseDown={handleSidebarResizeStart} />
        )}

        <div
          className={`workspace-column ${hasWorkspaceBackground && !workspaceBackgroundIncludesSidebar ? 'workspace-column-with-background' : ''} ${workspaceBackgroundFitClass}`.trim()}
          style={hasWorkspaceBackground && !workspaceBackgroundIncludesSidebar ? workspaceBackgroundStyle : undefined}
        >
          {hasWorkspaceBackground && !workspaceBackgroundIncludesSidebar ? (
            <>
              <img className="workspace-background" src={workspaceBackgroundUrl ?? ''} alt="" aria-hidden="true" />
              <div className="workspace-background-overlay" aria-hidden="true" />
            </>
          ) : null}
          <div className="workspace-column-content">
          {aiChatSessionKey.startsWith('session:') ? (
            <div
              style={{
                display: isSessionWorkspaceVisible ? undefined : 'none',
                position: 'absolute',
                inset: 0,
                zIndex: 2,
                height: '100%',
              }}
            >
            <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.4, fontSize: 13, height: '100%' }}>{t('workspace.loadingAiPane')}</div>}>
                <AiChatPaneLazy
                key={aiChatSessionKey}
                sessionKey={aiChatSessionKey}
                entryMode="chat"
                onClose={() => setAiChatSessionKey('global')}
                currentFilePath={aiChatFilePath}
                currentFolderPath={selectedFolderPath}
                currentDirectoryPath={getCurrentAiDirectoryPath()}
                docPathOverride={aiChatDocPathOverride}
                getCurrentMarkdown={getCurrentMarkdown}
                getCurrentFileName={getCurrentFileName}
                getCurrentFilePath={getCurrentFilePath}
                getCurrentFolderPath={() => selectedFolderPath}
                getCurrentDirectoryPath={getCurrentAiDirectoryPath}
                getCurrentWorkspaceRoot={getCurrentWorkspaceRoot}
                onDocumentSaved={handleAiDocumentSaved}
                onRemoveBlankLinesCurrentDocument={removeBlankLinesFromCurrentDocument}
                onConfirmDeleteCurrentDocument={handleAiDeleteCurrentDocument}
                onConfirmDeleteCurrentFolder={handleAiDeleteCurrentFolder}
                onConfirmDeleteWorkspaceEntry={handleAiDeleteWorkspaceEntry}
                onRenameCurrentDocument={handleAiRenameCurrentDocument}
                onRenameWorkspaceEntry={handleAiRenameWorkspaceEntry}
                onCreateDirectoryUnderSelection={handleAiCreateDirectoryUnderSelection}
                onCreateDirectoryInWorkspace={handleAiCreateDirectoryInWorkspace}
                setStatusMessage={setStatusMessage}
                t={t}
                sourceTabId={null}
                onInputFocusChange={setIsAiChatInputFocused}
                onSessionStateChange={handleAiChatSessionStateChange}
                onRegisterSessionImporter={registerCurrentSessionImporter}
                fullPage
              />
            </Suspense>
            </div>
          ) : null}
          <div
            className="workspace-document-view"
            style={isSessionWorkspaceVisible
              ? { position: 'absolute', inset: 0, visibility: 'hidden', pointerEvents: 'none' }
              : { position: 'relative', flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}
            aria-hidden={isSessionWorkspaceVisible}
          >
          {tabs.length === 0 ? (
            <Welcome
              onNewFile={() => createTab()}
              onOpenFile={() => void dispatchAction('open_file')}
            />
          ) : (
            <>
              {effectiveLayout === 'preview-only' && !isImaDocumentActive && (
                <TabBar
                  tabs={tabs}
                  activeId={activeId}
                  onTabClick={handleTabBarClick}
                  onTabClose={closeTabWithAiSession}
                  onCloseTabs={handleCloseTabs}
                  onRequestSaveAndClose={handleTabSaveAndClose}
                />
              )}
              <main className={`workspace ${dragging ? 'dragging' : ''}`} onScroll={preventContainerScroll} style={{ gridTemplateColumns: outerGridTemplateColumns }}>
                {effectiveAiChatMode === 'docked' && aiChatOpen && aiChatState && (
                  <>
                    {aiChatDockSide === 'left' && (
                      <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.4, fontSize: 13, height: '100%' }}>{t('workspace.loadingAiPane')}</div>}>
                        <AiChatPaneLazy
                          sessionKey={aiChatSessionKey}
                          entryMode={aiChatState.entryMode}
                          initialContext={aiChatState.initialContext}
                          onClose={closeAiChatDialog}
                          currentFilePath={aiChatFilePath}
                          currentFolderPath={selectedFolderPath}
                          currentDirectoryPath={getCurrentAiDirectoryPath()}
                          docPathOverride={aiChatDocPathOverride}
                          getCurrentMarkdown={getCurrentMarkdown}
                          getCurrentFileName={getCurrentFileName}
                          getCurrentFilePath={getCurrentFilePath}
                          getCurrentFolderPath={() => selectedFolderPath}
                          getCurrentDirectoryPath={getCurrentAiDirectoryPath}
                          getCurrentWorkspaceRoot={getCurrentWorkspaceRoot}
                          onDocumentSaved={handleAiDocumentSaved}
                          onRemoveBlankLinesCurrentDocument={removeBlankLinesFromCurrentDocument}
                          onConfirmDeleteCurrentDocument={handleAiDeleteCurrentDocument}
                          onConfirmDeleteCurrentFolder={handleAiDeleteCurrentFolder}
                          onConfirmDeleteWorkspaceEntry={handleAiDeleteWorkspaceEntry}
                          onRenameCurrentDocument={handleAiRenameCurrentDocument}
                          onRenameWorkspaceEntry={handleAiRenameWorkspaceEntry}
                          onCreateDirectoryUnderSelection={handleAiCreateDirectoryUnderSelection}
                          onCreateDirectoryInWorkspace={handleAiCreateDirectoryInWorkspace}
                          setStatusMessage={setStatusMessage}
                          t={t}
                          sourceTabId={activeTab?.id ?? null}
                          onInputFocusChange={setIsAiChatInputFocused}
                        />
                      </Suspense>
                    )}
                    <div className="divider-hotzone vertical" style={{ position: 'absolute', left: aiChatDockSide === 'left' ? aiChatWidth : `calc(100% - ${aiChatWidth}px)`, height: '100%', zIndex: 100, cursor: 'col-resize' }} onMouseDown={handleAiChatResizeStart}>
                      <div className="divider-rail"><span className="divider-handle" /></div>
                    </div>
                  </>
                )}
                <section className="pane-group editor-preview-group" style={{ gridTemplateColumns: isImaDocumentActive ? workspaceContentGridTemplate : (editMode === 'wysiwyg' && !isPdfActive) || isPdfActive ? '1fr' : gridTemplateColumns }} ref={workspaceRef}>
                  {isPdfActive ? (
                    <section className="pane preview" style={{ gridColumn: '1 / -1', gridRow: '1 / 2' }}>
                      <Suspense fallback={<LoadingFallback className="preview-loading-fallback" label={t('workspace.loadingPreview')} />}>
                        <TabBar
                          tabs={tabs}
                          activeId={activeId}
                          onTabClick={handleTabBarClick}
                          onTabClose={closeTabWithAiSession}
                          onCloseTabs={handleCloseTabs}
                          onRequestSaveAndClose={handleTabSaveAndClose}
                        />
                        {activeTab?.path && (
                          <PdfViewerLazy
                            filePath={activeTab.path}
                            isSuspended={shouldSuspendPdfViewer}
                            onRegisterSelectionGetter={handlePdfRegisterSelectionGetter}
                            onCurrentPageChange={setPdfCurrentPage}
                            onRegisterZoomActions={handlePdfRegisterZoomActions}
                            onRegisterShortcutActions={handlePdfRegisterShortcutActions}
                            onOutlineItemsChange={setPdfOutlineItems}
                            onOutlineLoadingChange={setPdfOutlineLoading}
                            requestedOutlinePage={pdfOutlineRequestedPage?.page ?? null}
                            onRequestedOutlinePageHandled={handlePdfRequestedOutlinePageHandled}
                          />
                        )}
                      </Suspense>
                    </section>
                  ) : editMode === 'wysiwyg' && !isPdfActive && !isImaDocumentActive ? (
                    /* WYSIWYG 所见即所得模式 */
                    <section
                      className="pane editor-pane"
                      style={{ gridColumn: '1/-1', display: showEditor ? undefined : 'none' }}
                      onFocusCapture={(event) => {
                        if (event.target instanceof HTMLElement && event.target.closest('.wysiwyg-editor')) {
                          restoreActiveFileSelection()
                        }
                      }}
                    >
                      <Suspense fallback={<LoadingFallback className="editor-loading-fallback" label={t('workspace.loadingEditor')} />}>
                        <TabBar
                          tabs={tabs}
                          activeId={activeId}
                          onTabClick={handleTabBarClick}
                          onTabClose={closeTabWithAiSession}
                          onCloseTabs={handleCloseTabs}
                          onRequestSaveAndClose={handleTabSaveAndClose}
                        />
                        {isSearchOpen && (
                          <SearchBar
                            controller={wysiwygSearchController}
                            prefillText={searchPrefillText}
                            prefillVersion={searchPrefillVersion}
                            onClose={() => setIsSearchOpen(false)}
                          />
                        )}
                        <WysiwygPaneLazy
                          key={activeId ?? 'wysiwyg-empty'}
                          value={wysiwygBodyMarkdown}
                          frontMatterBlock={wysiwygFrontMatterBlock}
                          docKey={activeId ?? null}
                          focusAtEndRequest={wysiwygFocusRequest}
                          editorZoom={editorZoom}
                          skipUnmountFlushRef={skipWysiwygUnmountFlushRef}
                          onChange={(val) => {
                            if (!activeId) return
                            handleWysiwygChange(activeId, val)
                          }}
                          onSelectionGetterReady={(getter) => {
                            wysiwygSelectionGetterRef.current = getter
                          }}
                          onMarkdownGetterReady={(getter) => {
                            wysiwygMarkdownGetterRef.current = getter
                          }}
                          onBlankLineActionReady={(action) => {
                            wysiwygBlankLineActionRef.current = action
                          }}
                          onSaveSnapshotReady={(getter) => {
                            wysiwygSaveSnapshotRef.current = getter
                          }}
                          onSearchControllerReady={handleWysiwygSearchControllerReady}
                          onOutlineNavigatorReady={(navigator) => {
                            wysiwygOutlineNavigatorRef.current = navigator
                          }}
                          onOutlineItemsChange={handleWysiwygOutlineItemsChange}
                          outlineEnabled={isOutlinePanelVisible}
                          onFormatActionsReady={(actions) => {
                            wysiwygFormatActionsRef.current = actions
                          }}
                          onRelocationReady={handleWysiwygRelocationReady}
                          onFlushReady={(flush) => {
                            wysiwygFlushRef.current = flush
                          }}
                          onDirty={() => { wysiwygIsDirtyRef.current = true; markDirty(); markActiveTabDirty() }}
                          onPasteError={setStatusMessage}
                          filePath={filePath}
                          effectiveLayout="preview-only"
                        />
                      </Suspense>
                    </section>
                  ) : (
                    /* 源码编辑模式（原有逻辑） */
                    <>
                  <section
                    className={`pane ${workspaceContentLayout === 'preview-only' ? '' : 'editor-pane'}`}
                    onFocusCapture={(event) => {
                      if (event.target instanceof HTMLElement && event.target.closest('.cm-editor')) {
                        restoreActiveFileSelection()
                      }
                    }}
                    style={
                      (!showEditor && !isImaDocumentActive) || workspaceContentLayout === 'preview-only'
                        ? { display: 'none' }
                        : effectiveLayout === 'preview-left'
                          ? { gridColumn: '2/3' }
                          : effectiveLayout === 'preview-right'
                            ? { gridColumn: '1/2' }
                            : { gridColumn: '1/-1' }
                    }
                  >
                    <Suspense fallback={<LoadingFallback className="editor-loading-fallback" label={t('workspace.loadingEditor')} />}>
                      {workspaceContentLayout !== 'preview-only' && (
                        <TabBar
                          tabs={tabs}
                          activeId={activeId}
                          onTabClick={handleTabBarClick}
                          onTabClose={closeTabWithAiSession}
                          onCloseTabs={handleCloseTabs}
                          onRequestSaveAndClose={handleTabSaveAndClose}
                        />
                      )}
                      {isSearchOpen && (
                        <SearchBar
                          controller={sourceSearchController}
                          prefillText={searchPrefillText}
                          prefillVersion={searchPrefillVersion}
                          onClose={() => setIsSearchOpen(false)}
                        />
                      )}
                      <EditorPaneLazy
                        markdown={editorContent}
                        documentKey={activeId}
                        preserveLocalDocument={!isPdfActive}
                        readOnly={isImaDocumentActive}
                        onChange={isPdfActive ? handleEditorChange : undefined}
                        onDocumentChange={handleSourceEditorDocumentChange}
                        onCursorChange={handleCursorChange}
                        showPreview={showPreview}
                        setShowPreview={setShowPreview}
                        editorViewRef={editorViewRef}
                        onFoldRegionsChange={setFoldRegions}
                        focusRequest={focusRequest}
                        onFocusHandled={() => setFocusRequest(null)}
                        onProgrammaticScrollStart={() => { isProgrammaticScrollRef.current = true }}
                        onProgrammaticScrollEnd={() => { isProgrammaticScrollRef.current = false }}
                        editorZoom={editorZoom}
                        onEditorReady={handleSourceEditorReady}
                        onEditorViewChange={handleSourceEditorViewChange}
                        transientSearchQuery={transientSearchQuery}
                      />
                    </Suspense>
                  </section>

                  <PreviewErrorBoundary>
                    <Suspense fallback={<LoadingFallback className="preview-loading-fallback" label={t('workspace.loadingPreview')} />}>
                      <PreviewPaneLazy
                        previewStore={previewStore}
                        documentKey={activeId}
                        activeLine={previewActiveLine}
                        previewWidth={workspacePreviewWidth}
                        effectiveLayout={workspaceContentLayout}
                        visible={showPreview || isImaDocumentActive}
                        loading={isPreviewLoading}
                        loadingLabel={t('workspace.loadingPreview')}
                        filePath={isImaDocumentActive ? null : filePath}
                        imaNoteId={activeTab?.source?.kind === 'ima-note' ? activeTab.source.noteId : activeTab?.source?.kind === 'ima-knowledge-note' ? activeTab.source.mediaId : null}
                        foldRegions={foldRegions}
                        onPreviewLineClick={handlePreviewLineClick}
                        onSelectionChange={setPreviewSelectionText}
                        onSelectionGetterReady={handlePreviewSelectionGetterReady}
                      />
                    </Suspense>
                  </PreviewErrorBoundary>
                    </>
                  )}

                  {!isImaDocumentActive && !isPdfActive && showEditor && showPreview && editMode !== 'wysiwyg' && (effectiveLayout === 'preview-left' || effectiveLayout === 'preview-right') && (
                    <div className={`divider-hotzone editor-preview-divider ${dragging ? 'active' : ''}`} style={{ left: effectiveLayout === 'preview-left' ? `${workspacePreviewWidth}%` : `${100 - workspacePreviewWidth}%` }} onMouseDown={startDragging}>
                      <div className="divider-rail"><span className="divider-handle" /></div>
                    </div>
                  )}
                </section>
                {effectiveAiChatMode === 'docked' && aiChatOpen && aiChatState && aiChatDockSide === 'right' && (
                  <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.4, fontSize: 13, height: '100%' }}>{t('workspace.loadingAiPane')}</div>}>
                      <AiChatPaneLazy
                        sessionKey={aiChatSessionKey}
                        entryMode={aiChatState.entryMode}
                        initialContext={aiChatState.initialContext}
                        onClose={closeAiChatDialog}
                        currentFilePath={aiChatFilePath}
                        currentFolderPath={selectedFolderPath}
                        currentDirectoryPath={getCurrentAiDirectoryPath()}
                        docPathOverride={aiChatDocPathOverride}
                        getCurrentMarkdown={getCurrentMarkdown}
                        getCurrentFileName={getCurrentFileName}
                        getCurrentFilePath={getCurrentFilePath}
                        getCurrentFolderPath={() => selectedFolderPath}
                        getCurrentDirectoryPath={getCurrentAiDirectoryPath}
                        getCurrentWorkspaceRoot={getCurrentWorkspaceRoot}
                        onDocumentSaved={handleAiDocumentSaved}
                        onRemoveBlankLinesCurrentDocument={removeBlankLinesFromCurrentDocument}
                        onConfirmDeleteCurrentDocument={handleAiDeleteCurrentDocument}
                        onConfirmDeleteCurrentFolder={handleAiDeleteCurrentFolder}
                        onConfirmDeleteWorkspaceEntry={handleAiDeleteWorkspaceEntry}
                        onRenameCurrentDocument={handleAiRenameCurrentDocument}
                        onRenameWorkspaceEntry={handleAiRenameWorkspaceEntry}
                        onCreateDirectoryUnderSelection={handleAiCreateDirectoryUnderSelection}
                        onCreateDirectoryInWorkspace={handleAiCreateDirectoryInWorkspace}
                        setStatusMessage={setStatusMessage}
                        t={t}
                        sourceTabId={activeTab?.id ?? null}
                        onInputFocusChange={setIsAiChatInputFocused}
                      />
                  </Suspense>
                )}
              </main>
            </>
          )}
          </div>
          </div>
        </div>
          </div>
        </div>

        {conflictError && (
          <ConflictModal
            error={conflictError}
            onRetrySave={async () => {
              await guardedSaveRef.current?.()
            }}
            onCancel={() => setConflictError(null)}
          />
        )}
        {confirmDialog && <ConfirmDialog title={confirmDialog.title} message={confirmDialog.message} confirmText={confirmDialog.confirmText} cancelText={confirmDialog.cancelText} extraText={confirmDialog.extraText} variant={confirmDialog.variant} onConfirm={confirmDialog.onConfirm} onExtra={confirmDialog.onExtra} onCancel={confirmDialog.onCancel ?? (() => setConfirmDialog(null))} />}
        {quitConfirmDialog && <ConfirmDialog title={quitConfirmDialog.unsavedCount === 1 ? t('workspace.saveChangesTitle') : t('workspace.saveFilesTitle', { count: quitConfirmDialog.unsavedCount })} message={t('workspace.saveChangesMessage')} confirmText={t('workspace.saveAll')} cancelText={t('common.cancel')} extraText={t('workspace.dontSave')} variant="stacked" onConfirm={quitConfirmDialog.onSaveAll} onExtra={quitConfirmDialog.onQuitWithoutSaving} onCancel={() => setQuitConfirmDialog(null)} />}

        <InsertTableDialog
          open={isInsertTableDialogOpen}
          onConfirm={handleInsertTableConfirm}
          onCancel={() => setIsInsertTableDialogOpen(false)}
        />

        <MathSymbolDialog
          open={mathSymbolDialog.open}
          categoryKey={mathSymbolDialog.categoryKey}
          onClose={() => setMathSymbolDialog({ open: false, categoryKey: mathSymbolDialog.categoryKey })}
        />

        <CalendarDialog
          open={calendarDialogOpen}
          onClose={() => setCalendarDialogOpen(false)}
        />

        <AlarmDialog
          open={alarmDialogOpen}
          onClose={() => setAlarmDialogOpen(false)}
        />

        <AlarmRingDialog
          open={alarmScheduler.activeAlarm !== null}
          alarm={alarmScheduler.activeAlarm}
          onStop={alarmScheduler.dismissAlarm}
          onSnooze={alarmScheduler.snoozeAlarm}
        />

        <ReminderToolDialog
          open={reminderToolDialogOpen}
          onClose={() => setReminderToolDialogOpen(false)}
        />

        <MusicPlayerDialog
          open={musicPlayerDialogOpen}
          onClose={() => setMusicPlayerDialogOpen(false)}
        />

        <PomodoroDialog
          open={pomodoro.dialogOpen}
          controller={pomodoro}
          onClose={pomodoro.closeDialog}
        />

        <TextColorDialog
          open={isTextColorDialogOpen}
          recentColors={recentTextColors}
          onConfirm={(color) => { void handleTextColorDialogConfirm(color) }}
          onClear={() => { void handleTextColorDialogClear() }}
          onCancel={() => setIsTextColorDialogOpen(false)}
        />
        <TextColorDialog
          open={isBackgroundColorDialogOpen}
          mode="background"
          presets={BACKGROUND_COLOR_PRESETS}
          recentColors={recentBackgroundColors}
          onConfirm={(color) => { void handleBackgroundColorDialogConfirm(color) }}
          onClear={() => { void handleBackgroundColorDialogClear() }}
          onCancel={() => setIsBackgroundColorDialogOpen(false)}
        />

        {effectiveAiChatMode === 'floating' && aiChatOpen && aiChatState?.open && (
          <Suspense fallback={null}>
            <AiChatDialogLazy
              open={aiChatOpen}
              entryMode={aiChatState.entryMode}
              initialContext={aiChatState.initialContext}
              onClose={closeAiChatDialog}
              currentFilePath={aiChatFilePath}
              currentFolderPath={selectedFolderPath}
              currentDirectoryPath={getCurrentAiDirectoryPath()}
              docPathOverride={aiChatDocPathOverride}
              getCurrentMarkdown={getCurrentMarkdown}
              getCurrentFileName={getCurrentFileName}
              getCurrentFilePath={getCurrentFilePath}
              getCurrentFolderPath={() => selectedFolderPath}
              getCurrentDirectoryPath={getCurrentAiDirectoryPath}
              getCurrentWorkspaceRoot={getCurrentWorkspaceRoot}
              onDocumentSaved={handleAiDocumentSaved}
              onRemoveBlankLinesCurrentDocument={removeBlankLinesFromCurrentDocument}
              onConfirmDeleteCurrentDocument={handleAiDeleteCurrentDocument}
              onConfirmDeleteCurrentFolder={handleAiDeleteCurrentFolder}
              onConfirmDeleteWorkspaceEntry={handleAiDeleteWorkspaceEntry}
              onRenameCurrentDocument={handleAiRenameCurrentDocument}
              onRenameWorkspaceEntry={handleAiRenameWorkspaceEntry}
              onCreateDirectoryUnderSelection={handleAiCreateDirectoryUnderSelection}
              onCreateDirectoryInWorkspace={handleAiCreateDirectoryInWorkspace}
              setStatusMessage={setStatusMessage}
              t={t}
              onInputFocusChange={setIsAiChatInputFocused}
              tabId={aiChatState.tabId}
            />
          </Suspense>
        )}

        {recentDialogOpen && (
          <Suspense fallback={null}>
            <RecentFilesDialogLazy
              open={recentDialogOpen}
              onClose={() => setRecentDialogOpen(false)}
              onOpenFile={(path: string) => {
                void openRecentFileInNewTab(path)
                setRecentDialogOpen(false)
              }}
            />
          </Suspense>
        )}

        {docHistoryState.open && docHistoryState.docPath && (
          <Suspense fallback={null}>
            <DocConversationHistoryDialogLazy
              open={docHistoryState.open}
              docPath={docHistoryState.docPath}
              currentSessionKey={aiChatSessionKey.startsWith('session:') ? aiChatSessionKey : null}
              currentSessionState={currentAiChatSessionState}
              onImportCurrentSession={importCurrentSession}
              onClose={closeDocHistoryDialog}
            />
          </Suspense>
        )}

        {globalMemoryState.open && (
          <Suspense fallback={null}>
            <GlobalMemoryDialogLazy
              open={globalMemoryState.open}
              initialTab={globalMemoryState.initialTab}
              onClose={closeGlobalMemoryDialog}
            />
          </Suspense>
        )}

        <AboutDialog open={aboutOpen} onClose={closeAboutDialog} />
        <ReleaseNotesDialog open={releaseNotesOpen} onClose={closeReleaseNotesDialog} />
        <IssueReportDialog open={issueReportOpen} onClose={closeIssueReportDialog} />
      </>
    </AiChatCommandBridgeContext.Provider>
  )
}

export default WorkspaceShell

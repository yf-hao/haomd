import { memo, useCallback, useEffect, useState } from 'react'
import { SidebarBackgroundShell } from './SidebarBackgroundShell'
import { useI18n } from '../modules/i18n/I18nContext'
import type { EditorTabSource } from '../types/tabs'
import {
  createImaNote,
  getImaKnowledgePreview,
  getImaNoteContent,
  listImaKnowledge,
  listImaKnowledgeBases,
  listImaNotes,
  type ImaKnowledgeBase,
  type ImaKnowledgeEntry,
  type ImaKnowledgeFolder,
  type ImaNote,
} from '../modules/ima/imaService'

type Props = {
  panelWidth?: number
  onOpenDocument: (document: { source: EditorTabSource; title: string; content: string }) => void
}
type ImaTab = 'notes' | 'knowledge'
type KnowledgeCategory = 'personal' | 'shared' | 'subscribed'

function getKnowledgeCategory(base: ImaKnowledgeBase): KnowledgeCategory {
  const type = `${base.baseType} ${base.roleType}`.toLowerCase()
  if (type.includes('订阅') || type.includes('subscribed') || type.includes('subscription')) return 'subscribed'
  if (type.includes('共享') || type.includes('shared')) return 'shared'
  return 'personal'
}

function appendUnique<T>(current: T[], next: T[], getId: (item: T) => string): T[] {
  const seen = new Set(current.map(getId))
  return [...current, ...next.filter((item) => {
    const id = getId(item)
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })]
}

export const ImaPanel = memo(function ImaPanel({ panelWidth, onOpenDocument }: Props) {
  const { t } = useI18n()
  const [activeTab, setActiveTab] = useState<ImaTab>('notes')
  const [notes, setNotes] = useState<ImaNote[]>([])
  const [selectedNote, setSelectedNote] = useState<ImaNote | null>(null)
  const [knowledgeBases, setKnowledgeBases] = useState<ImaKnowledgeBase[]>([])
  const [selectedBase, setSelectedBase] = useState<ImaKnowledgeBase | null>(null)
  const [knowledgeCategory, setKnowledgeCategory] = useState<KnowledgeCategory>('personal')
  const [knowledgeEntries, setKnowledgeEntries] = useState<ImaKnowledgeEntry[]>([])
  const [folders, setFolders] = useState<ImaKnowledgeFolder[]>([])
  const [currentPath, setCurrentPath] = useState<ImaKnowledgeFolder[]>([])
  const [selectedEntry, setSelectedEntry] = useState<ImaKnowledgeEntry | null>(null)
  const [knowledgeContent, setKnowledgeContent] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [nextCursor, setNextCursor] = useState<string | undefined>()
  const [hasMore, setHasMore] = useState(false)
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [draft, setDraft] = useState('')
  const style = panelWidth ? { width: panelWidth } : undefined

  const refreshNotes = useCallback(async (append = false, cursor?: string) => {
    setLoading(true)
    setError('')
    try {
      const page = await listImaNotes(cursor)
      setNotes((current) => append ? appendUnique(current, page.notes, (note) => note.noteId) : page.notes)
      setNextCursor(page.nextCursor || undefined)
      setHasMore(!page.isEnd && !!page.nextCursor)
    } catch (err) {
      setError(String(err))
      if (!append) setNotes([])
    } finally {
      setLoading(false)
    }
  }, [])

  const refreshKnowledgeBases = useCallback(async (cursor?: string) => {
    setLoading(true)
    setError('')
    try {
      const page = await listImaKnowledgeBases(cursor)
      setKnowledgeBases((current) => cursor
        ? appendUnique(current, page.knowledgeBases, (base) => base.kbId)
        : page.knowledgeBases)
      setNextCursor(page.nextCursor || undefined)
      setHasMore(!page.isEnd && !!page.nextCursor)
    } catch (err) {
      setError(String(err))
      setKnowledgeBases([])
    } finally {
      setLoading(false)
    }
  }, [])

  const refreshKnowledge = useCallback(async (
    base: ImaKnowledgeBase,
    folderId?: string,
    append = false,
    cursor?: string,
  ) => {
    setLoading(true)
    setError('')
    try {
      const page = await listImaKnowledge(base.kbId, folderId, cursor)
      setKnowledgeEntries((current) => append ? appendUnique(current, page.entries, (entry) => entry.mediaId) : page.entries)
      setFolders(page.folders)
      setCurrentPath(page.currentPath)
      setNextCursor(page.nextCursor || undefined)
      setHasMore(!page.isEnd && !!page.nextCursor)
    } catch (err) {
      setError(String(err))
      if (!append) {
        setKnowledgeEntries([])
        setFolders([])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refreshNotes() }, [refreshNotes])
  useEffect(() => {
    if (activeTab === 'knowledge' && !selectedBase) void refreshKnowledgeBases()
  }, [activeTab, selectedBase, refreshKnowledgeBases])

  const handleTabChange = useCallback((tab: ImaTab) => {
    setActiveTab(tab)
    setError('')
    setSearch('')
    setSelectedNote(null)
    setSelectedEntry(null)
    setCreating(false)
    if (tab === 'knowledge') {
      setSelectedBase(null)
      setKnowledgeEntries([])
      setFolders([])
    }
  }, [])

  const handleOpenNote = useCallback(async (note: ImaNote) => {
    setSelectedNote(note)
    setBusy(true)
    setError('')
    try {
      const content = await getImaNoteContent(note.noteId)
      onOpenDocument({ source: { kind: 'ima-note', noteId: note.noteId }, title: note.title || t('ima.untitled'), content })
    }
    catch (err) { setError(String(err)) }
    finally { setBusy(false) }
  }, [onOpenDocument, t])

  const handleOpenBase = useCallback(async (base: ImaKnowledgeBase) => {
    setSelectedBase(base)
    setSelectedEntry(null)
    setKnowledgeContent('')
    setSearch('')
    await refreshKnowledge(base)
  }, [refreshKnowledge])

  const handleOpenFolder = useCallback(async (folder: ImaKnowledgeFolder) => {
    if (!selectedBase) return
    setSelectedEntry(null)
    setKnowledgeContent('')
    await refreshKnowledge(selectedBase, folder.folderId)
  }, [refreshKnowledge, selectedBase])

  const handleOpenKnowledgeEntry = useCallback(async (entry: ImaKnowledgeEntry) => {
    setSelectedEntry(entry)
    setBusy(true)
    setError('')
    try { setKnowledgeContent(await getImaKnowledgePreview(entry.mediaId)) }
    catch (err) { setError(String(err)); setKnowledgeContent('') }
    finally { setBusy(false) }
  }, [])

  const handleCreateNote = useCallback(async () => {
    if (!title.trim()) return
    setBusy(true)
    setError('')
    try {
      await createImaNote(title, draft)
      setTitle('')
      setDraft('')
      setCreating(false)
      await refreshNotes()
    } catch (err) { setError(String(err)) }
    finally { setBusy(false) }
  }, [title, draft, refreshNotes])

  const handleRefresh = useCallback(() => {
    if (activeTab === 'notes') {
      void refreshNotes()
    } else if (selectedBase) {
      const currentFolderId = currentPath.length > 1 ? currentPath[currentPath.length - 1].folderId : undefined
      void refreshKnowledge(selectedBase, currentFolderId)
    } else {
      void refreshKnowledgeBases()
    }
  }, [activeTab, currentPath, refreshKnowledge, refreshKnowledgeBases, refreshNotes, selectedBase])

  const handleLoadMore = useCallback(() => {
    if (!hasMore || !nextCursor) return
    if (activeTab === 'notes') {
      void refreshNotes(true, nextCursor)
    } else if (selectedBase) {
      const folderId = currentPath.length > 1 ? currentPath[currentPath.length - 1].folderId : undefined
      void refreshKnowledge(selectedBase, folderId, true, nextCursor)
    } else {
      void refreshKnowledgeBases(nextCursor)
    }
  }, [activeTab, currentPath, hasMore, nextCursor, refreshKnowledge, refreshKnowledgeBases, refreshNotes, selectedBase])

  const visibleNotes = notes.filter((note) => `${note.title} ${note.summary}`.toLowerCase().includes(search.trim().toLowerCase()))
  const visibleBases = knowledgeBases.filter((base) => getKnowledgeCategory(base) === knowledgeCategory && `${base.kbName} ${base.description}`.toLowerCase().includes(search.trim().toLowerCase()))
  const knowledgeCategoryCounts = {
    personal: knowledgeBases.filter((base) => getKnowledgeCategory(base) === 'personal').length,
    shared: knowledgeBases.filter((base) => getKnowledgeCategory(base) === 'shared').length,
    subscribed: knowledgeBases.filter((base) => getKnowledgeCategory(base) === 'subscribed').length,
  }
  const visibleEntries = knowledgeEntries.filter((entry) => entry.title.toLowerCase().includes(search.trim().toLowerCase()))
  const visibleFolders = folders.filter((folder) => folder.name.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <SidebarBackgroundShell className="notes-panel ima-panel" style={style}>
      <div className="notes-panel-header">
        <span>{t('ima.title')}</span>
        <div className="notes-panel-actions">
          <button type="button" className="notes-action-btn" title={t('ima.refresh')} onClick={handleRefresh} disabled={loading}>↻</button>
          {activeTab === 'notes' && <button type="button" className="notes-action-btn" title={t('ima.create')} onClick={() => { setCreating((value) => !value); setSelectedNote(null) }}>+</button>}
        </div>
      </div>
      <div className="ima-tabs" role="tablist" aria-label={t('ima.tabsLabel')}>
        <button type="button" role="tab" aria-selected={activeTab === 'notes'} className={activeTab === 'notes' ? 'active' : ''} onClick={() => handleTabChange('notes')}>{t('ima.notesTab')}</button>
        <button type="button" role="tab" aria-selected={activeTab === 'knowledge'} className={activeTab === 'knowledge' ? 'active' : ''} onClick={() => handleTabChange('knowledge')}>{t('ima.knowledgeTab')}</button>
      </div>
      <div className="notes-panel-content">
        {selectedBase && activeTab === 'knowledge' && (
          <div className="ima-knowledge-location">
            <button type="button" className="notes-action-btn" onClick={() => { setSelectedBase(null); setKnowledgeEntries([]); setFolders([]); setSelectedEntry(null); setError('') }}>‹ {t('ima.allKnowledgeBases')}</button>
            <strong>{selectedBase.kbName}</strong>
            {currentPath.length > 1 && currentPath.slice(1).map((folder, index) => (
              <button key={folder.folderId} type="button" className="notes-action-btn" onClick={() => void refreshKnowledge(selectedBase, folder.folderId)}>
                {index === 0 ? ' / ' : ' › '}{folder.name}
              </button>
            ))}
          </div>
        )}
        {activeTab === 'knowledge' && !selectedBase && (
          <div className="ima-category-tabs" role="tablist" aria-label={t('ima.knowledgeCategories')}>
            {(['personal', 'shared', 'subscribed'] as const).map((category) => (
              <button key={category} type="button" role="tab" aria-selected={knowledgeCategory === category} className={knowledgeCategory === category ? 'active' : ''} onClick={() => setKnowledgeCategory(category)}>
                {t(`ima.${category}KnowledgeBases`)} <span>{knowledgeCategoryCounts[category]}</span>
              </button>
            ))}
          </div>
        )}
        <input className="field-input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={activeTab === 'notes' ? t('ima.search') : t('ima.searchKnowledge')} />

        {activeTab === 'notes' && creating && (
          <div className="ima-create-form">
            <input className="field-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('ima.titlePlaceholder')} maxLength={500} />
            <textarea className="field-textarea" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={t('ima.contentPlaceholder')} rows={5} />
            <button type="button" className="notes-action-btn" onClick={() => void handleCreateNote()} disabled={busy || !title.trim()}>{t('ima.create')}</button>
          </div>
        )}

        {error && <p className="notes-panel-empty notes-panel-error">{error}</p>}
        {loading && (activeTab === 'notes' ? notes.length === 0 : selectedBase ? knowledgeEntries.length === 0 : knowledgeBases.length === 0) && <p className="notes-panel-empty">{t('ima.loading')}</p>}

        {activeTab === 'notes' && !loading && visibleNotes.length === 0 && !error && <p className="notes-panel-empty">{t('ima.empty')}</p>}
        {activeTab === 'notes' && (
          <ul className="notes-list ima-note-list">
            {visibleNotes.map((note) => (
              <li key={note.noteId}>
                <div className={`notes-item ${selectedNote?.noteId === note.noteId ? 'active' : ''}`} onClick={() => void handleOpenNote(note)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter') void handleOpenNote(note) }}>
                  <div className="notes-item-info">
                    <span className="notes-item-title">{note.title || t('ima.untitled')}</span>
                    {note.summary && <span className="notes-item-meta">{note.summary}</span>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {activeTab === 'notes' && hasMore && <button type="button" className="notes-action-btn" disabled={loading} onClick={handleLoadMore}>{t('ima.loadMore')}</button>}
        {activeTab === 'knowledge' && !selectedBase && !loading && visibleBases.length === 0 && !error && <p className="notes-panel-empty">{t('ima.noKnowledgeBases')}</p>}
        {activeTab === 'knowledge' && !selectedBase && (
          <ul className="notes-list ima-note-list">
            {visibleBases.map((base) => (
              <li key={base.kbId}>
                <div className="notes-item" onClick={() => void handleOpenBase(base)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter') void handleOpenBase(base) }}>
                  <div className="notes-item-info">
                    <span className="notes-item-title">{base.kbName}</span>
                    {base.description && <span className="notes-item-meta">{base.description}</span>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {activeTab === 'knowledge' && selectedBase && !loading && visibleFolders.length === 0 && visibleEntries.length === 0 && !error && <p className="notes-panel-empty">{t('ima.emptyKnowledge')}</p>}
        {activeTab === 'knowledge' && selectedBase && (
          <ul className="notes-list ima-note-list">
            {visibleFolders.map((folder) => (
              <li key={folder.folderId}>
                <div className="notes-item" onClick={() => void handleOpenFolder(folder)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter') void handleOpenFolder(folder) }}>
                  <div className="notes-item-info"><span className="notes-item-title">📁 {folder.name}</span></div>
                </div>
              </li>
            ))}
            {visibleEntries.map((entry) => (
              <li key={entry.mediaId}>
                <div className={`notes-item ${selectedEntry?.mediaId === entry.mediaId ? 'active' : ''}`} onClick={() => void handleOpenKnowledgeEntry(entry)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter') void handleOpenKnowledgeEntry(entry) }}>
                  <div className="notes-item-info">
                    <span className="notes-item-title">📄 {entry.title || t('ima.untitled')}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {activeTab === 'knowledge' && selectedBase && selectedEntry && (
          <section className="ima-note-preview">
            <h3>{selectedEntry.title}</h3>
            {busy ? <p>{t('ima.loading')}</p> : <pre>{knowledgeContent}</pre>}
          </section>
        )}
        {activeTab === 'knowledge' && hasMore && <button type="button" className="notes-action-btn" disabled={loading} onClick={handleLoadMore}>{t('ima.loadMore')}</button>}

      </div>
    </SidebarBackgroundShell>
  )
})

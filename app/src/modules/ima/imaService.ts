import { invoke } from '@tauri-apps/api/core'
import type { BackendResult } from '../platform/backendTypes'

export type ImaNote = {
  noteId: string
  title: string
  summary: string
}

export type ImaNotePage = {
  notes: ImaNote[]
  nextCursor?: string | null
  isEnd: boolean
}

export type ImaKnowledgeBase = {
  kbId: string
  kbName: string
  description: string
  baseType: string
  roleType: string
}

export type ImaKnowledgeEntry = {
  mediaId: string
  title: string
  mediaType: number
}

export type ImaKnowledgeFolder = {
  folderId: string
  name: string
  parentFolderId: string
}

export type ImaKnowledgePage = {
  knowledgeBases: ImaKnowledgeBase[]
  entries: ImaKnowledgeEntry[]
  folders: ImaKnowledgeFolder[]
  currentPath: ImaKnowledgeFolder[]
  nextCursor?: string | null
  isEnd: boolean
}

function unwrap<T>(response: BackendResult<T>): T {
  if ('Ok' in response) return response.Ok.data
  throw new Error(response.Err.error.message)
}

export async function listImaNotes(cursor?: string): Promise<ImaNotePage> {
  return unwrap(await invoke<BackendResult<ImaNotePage>>('ima_list_notes', { cursor: cursor ?? null }))
}

export async function getImaNoteContent(noteId: string): Promise<string> {
  return unwrap(await invoke<BackendResult<{ content: string }>>('ima_get_note_content', { noteId })).content
}

export async function createImaNote(title: string, content: string): Promise<string> {
  return unwrap(await invoke<BackendResult<string>>('ima_create_note', { title, content }))
}

export async function listImaKnowledgeBases(cursor?: string): Promise<ImaKnowledgePage> {
  return unwrap(await invoke<BackendResult<ImaKnowledgePage>>('ima_list_knowledge_bases', { cursor: cursor ?? null }))
}

export async function listImaKnowledge(
  knowledgeBaseId: string,
  folderId?: string,
  cursor?: string,
): Promise<ImaKnowledgePage> {
  return unwrap(await invoke<BackendResult<ImaKnowledgePage>>('ima_list_knowledge', {
    knowledgeBaseId,
    folderId: folderId ?? null,
    cursor: cursor ?? null,
  }))
}

export async function getImaKnowledgePreview(mediaId: string): Promise<string> {
  return unwrap(await invoke<BackendResult<{ content: string }>>('ima_get_knowledge_preview', { mediaId })).content
}

export type EditorTabSource =
  | { kind: 'ima-note'; noteId: string }
  | { kind: 'ima-knowledge-note'; mediaId: string }

export type EditorTab = {
  id: string
  title: string
  path: string
  content: string
  dirty: boolean
  source?: EditorTabSource
}

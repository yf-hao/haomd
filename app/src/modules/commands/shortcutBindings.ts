export type ShortcutBinding = {
  action: string
  matches: (event: KeyboardEvent, key: string) => boolean
  requireEditorContext?: boolean
}

function matchesAltDigit(event: KeyboardEvent, key: string, digit: number): boolean {
  if (!event.altKey || event.shiftKey) return false

  return (
    event.code === `Digit${digit}` ||
    event.code === `Numpad${digit}` ||
    key === String(digit)
  )
}

function matchesAltShiftDigit(event: KeyboardEvent, key: string, digit: number): boolean {
  if (!event.altKey || !event.shiftKey) return false

  return (
    event.code === `Digit${digit}` ||
    event.code === `Numpad${digit}` ||
    key === String(digit)
  )
}

function matchesPhysicalKey(event: KeyboardEvent, key: string, code: string): boolean {
  return event.code === code || key === code.replace('Key', '').toLowerCase()
}

export const PDF_SHORTCUT_BINDINGS: readonly ShortcutBinding[] = [
  { action: 'pdf_tool_select', matches: (_event, key) => key === 'v' },
  { action: 'pdf_translate_selection', matches: (_event, key) => key === 'g' },
  { action: 'pdf_tool_highlight', matches: (_event, key) => key === 'h' },
  { action: 'pdf_tool_underline', matches: (_event, key) => key === 'u' },
  { action: 'pdf_tool_strikeout', matches: (_event, key) => key === 'j' },
  { action: 'pdf_tool_squiggly', matches: (_event, key) => key === 'q' },
  { action: 'pdf_tool_square', matches: (_event, key) => key === 'r' },
  { action: 'pdf_tool_circle', matches: (_event, key) => key === 'o' },
  { action: 'pdf_tool_line', matches: (_event, key) => key === 'l' },
  { action: 'pdf_tool_arrow', matches: (_event, key) => key === 'a' },
  { action: 'pdf_tool_stamp', matches: (_event, key) => key === 't' },
  { action: 'pdf_tool_free_text', matches: (_event, key) => key === 'f' },
  { action: 'pdf_add_note', matches: (event, key) => key === 'n' && !event.shiftKey },
  { action: 'pdf_add_detached_note', matches: (event, key) => key === 'n' && event.shiftKey },
  { action: 'pdf_delete_selected', matches: (_event, key) => key === 'delete' || key === 'backspace' },
  { action: 'pdf_color_1', matches: (event, key) => key === '1' && !event.shiftKey },
  { action: 'pdf_color_2', matches: (event, key) => key === '2' && !event.shiftKey },
  { action: 'pdf_color_3', matches: (event, key) => key === '3' && !event.shiftKey },
  { action: 'pdf_color_4', matches: (event, key) => key === '4' && !event.shiftKey },
  { action: 'pdf_color_5', matches: (event, key) => key === '5' && !event.shiftKey },
  { action: 'pdf_color_6', matches: (event, key) => key === '6' && !event.shiftKey },
  { action: 'pdf_color_7', matches: (event, key) => key === '7' && !event.shiftKey },
  { action: 'pdf_color_8', matches: (event, key) => key === '8' && !event.shiftKey },
  { action: 'pdf_color_9', matches: (event, key) => key === '9' && !event.shiftKey },
] as const

export const PANEL_SHORTCUT_BINDINGS: readonly ShortcutBinding[] = [
  { action: 'toggle_panel_files', matches: (event) => event.shiftKey && !event.altKey && event.code === 'F1' },
  { action: 'toggle_panel_search', matches: (event) => event.shiftKey && !event.altKey && event.code === 'F2' },
  { action: 'toggle_panel_outline', matches: (event) => event.shiftKey && !event.altKey && event.code === 'F3' },
  { action: 'toggle_panel_pdf', matches: (event) => event.shiftKey && !event.altKey && event.code === 'F4' },
  { action: 'toggle_panel_sessions', matches: (event) => event.shiftKey && !event.altKey && event.code === 'F5' },
  { action: 'toggle_panel_notes', matches: (event) => event.shiftKey && !event.altKey && event.code === 'F6' },
  { action: 'toggle_panel_skills', matches: (event) => event.shiftKey && !event.altKey && event.code === 'F7' },
  { action: 'toggle_panel_workflows', matches: (event) => event.shiftKey && !event.altKey && event.code === 'F8' },
] as const

function matchesLayoutDirection(event: KeyboardEvent, code: string): boolean {
  return event.shiftKey && !event.altKey && event.code === code
}

export const LAYOUT_SHORTCUT_BINDINGS: readonly ShortcutBinding[] = [
  {
    action: 'layout_preview_left',
    matches: (event) => matchesLayoutDirection(event, 'KeyH'),
  },
  {
    action: 'layout_preview_right',
    matches: (event) => matchesLayoutDirection(event, 'KeyL'),
  },
  {
    action: 'layout_editor_only',
    matches: (event) => matchesLayoutDirection(event, 'KeyK'),
  },
  {
    action: 'layout_preview_only',
    matches: (event) => matchesLayoutDirection(event, 'KeyJ'),
  },
] as const

export const AI_CHAT_DOCK_SHORTCUT_BINDINGS: readonly ShortcutBinding[] = [
  {
    action: 'view_ai_chat_floating',
    matches: (event) => event.shiftKey && !event.altKey && event.code === 'KeyF',
  },
  {
    action: 'view_ai_chat_dock_left',
    matches: (event) => event.shiftKey && !event.altKey && event.code === 'BracketLeft',
  },
  {
    action: 'view_ai_chat_dock_right',
    matches: (event) => event.shiftKey && !event.altKey && event.code === 'BracketRight',
  },
] as const

export const FORMAT_SHORTCUT_BINDINGS: readonly ShortcutBinding[] = [
  {
    action: 'format_heading_paragraph',
    matches: (event, key) => key === '0' && !event.shiftKey && !event.altKey,
    requireEditorContext: true,
  },
  {
    action: 'format_heading_1',
    matches: (event, key) => key === '1' && !event.shiftKey && !event.altKey,
    requireEditorContext: true,
  },
  {
    action: 'format_heading_2',
    matches: (event, key) => key === '2' && !event.shiftKey && !event.altKey,
    requireEditorContext: true,
  },
  {
    action: 'format_heading_3',
    matches: (event, key) => key === '3' && !event.shiftKey && !event.altKey,
    requireEditorContext: true,
  },
  {
    action: 'format_heading_4',
    matches: (event, key) => key === '4' && !event.shiftKey && !event.altKey,
    requireEditorContext: true,
  },
  {
    action: 'format_heading_5',
    matches: (event, key) => key === '5' && !event.shiftKey && !event.altKey,
    requireEditorContext: true,
  },
  {
    action: 'format_heading_6',
    matches: (event, key) => key === '6' && !event.shiftKey && !event.altKey,
    requireEditorContext: true,
  },
  {
    action: 'format_emphasize_selection',
    matches: (event, key) => key === 'b' && !event.shiftKey && !event.altKey,
    requireEditorContext: true,
  },
  {
    action: 'format_insert_table',
    matches: (event, key) => key === 't' && !event.shiftKey && !event.altKey,
    requireEditorContext: true,
  },
  {
    action: 'format_insert_code_block',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyC') && event.shiftKey && !event.altKey,
    requireEditorContext: true,
  },
  {
    action: 'format_insert_front_matter',
    matches: (event, key) => key === 'f' && event.altKey && !event.shiftKey,
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_cycle',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyC') && event.altKey && !event.shiftKey,
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_custom',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyC') && event.altKey && event.shiftKey,
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_clear',
    matches: (event, key) => matchesAltDigit(event, key, 0),
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_red',
    matches: (event, key) => matchesAltDigit(event, key, 1),
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_orange',
    matches: (event, key) => matchesAltDigit(event, key, 2),
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_yellow',
    matches: (event, key) => matchesAltDigit(event, key, 3),
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_green',
    matches: (event, key) => matchesAltDigit(event, key, 4),
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_cyan',
    matches: (event, key) => matchesAltDigit(event, key, 5),
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_blue',
    matches: (event, key) => matchesAltDigit(event, key, 6),
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_purple',
    matches: (event, key) => matchesAltDigit(event, key, 7),
    requireEditorContext: true,
  },
  {
    action: 'format_background_color_custom',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyB') && event.altKey && event.shiftKey,
    requireEditorContext: true,
  },
  {
    action: 'format_background_color_clear',
    matches: (event, key) => matchesAltShiftDigit(event, key, 0),
    requireEditorContext: true,
  },
  {
    action: 'format_background_color_red',
    matches: (event, key) => matchesAltShiftDigit(event, key, 1),
    requireEditorContext: true,
  },
  {
    action: 'format_background_color_orange',
    matches: (event, key) => matchesAltShiftDigit(event, key, 2),
    requireEditorContext: true,
  },
  {
    action: 'format_background_color_yellow',
    matches: (event, key) => matchesAltShiftDigit(event, key, 3),
    requireEditorContext: true,
  },
  {
    action: 'format_background_color_green',
    matches: (event, key) => matchesAltShiftDigit(event, key, 4),
    requireEditorContext: true,
  },
  {
    action: 'format_background_color_cyan',
    matches: (event, key) => matchesAltShiftDigit(event, key, 5),
    requireEditorContext: true,
  },
  {
    action: 'format_background_color_blue',
    matches: (event, key) => matchesAltShiftDigit(event, key, 6),
    requireEditorContext: true,
  },
  {
    action: 'format_background_color_purple',
    matches: (event, key) => matchesAltShiftDigit(event, key, 7),
    requireEditorContext: true,
  },
] as const

/**
 * macOS 原生菜单无法稳定区分 Command+Option+数字与 Command+数字。
 * 因此 macOS Tauri 使用字母快捷键，其他平台继续使用上面的数字快捷键。
 */
export const MAC_TEXT_COLOR_SHORTCUT_BINDINGS: readonly ShortcutBinding[] = [
  {
    action: 'format_text_color_cycle',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyX') && event.altKey && !event.shiftKey,
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_red',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyR') && event.altKey && !event.shiftKey,
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_orange',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyO') && event.altKey && !event.shiftKey,
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_yellow',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyY') && event.altKey && !event.shiftKey,
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_green',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyG') && event.altKey && !event.shiftKey,
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_cyan',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyC') && event.altKey && !event.shiftKey,
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_blue',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyB') && event.altKey && !event.shiftKey,
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_purple',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyV') && event.altKey && !event.shiftKey,
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_custom',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyC') && event.altKey && event.shiftKey,
    requireEditorContext: true,
  },
  {
    action: 'format_text_color_clear',
    matches: (event, key) => matchesPhysicalKey(event, key, 'KeyN') && event.altKey && !event.shiftKey,
    requireEditorContext: true,
  },
] as const

export const EDITOR_SHORTCUT_SCOPE_SELECTORS = [
  '.cm-editor',
  '.code-editor',
  '.milkdown',
  '.ProseMirror',
  '.wysiwyg-editor',
].join(', ')

export const PASTE_MATCH_STYLE_SHORTCUT: ShortcutBinding = {
  action: 'paste_match_style',
  matches: (event, key) =>
    key === 'v' &&
    event.shiftKey &&
    event.ctrlKey &&
    (event.metaKey ? !event.altKey : event.altKey),
  requireEditorContext: true,
}

export const TOGGLE_WYSIWYG_SHORTCUT: ShortcutBinding = {
  action: 'toggle_wysiwyg',
  matches: (event, key) =>
    key === 'e' &&
    event.shiftKey &&
    event.altKey &&
    (event.metaKey || event.ctrlKey),
}

export const FORMAT_SHORTCUT_ACTIONS = FORMAT_SHORTCUT_BINDINGS.map((binding) => binding.action)

export const FORMAT_MENU_ACCELERATORS: Readonly<Record<string, string>> = {
  format_heading_paragraph: 'CmdOrCtrl+0',
  format_heading_1: 'CmdOrCtrl+1',
  format_heading_2: 'CmdOrCtrl+2',
  format_heading_3: 'CmdOrCtrl+3',
  format_heading_4: 'CmdOrCtrl+4',
  format_heading_5: 'CmdOrCtrl+5',
  format_heading_6: 'CmdOrCtrl+6',
  format_emphasize_selection: 'CmdOrCtrl+B',
  format_insert_table: 'CmdOrCtrl+T',
  format_insert_code_block: 'CmdOrCtrl+Shift+C',
  format_insert_front_matter: 'CmdOrCtrl+Alt+F',
  format_text_color_cycle: 'CmdOrCtrl+Alt+C',
  format_text_color_custom: 'CmdOrCtrl+Alt+Shift+C',
  format_text_color_clear: 'CmdOrCtrl+Alt+0',
  format_text_color_red: 'CmdOrCtrl+Alt+1',
  format_text_color_orange: 'CmdOrCtrl+Alt+2',
  format_text_color_yellow: 'CmdOrCtrl+Alt+3',
  format_text_color_green: 'CmdOrCtrl+Alt+4',
  format_text_color_cyan: 'CmdOrCtrl+Alt+5',
  format_text_color_blue: 'CmdOrCtrl+Alt+6',
  format_text_color_purple: 'CmdOrCtrl+Alt+7',
  format_background_color_custom: 'CmdOrCtrl+Alt+Shift+B',
  format_background_color_clear: 'CmdOrCtrl+Alt+Shift+0',
  format_background_color_red: 'CmdOrCtrl+Alt+Shift+1',
  format_background_color_orange: 'CmdOrCtrl+Alt+Shift+2',
  format_background_color_yellow: 'CmdOrCtrl+Alt+Shift+3',
  format_background_color_green: 'CmdOrCtrl+Alt+Shift+4',
  format_background_color_cyan: 'CmdOrCtrl+Alt+Shift+5',
  format_background_color_blue: 'CmdOrCtrl+Alt+Shift+6',
  format_background_color_purple: 'CmdOrCtrl+Alt+Shift+7',
}

export const MAC_TEXT_COLOR_MENU_ACCELERATORS: Readonly<Record<string, string>> = {
  format_text_color_cycle: 'CmdOrCtrl+Alt+X',
  format_text_color_red: 'CmdOrCtrl+Alt+R',
  format_text_color_orange: 'CmdOrCtrl+Alt+O',
  format_text_color_yellow: 'CmdOrCtrl+Alt+Y',
  format_text_color_green: 'CmdOrCtrl+Alt+G',
  format_text_color_cyan: 'CmdOrCtrl+Alt+C',
  format_text_color_blue: 'CmdOrCtrl+Alt+B',
  format_text_color_purple: 'CmdOrCtrl+Alt+V',
  format_text_color_custom: 'CmdOrCtrl+Alt+Shift+C',
  format_text_color_clear: 'CmdOrCtrl+Alt+N',
}

export const GLOBAL_MENU_ACCELERATORS: Readonly<Record<string, string>> = {
  new_file: 'CmdOrCtrl+N',
  open_file: 'CmdOrCtrl+O',
  open_folder: 'CmdOrCtrl+Shift+O',
  save: 'CmdOrCtrl+S',
  save_as: 'CmdOrCtrl+Shift+S',
  toggle_sidebar: 'CmdOrCtrl+Shift+B',
  close_file: 'CmdOrCtrl+W',
  paste_match_style: 'CmdOrCtrl+Alt+Shift+V',
  toggle_wysiwyg: 'CmdOrCtrl+Alt+Shift+E',
  find: 'CmdOrCtrl+F',
  toggle_editor: 'CmdOrCtrl+P',
  toggle_preview: 'CmdOrCtrl+Shift+P',
  toggle_panel_files: 'CmdOrCtrl+Shift+F1',
  toggle_panel_search: 'CmdOrCtrl+Shift+F2',
  toggle_panel_outline: 'CmdOrCtrl+Shift+F3',
  toggle_panel_pdf: 'CmdOrCtrl+Shift+F4',
  toggle_panel_sessions: 'CmdOrCtrl+Shift+F5',
  toggle_panel_notes: 'CmdOrCtrl+Shift+F6',
  toggle_panel_skills: 'CmdOrCtrl+Shift+F7',
  toggle_panel_workflows: 'CmdOrCtrl+Shift+F8',
  zoom_in: 'CmdOrCtrl+=',
  zoom_out: 'CmdOrCtrl+-',
  zoom_reset: 'CmdOrCtrl+Shift+0',
  ai_chat: 'CmdOrCtrl+K',
  ai_ask_file: 'CmdOrCtrl+D',
  ai_ask_selection: 'CmdOrCtrl+L',
  tools_calendar: 'CmdOrCtrl+Alt+D',
  tools_repeat_reminders: 'CmdOrCtrl+Alt+R',
  tools_music_player: 'CmdOrCtrl+Alt+M',
  tools_pomodoro: 'CmdOrCtrl+Alt+P',
}

export const LAYOUT_MENU_ACCELERATORS: Readonly<Record<string, string>> = {
  layout_preview_left: 'CmdOrCtrl+Shift+H',
  layout_preview_right: 'CmdOrCtrl+Shift+L',
  layout_editor_only: 'CmdOrCtrl+Shift+K',
  layout_preview_only: 'CmdOrCtrl+Shift+J',
}

export const AI_CHAT_DOCK_MENU_ACCELERATORS: Readonly<Record<string, string>> = {
  view_ai_chat_floating: 'CmdOrCtrl+Shift+F',
  view_ai_chat_dock_left: 'CmdOrCtrl+Shift+[',
  view_ai_chat_dock_right: 'CmdOrCtrl+Shift+]',
}

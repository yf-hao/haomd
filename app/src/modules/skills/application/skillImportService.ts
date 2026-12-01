import { open } from '@tauri-apps/plugin-dialog'
import { importSkillFromArchive, importSkillFromDirectory } from '../storage/skillsRepo'

export async function pickAndImportSkill(title: string): Promise<boolean> {
  const selected = await open({
    directory: true,
    multiple: false,
    title,
  })
  if (!selected || Array.isArray(selected)) return false
  await importSkillFromDirectory(selected)
  return true
}

export async function pickAndImportSkillArchive(title: string): Promise<boolean> {
  const selected = await open({
    directory: false,
    multiple: false,
    title,
    filters: [{ name: 'Skill ZIP', extensions: ['zip'] }],
  })
  if (!selected || Array.isArray(selected)) return false
  await importSkillFromArchive(selected)
  return true
}

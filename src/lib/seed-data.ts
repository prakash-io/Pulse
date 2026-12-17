import {
  clearDemoWorkspaceInBackend,
  seedWorkspaceInBackend,
  type DemoWorkspaceStatus,
} from './store'

export async function seedDemoData(): Promise<{
  seeded: boolean
  alreadyLoaded?: boolean
  demoStatus: DemoWorkspaceStatus
}> {
  return seedWorkspaceInBackend()
}

export async function clearDemoData(): Promise<{
  cleared: boolean
  clearedCount: number
  demoStatus: DemoWorkspaceStatus
}> {
  return clearDemoWorkspaceInBackend()
}

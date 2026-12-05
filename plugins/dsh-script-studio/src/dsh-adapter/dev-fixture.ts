import packageJson from '../../package.json' with { type: 'json' }

// Private development identity; never use this module for cloud authentication.
export const DEV_HOST = Object.freeze({
  kind: 'dsh' as const,
  name: 'DeepSeek Harness',
  hostVersion: packageJson.dependencies['@deepseek-ai/dsh-host-webserver'],
  hostInstanceId: 'dsh-client',
  adapterVersion: packageJson.version,
})
export const DEV_ACTOR = Object.freeze({ teamId: 'team-1', memberId: 'member-writer', role: 'writer' as const })
export const DEV_PROJECT_ID = 'project-1'

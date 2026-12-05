const position = new Intl.NumberFormat('zh-CN', { useGrouping: false })

export const zhCN = {
  entry: '剧本工作室',
  description: '本地示例，宿主重启后重置',
  close: '关闭剧本工作室',
  loading: '正在读取示例项目…',
  retry: '重试读取',
  readError: '暂时无法读取示例项目。',
  versionError: '当前宿主与示例接口的版本不兼容。',
  unavailable: '当前宿主无法读取示例项目。',
  refreshing: '正在同步分季…',
  add: (next: number) => `添加第 ${position.format(next)} 季`,
  adding: '正在添加…',
  firstEpisodeHint: '同时添加第一集',
  retryAdd: '重试添加',
  addUnconfirmed: '还未确认添加结果。重试会继续同一次操作。',
  addError: '这次未能添加，标题已保留。',
  addConflict: '分季有更新。同步后请核对，再添加。',
  added: (title: string) => `已添加“${title}”及第一集。`,
  customTitles: '自定义标题',
  seasonTitle: '季名称',
  episodeTitle: '首集名称',
  firstEpisode: '第一集',
  seasons: '分季',
  episodeCount: (count: number) => `${position.format(count)} 集`,
  earlierSeasons: '查看更早的季',
  moreEpisodes: '显示更多分集',
  structureLabel: (value: number, title: string, unit: '季' | '集') => {
    const ordinal = `第 ${position.format(value)} ${unit}`
    const defaultTitle = title.replace(/\s/g, '') === ordinal.replace(/\s/g, '') || (value === 1 && title === `第一${unit}`)
    return defaultTitle ? title : `${ordinal}　${title}`
  },
  filmScript: '主剧本',
  noEpisodes: '还没有分集',
  episodic: '剧集',
  film: '电影',
  archived: '已归档',
  readOnly: '只读',
  season: (value: number) => `第 ${position.format(value)} 季`,
  collapse: '收起列表',
}

/**
 * 自动标签生成器
 * 根据 URL 和标题推断标签
 */

// 域名到标签的映射
const DOMAIN_TAGS = {
  'x.com': ['社交媒体', 'Twitter'],
  'twitter.com': ['社交媒体', 'Twitter'],
  'github.com': ['开源', '代码', 'GitHub'],
  'youtube.com': ['视频', 'YouTube'],
  'youtu.be': ['视频', 'YouTube'],
  'bilibili.com': ['视频', 'B站'],
  'zhihu.com': ['问答', '知乎'],
  'juejin.cn': ['技术', '掘金'],
  'csdn.net': ['技术', 'CSDN'],
  'medium.com': ['博客', 'Medium'],
  'substack.com': [' newsletter', 'Substack'],
  'arxiv.org': ['论文', '学术'],
  'huggingface.co': ['AI', 'HuggingFace'],
  'openai.com': ['AI', 'OpenAI'],
  'anthropic.com': ['AI', 'Claude'],
  'vercel.com': ['部署', 'Vercel'],
  'figma.com': ['设计', 'Figma'],
  'dribbble.com': ['设计', 'Dribbble'],
  'behance.net': ['设计', 'Behance'],
  'producthunt.com': ['产品', 'ProductHunt'],
  'news.ycombinator.com': ['技术', 'HackerNews'],
  'reddit.com': ['社区', 'Reddit'],
  'stackoverflow.com': ['编程', 'StackOverflow'],
};

// 关键词到标签的映射
const KEYWORD_TAGS = {
  // AI/ML
  'gpt': ['AI', 'GPT'],
  'claude': ['AI', 'Claude'],
  'llm': ['AI', 'LLM'],
  'ai': ['AI'],
  '人工智能': ['AI'],
  'machine learning': ['机器学习'],
  '深度学习': ['深度学习'],
  '神经网络': ['神经网络'],
  
  // 编程
  'rust': ['编程', 'Rust'],
  'python': ['编程', 'Python'],
  'javascript': ['编程', 'JavaScript'],
  'typescript': ['编程', 'TypeScript'],
  'react': ['前端', 'React'],
  'vue': ['前端', 'Vue'],
  'docker': ['运维', 'Docker'],
  'kubernetes': ['运维', 'K8s'],
  
  // 设计
  'ui': ['设计', 'UI'],
  'ux': ['设计', 'UX'],
  'design': ['设计'],
  '设计': ['设计'],
  'figma': ['设计', 'Figma'],
  
  // 产品
  'product': ['产品'],
  '产品经理': ['产品'],
  'pm': ['产品'],
  'startup': ['创业'],
  '创业': ['创业'],
  
  // 其他
  'tutorial': ['教程'],
  '教程': ['教程'],
  'guide': ['指南'],
  'best practice': ['最佳实践'],
  'news': ['新闻'],
  '新闻': ['新闻'],
};

/**
 * 根据 URL 和标题推断标签
 */
export function inferTagsFromUrl(url, title) {
  const tags = new Set();
  const lowerUrl = url.toLowerCase();
  const lowerTitle = title.toLowerCase();
  
  // 1. 根据域名推断
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, '');
    for (const [domain, domainTags] of Object.entries(DOMAIN_TAGS)) {
      if (hostname.includes(domain)) {
        domainTags.forEach(tag => tags.add(tag));
      }
    }
  } catch (err) {
    // URL 解析失败，忽略
  }
  
  // 2. 根据关键词推断
  for (const [keyword, keywordTags] of Object.entries(KEYWORD_TAGS)) {
    if (lowerTitle.includes(keyword) || lowerUrl.includes(keyword)) {
      keywordTags.forEach(tag => tags.add(tag));
    }
  }
  
  return Array.from(tags).slice(0, 5); // 最多返回 5 个标签
}

/**
 * 使用 AI 生成标签（需要配置 AI 服务）
 */
export async function generateTagsWithAI(title, content) {
  // TODO: 集成 OpenRouter 或其他 AI 服务
  // 根据内容生成更精准的标签
  return [];
}

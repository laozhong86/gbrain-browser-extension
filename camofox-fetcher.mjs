/**
 * 使用 Camofox 抓取页面内容（支持 JavaScript 渲染）
 */

const CAMOFOX_URL = process.env.CAMOFOX_URL || 'http://127.0.0.1:9377';
const DEFAULT_USER_ID = 'default';

export async function fetchPageWithCamofox(url, options = {}) {
  const { timeout = 30000, waitFor = 5000 } = options;

  try {
    // 1. 打开新标签页
    const openResponse = await fetch(`${CAMOFOX_URL}/tabs/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, userId: DEFAULT_USER_ID })
    });

    if (!openResponse.ok) {
      throw new Error(`打开标签页失败: HTTP ${openResponse.status}`);
    }

    const tabData = await openResponse.json();
    const tabId = tabData.tabId;

    console.log(`[Camofox] 标签页 ${tabId} 已创建`);

    // 2. 等待页面加载
    await new Promise(resolve => setTimeout(resolve, waitFor));

    // 3. 获取页面快照
    const snapshotResponse = await fetch(
      `${CAMOFOX_URL}/tabs/${tabId}/snapshot?userId=${DEFAULT_USER_ID}`
    );

    if (!snapshotResponse.ok) {
      throw new Error(`获取快照失败: HTTP ${snapshotResponse.status}`);
    }

    const snapshot = await snapshotResponse.json();

    // 4. 关闭标签页
    await fetch(`${CAMOFOX_URL}/tabs/${tabId}?userId=${DEFAULT_USER_ID}`, {
      method: 'DELETE'
    }).catch(() => {});

    // 5. 提取文本内容
    const text = extractTextFromSnapshot(snapshot);
    return text;

  } catch (err) {
    console.error('Camofox 抓取失败:', err.message);
    // 降级到普通抓取
    const { fetchPageContent } = await import('./fetcher.mjs');
    return fetchPageContent(url);
  }
}

/**
 * 从 Camofox 快照中提取文本
 */
function extractTextFromSnapshot(snapshot) {
  if (!snapshot || !snapshot.snapshot) {
    return '';
  }

  const snapshotText = snapshot.snapshot;

  // 如果是 X/Twitter，提取推文内容
  if (snapshot.url?.includes('x.com') || snapshot.url?.includes('twitter.com')) {
    return extractTwitterContent(snapshotText, snapshot.url);
  }

  // 通用文本提取：移除 markdown 格式的链接和按钮
  let text = snapshotText
    .replace(/- link "([^"]+)" \[e\d+\]:\n\s+- \/url: [^\n]+/g, '$1')
    .replace(/- button "([^"]+)" \[e\d+\]/g, '')
    .replace(/- img "[^"]+"/g, '')
    .replace(/- region "[^"]+":/g, '')
    .replace(/- complementary "[^"]+":/g, '')
    .replace(/- navigation "[^"]+":/g, '')
    .replace(/- article:/g, '')
    .replace(/- list:/g, '')
    .replace(/- listitem:/g, '')
    .replace(/- group "[^"]+":/g, '')
    .replace(/- iframe/g, '')
    .replace(/- main:/g, '')
    .replace(/\n\s*\n/g, '\n')
    .trim();

  // 限制长度
  const maxLength = 10000;
  if (text.length > maxLength) {
    text = text.slice(0, maxLength) + '\n\n... (内容已截断)';
  }

  return text;
}

/**
 * 提取 Twitter/X 内容
 */
function extractTwitterContent(snapshotText, url) {
  const lines = snapshotText.split('\n');
  const content = [];
  let inTweet = false;
  let author = '';
  let handle = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // 提取作者
    if (line.includes('Verified account') && line.includes('link')) {
      const match = line.match(/link "([^"]+) Verified account"/);
      if (match) author = match[1];
    }
    if (line.includes('@') && line.includes('link')) {
      const match = line.match(/link "(@[^"]+)"/);
      if (match && !handle) handle = match[1];
    }

    // 提取推文文本（在 article 区域内）
    if (line.includes('article:')) {
      inTweet = true;
      continue;
    }

    if (inTweet && line.startsWith('- text:')) {
      const text = line.replace('- text:', '').trim();
      if (text && !text.includes('Sign up') && !text.includes('Terms of Service')) {
        content.push(text);
      }
    }

    // 提取时间
    if (line.includes('time:')) {
      const timeMatch = line.match(/time: ([^\n]+)/);
      if (timeMatch) content.push(`\n发布时间: ${timeMatch[1]}`);
    }

    // 提取互动数据
    if (line.includes('replies') || line.includes('reposts') || line.includes('likes')) {
      const statsMatch = line.match(/group "([^"]+)"/);
      if (statsMatch) content.push(`\n互动: ${statsMatch[1]}`);
    }
  }

  let result = '';
  if (author) result += `# ${author} ${handle}\n\n`;
  result += content.join('\n');
  result += `\n\n来源: ${url}`;

  return result;
}

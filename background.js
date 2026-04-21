// GBrain Clipper - Background Service Worker
// 支持：网页收录、图片/视频/音频提取

// ============================================
// 配置
// ============================================
const DEFAULT_API_URL = 'http://localhost:9876';

// ============================================
// 安装时创建右键菜单
// ============================================
chrome.runtime.onInstalled.addListener(() => {
  // 网页收录菜单
  chrome.contextMenus.create({
    id: 'save-page-to-gbrain',
    title: '🧠 收录页面到 GBrain',
    contexts: ['page', 'link']
  });

  // 图片提取菜单
  chrome.contextMenus.create({
    id: 'save-image-to-gbrain',
    title: '🖼️ 收录图片到 GBrain',
    contexts: ['image']
  });

  // 视频提取菜单
  chrome.contextMenus.create({
    id: 'save-video-to-gbrain',
    title: '🎬 收录视频到 GBrain',
    contexts: ['video', 'audio']
  });

  // 链接提取菜单（针对媒体链接）
  chrome.contextMenus.create({
    id: 'save-media-link-to-gbrain',
    title: '🔗 收录媒体链接到 GBrain',
    contexts: ['link']
  });

  // 选中文本快速收录
  chrome.contextMenus.create({
    id: 'save-selection-to-gbrain',
    title: '📝 收录选中内容到 GBrain',
    contexts: ['selection']
  });
});

// ============================================
// 右键菜单点击处理
// ============================================
chrome.contextMenus.onClicked.addListener((info, tab) => {
  switch (info.menuItemId) {
    case 'save-page-to-gbrain':
      handleSavePage(info, tab);
      break;
    case 'save-image-to-gbrain':
      handleSaveImage(info, tab);
      break;
    case 'save-video-to-gbrain':
      handleSaveVideo(info, tab);
      break;
    case 'save-media-link-to-gbrain':
      handleSaveMediaLink(info, tab);
      break;
    case 'save-selection-to-gbrain':
      handleSaveSelection(info, tab);
      break;
  }
});

// ============================================
// 处理网页收录
// ============================================
async function handleSavePage(info, tab) {
  const url = info.linkUrl || tab.url;
  const title = tab.title;

  try {
    await saveToGBrain({
      type: 'page',
      url,
      title,
      sourceUrl: tab.url
    });
    showNotification('✅ 页面收录成功', title);
  } catch (err) {
    showNotification('❌ 收录失败', err.message);
  }
}

// ============================================
// 处理图片提取
// ============================================
async function handleSaveImage(info, tab) {
  const imageUrl = info.srcUrl;
  const pageUrl = tab.url;
  const pageTitle = tab.title;

  // 尝试获取图片尺寸和alt文本
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (src) => {
        const img = document.querySelector(`img[src="${src}"]`);
        if (!img) {
          // 尝试匹配完整URL或部分URL
          const allImgs = document.querySelectorAll('img');
          for (const i of allImgs) {
            if (i.src === src || i.currentSrc === src || src.includes(i.src)) {
              return {
                alt: i.alt || '',
                title: i.title || '',
                width: i.naturalWidth,
                height: i.naturalHeight,
                src: i.src
              };
            }
          }
        }
        return img ? {
          alt: img.alt || '',
          title: img.title || '',
          width: img.naturalWidth,
          height: img.naturalHeight,
          src: img.src
        } : { alt: '', title: '', width: 0, height: 0, src };
      },
      args: [imageUrl]
    });

    const metadata = {
      alt: result?.alt || '',
      title: result?.title || '',
      width: result?.width || 0,
      height: result?.height || 0,
      pageUrl,
      pageTitle
    };

    await saveToGBrain({
      type: 'image',
      url: imageUrl,
      title: metadata.alt || metadata.title || '图片',
      metadata,
      sourceUrl: pageUrl
    });

    showNotification('🖼️ 图片收录成功', metadata.alt || '图片已保存');
  } catch (err) {
    // 如果脚本注入失败，仍然尝试保存URL
    await saveToGBrain({
      type: 'image',
      url: imageUrl,
      title: '图片',
      metadata: { pageUrl, pageTitle },
      sourceUrl: pageUrl
    });
    showNotification('🖼️ 图片收录成功', 'URL已保存');
  }
}

// ============================================
// 处理视频/音频提取
// ============================================
async function handleSaveVideo(info, tab) {
  const mediaUrl = info.srcUrl;
  const pageUrl = tab.url;
  const pageTitle = tab.title;
  const mediaType = info.mediaType || 'video'; // 'video' or 'audio'

  // 尝试获取媒体元数据
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (src, type) => {
        const selector = type === 'audio' ? 'audio' : 'video';
        const elements = document.querySelectorAll(selector);
        for (const el of elements) {
          if (el.src === src || el.currentSrc === src) {
            return {
              duration: el.duration || 0,
              width: el.videoWidth || 0,
              height: el.videoHeight || 0,
              title: el.title || '',
              poster: el.poster || ''
            };
          }
        }
        // 尝试查找source子元素
        const sources = document.querySelectorAll(`${selector} source`);
        for (const s of sources) {
          if (s.src === src) {
            const parent = s.parentElement;
            return {
              duration: parent?.duration || 0,
              width: parent?.videoWidth || 0,
              height: parent?.videoHeight || 0,
              title: parent?.title || '',
              poster: parent?.poster || ''
            };
          }
        }
        return { duration: 0, width: 0, height: 0, title: '', poster: '' };
      },
      args: [mediaUrl, mediaType]
    });

    const metadata = {
      duration: result?.duration || 0,
      width: result?.width || 0,
      height: result?.height || 0,
      poster: result?.poster || '',
      pageUrl,
      pageTitle,
      mediaType
    };

    const title = result?.title || pageTitle || (mediaType === 'audio' ? '音频' : '视频');

    await saveToGBrain({
      type: mediaType,
      url: mediaUrl,
      title,
      metadata,
      sourceUrl: pageUrl
    });

    const emoji = mediaType === 'audio' ? '🎵' : '🎬';
    showNotification(`${emoji} ${mediaType === 'audio' ? '音频' : '视频'}收录成功`, title);
  } catch (err) {
    await saveToGBrain({
      type: mediaType,
      url: mediaUrl,
      title: mediaType === 'audio' ? '音频' : '视频',
      metadata: { pageUrl, pageTitle, mediaType },
      sourceUrl: pageUrl
    });
    const emoji = mediaType === 'audio' ? '🎵' : '🎬';
    showNotification(`${emoji} ${mediaType === 'audio' ? '音频' : '视频'}收录成功`, 'URL已保存');
  }
}

// ============================================
// 处理媒体链接
// ============================================
async function handleSaveMediaLink(info, tab) {
  const linkUrl = info.linkUrl;
  const pageUrl = tab.url;

  // 判断链接类型
  const isImage = /\.(jpg|jpeg|png|gif|webp|svg|bmp|ico)(\?.*)?$/i.test(linkUrl);
  const isVideo = /\.(mp4|webm|ogg|mov|mkv|avi)(\?.*)?$/i.test(linkUrl);
  const isAudio = /\.(mp3|wav|ogg|m4a|aac|flac|wma)(\?.*)?$/i.test(linkUrl);

  let type = 'link';
  if (isImage) type = 'image';
  else if (isVideo) type = 'video';
  else if (isAudio) type = 'audio';

  await saveToGBrain({
    type,
    url: linkUrl,
    title: info.selectionText || linkUrl,
    metadata: { pageUrl, pageTitle: tab.title },
    sourceUrl: pageUrl
  });

  showNotification(`🔗 ${type === 'link' ? '链接' : type === 'image' ? '图片' : type === 'video' ? '视频' : '音频'}收录成功`, linkUrl);
}

// ============================================
// 处理选中文本
// ============================================
async function handleSaveSelection(info, tab) {
  const selectedText = info.selectionText;
  const pageUrl = tab.url;
  const pageTitle = tab.title;

  await saveToGBrain({
    type: 'selection',
    url: pageUrl,
    title: pageTitle,
    content: selectedText,
    metadata: { pageUrl, pageTitle, selectedText },
    sourceUrl: pageUrl
  });

  showNotification('📝 选中内容收录成功', selectedText.slice(0, 50) + '...');
}

// ============================================
// 发送到 GBrain 服务端
// ============================================
async function saveToGBrain(data) {
  const saved = await chrome.storage.local.get(['gbrain_api_endpoint']);
  const apiUrl = saved.gbrain_api_endpoint || DEFAULT_API_URL;

  const response = await fetch(`${apiUrl}/clip`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`HTTP ${response.status}: ${error}`);
  }

  return response.json();
}

// ============================================
// 显示通知
// ============================================
function showNotification(title, message) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title,
    message: message.slice(0, 100) // 限制长度
  });
}

// ============================================
// 监听来自 popup 的消息
// ============================================
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'save') {
    saveToGBrain({
      type: 'page',
      url: request.url,
      title: request.title,
      tags: request.tags,
      sourceUrl: request.url
    })
      .then(result => sendResponse({ success: true, result }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true; // 保持通道开放
  }

  if (request.action === 'getPageInfo') {
    chrome.tabs.query({ active: true, currentWindow: true })
      .then(([tab]) => {
        // 尝试获取更多页面信息
        chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            const images = Array.from(document.querySelectorAll('img'))
              .filter(img => img.naturalWidth > 100 && img.naturalHeight > 100)
              .slice(0, 6)
              .map(img => ({
                src: img.src,
                alt: img.alt,
                width: img.naturalWidth,
                height: img.naturalHeight
              }));

            const videos = Array.from(document.querySelectorAll('video, audio'))
              .slice(0, 3)
              .map(v => ({
                src: v.src || v.currentSrc,
                type: v.tagName.toLowerCase(),
                duration: v.duration || 0
              }));

            return { images, videos };
          }
        }).then(([{ result }]) => {
          sendResponse({
            url: tab.url,
            title: tab.title,
            images: result?.images || [],
            videos: result?.videos || []
          });
        }).catch(() => {
          sendResponse({
            url: tab.url,
            title: tab.title,
            images: [],
            videos: []
          });
        });
      });
    return true;
  }

  if (request.action === 'saveMedia') {
    // 处理来自 content script 的媒体保存请求
    const { type, url, title, sourceUrl, metadata } = request;

    saveToGBrain({
      type,
      url,
      title: title || (type === 'image' ? '图片' : type === 'video' ? '视频' : '音频'),
      metadata: metadata || {},
      sourceUrl: sourceUrl || url
    })
      .then(result => {
        sendResponse({ success: true, result });
        const emoji = type === 'image' ? '🖼️' : type === 'video' ? '🎬' : '🎵';
        const label = type === 'image' ? '图片' : type === 'video' ? '视频' : '音频';
        showNotification(`${emoji} ${label}收录成功`, title || '已提交到队列');
      })
      .catch(err => {
        sendResponse({ success: false, error: err.message });
        showNotification('❌ 收录失败', err.message);
      });
    return true;
  }

  if (request.action === 'extractMedia') {
    chrome.tabs.query({ active: true, currentWindow: true })
      .then(([tab]) => {
        chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            // 提取所有媒体
            const images = Array.from(document.querySelectorAll('img'))
              .map(img => ({
                src: img.src || img.currentSrc,
                alt: img.alt || '',
                title: img.title || '',
                width: img.naturalWidth,
                height: img.naturalHeight,
                type: 'image'
              }));

            const videos = Array.from(document.querySelectorAll('video'))
              .map(v => ({
                src: v.src || v.currentSrc,
                poster: v.poster || '',
                duration: v.duration || 0,
                width: v.videoWidth,
                height: v.videoHeight,
                type: 'video'
              }));

            const audios = Array.from(document.querySelectorAll('audio'))
              .map(a => ({
                src: a.src || a.currentSrc,
                duration: a.duration || 0,
                type: 'audio'
              }));

            // 也检查链接中的媒体
            const links = Array.from(document.querySelectorAll('a[href]'));
            const mediaLinks = links
              .map(a => a.href)
              .filter(href => {
                const ext = href.split('?')[0].split('.').pop()?.toLowerCase();
                return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'mp4', 'webm', 'mp3', 'wav', 'ogg'].includes(ext);
              });

            return { images, videos, audios, mediaLinks };
          }
        }).then(([{ result }]) => {
          sendResponse(result);
        }).catch(err => {
          sendResponse({ error: err.message });
        });
      });
    return true;
  }
});

// ============================================
// 键盘快捷键
// ============================================
chrome.commands?.onCommand?.addListener((command) => {
  if (command === 'save-to-gbrain') {
    chrome.tabs.query({ active: true, currentWindow: true })
      .then(([tab]) => {
        handleSavePage({ linkUrl: tab.url }, tab);
      });
  }
});

console.log('🧠 GBrain Clipper background service worker started');

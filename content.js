// GBrain Clipper - Content Script
// 页面内媒体提取和悬停工具

(function() {
  'use strict';

  // 避免重复注入
  if (window.__gbrain_clipper_injected) return;
  window.__gbrain_clipper_injected = true;

  // 跟踪当前激活的媒体元素和按钮
  let activeButtons = new Map(); // element -> button

  // ============================================
  // 媒体元素检测和 + 按钮添加
  // ============================================

  // 为媒体元素添加 + 按钮
  function addPlusButton(element, type) {
    // 如果已经有按钮，跳过
    if (activeButtons.has(element)) return;

    // 确保元素有相对/绝对定位，以便内部定位
    const computedStyle = window.getComputedStyle(element);
    const position = computedStyle.position;
    if (position === 'static') {
      element.style.position = 'relative';
    }

    // 创建 + 按钮
    const btn = createPlusButton(type);
    element.appendChild(btn);
    activeButtons.set(element, btn);

    // 存储媒体数据
    const data = extractMediaData(element, type);
    btn._gbrainData = { element, type, data };

    // 鼠标进入元素时显示按钮
    element.addEventListener('mouseenter', () => {
      btn.style.opacity = '1';
      btn.style.transform = 'scale(1)';
    });

    // 鼠标离开元素时隐藏按钮
    element.addEventListener('mouseleave', () => {
      btn.style.opacity = '0';
      btn.style.transform = 'scale(0.8)';
    });

    // 按钮点击事件
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      saveMedia(type, data);

      // 点击反馈动画
      btn.style.transform = 'scale(0.9)';
      setTimeout(() => {
        btn.style.transform = 'scale(1)';
      }, 150);
    });

    // 初始状态：隐藏
    btn.style.opacity = '0';
    btn.style.transform = 'scale(0.8)';
  }

  // 创建 + 按钮元素
  function createPlusButton(type) {
    const btn = document.createElement('button');
    btn.className = 'gbrain-plus-btn';
    btn.setAttribute('data-type', type);
    btn.innerHTML = '+';
    btn.title = type === 'image' ? '收录图片到 GBrain' :
                type === 'video' ? '收录视频到 GBrain' :
                '收录音频到 GBrain';
    return btn;
  }

  // 提取媒体数据
  function extractMediaData(element, type) {
    if (type === 'image') {
      return {
        src: element.src || element.currentSrc,
        alt: element.alt,
        width: element.naturalWidth,
        height: element.naturalHeight
      };
    } else if (type === 'video') {
      return {
        src: element.src || element.currentSrc,
        poster: element.poster,
        duration: element.duration
      };
    } else if (type === 'audio') {
      return {
        src: element.src || element.currentSrc,
        duration: element.duration
      };
    }
    return {};
  }

  // ============================================
  // 扫描页面媒体元素
  // ============================================

  function scanMediaElements() {
    // 扫描图片
    const images = document.querySelectorAll('img');
    console.log(`🧠 GBrain Clipper: 找到 ${images.length} 个图片元素`);
    images.forEach(img => {
      if (img.naturalWidth > 100 && !isGBrainElement(img) && !activeButtons.has(img)) {
        addPlusButton(img, 'image');
      }
    });

    // 扫描视频
    const videos = document.querySelectorAll('video');
    console.log(`🧠 GBrain Clipper: 找到 ${videos.length} 个视频元素`);
    videos.forEach(video => {
      if (!isGBrainElement(video) && !activeButtons.has(video)) {
        addPlusButton(video, 'video');
      }
    });

    // 扫描音频
    const audios = document.querySelectorAll('audio');
    console.log(`🧠 GBrain Clipper: 找到 ${audios.length} 个音频元素`);
    audios.forEach(audio => {
      if (!isGBrainElement(audio) && !activeButtons.has(audio)) {
        addPlusButton(audio, 'audio');
      }
    });
    
    console.log(`🧠 GBrain Clipper: 当前活跃按钮数: ${activeButtons.size}`);
  }

  // 检查元素是否属于 GBrain UI
  function isGBrainElement(element) {
    return element.closest('.gbrain-toast') !== null ||
           element.classList.contains('gbrain-plus-btn');
  }

  // ============================================
  // 动态内容观察
  // ============================================

  // 使用 MutationObserver 监听新添加的媒体元素
  const observer = new MutationObserver((mutations) => {
    let shouldScan = false;

    mutations.forEach(mutation => {
      mutation.addedNodes.forEach(node => {
        if (node.nodeType === Node.ELEMENT_NODE) {
          // 检查是否是媒体元素
          if (['IMG', 'VIDEO', 'AUDIO'].includes(node.tagName)) {
            shouldScan = true;
          }
          // 检查子元素中是否有媒体
          if (node.querySelectorAll) {
            const media = node.querySelectorAll('img, video, audio');
            if (media.length > 0) {
              shouldScan = true;
            }
          }
        }
      });
    });

    if (shouldScan) {
      // 延迟扫描，确保元素已渲染
      setTimeout(scanMediaElements, 500);
    }
  });

  // 开始观察
  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  } else {
    // 如果 body 还不存在，等待 DOMContentLoaded
    document.addEventListener('DOMContentLoaded', () => {
      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
    });
  }

  // ============================================
  // 保存媒体
  // ============================================

  function saveMedia(type, data) {
    chrome.runtime.sendMessage({
      action: 'saveMedia',
      type,
      url: data.src,
      title: document.title,
      sourceUrl: location.href,
      metadata: data
    });

    // 显示临时提示
    const typeLabel = type === 'image' ? '图片' : type === 'video' ? '视频' : '音频';
    showToast(`${typeLabel}已提交收录`);
  }

  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'gbrain-toast';
    toast.textContent = message;
    document.body.appendChild(toast);

    requestAnimationFrame(() => {
      toast.style.opacity = '1';
      toast.style.transform = 'translateY(0)';
    });

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-20px)';
      setTimeout(() => toast.remove(), 300);
    }, 2000);
  }

  // ============================================
  // 添加样式
  // ============================================
  const style = document.createElement('style');
  style.textContent = `
    /* + 按钮样式 */
    .gbrain-plus-btn {
      position: absolute !important;
      top: 8px !important;
      right: 8px !important;
      width: 28px !important;
      height: 28px !important;
      border-radius: 50% !important;
      background: linear-gradient(135deg, #f43f5e, #e11d48) !important;
      color: white !important;
      border: 2px solid rgba(255, 255, 255, 0.9) !important;
      font-size: 18px !important;
      font-weight: 700 !important;
      line-height: 1 !important;
      cursor: pointer !important;
      z-index: 2147483646 !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      padding: 0 !important;
      margin: 0 !important;
      box-shadow: 0 2px 8px rgba(244, 63, 94, 0.4), 0 0 0 1px rgba(0,0,0,0.1) !important;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1) !important;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif !important;
      text-align: center !important;
      user-select: none !important;
      -webkit-user-select: none !important;
      pointer-events: auto !important;
    }

    .gbrain-plus-btn:hover {
      background: linear-gradient(135deg, #fb7185, #f43f5e) !important;
      transform: scale(1.1) !important;
      box-shadow: 0 4px 16px rgba(244, 63, 94, 0.5), 0 0 0 2px rgba(255,255,255,0.8) !important;
    }

    .gbrain-plus-btn:active {
      transform: scale(0.95) !important;
    }

    /* 不同类型的小图标指示 */
    .gbrain-plus-btn[data-type="image"]::after {
      content: '';
      position: absolute;
      bottom: -2px;
      right: -2px;
      width: 8px;
      height: 8px;
      background: #3b82f6;
      border-radius: 50%;
      border: 1.5px solid white;
    }

    .gbrain-plus-btn[data-type="video"]::after {
      content: '';
      position: absolute;
      bottom: -2px;
      right: -2px;
      width: 8px;
      height: 8px;
      background: #8b5cf6;
      border-radius: 50%;
      border: 1.5px solid white;
    }

    .gbrain-plus-btn[data-type="audio"]::after {
      content: '';
      position: absolute;
      bottom: -2px;
      right: -2px;
      width: 8px;
      height: 8px;
      background: #10b981;
      border-radius: 50%;
      border: 1.5px solid white;
    }

    /* Toast 提示 */
    .gbrain-toast {
      position: fixed;
      top: 20px;
      right: 20px;
      z-index: 2147483647;
      background: linear-gradient(135deg, #f43f5e, #e11d48);
      color: white;
      padding: 12px 20px;
      border-radius: 10px;
      font-size: 14px;
      font-weight: 500;
      box-shadow: 0 4px 12px rgba(244, 63, 94, 0.4);
      opacity: 0;
      transform: translateY(-20px);
      transition: all 0.3s ease;
      font-family: -apple-system, BlinkMacSystemFont, sans-serif;
    }
  `;
  document.head.appendChild(style);

  // ============================================
  // 初始化
  // ============================================

  // 页面加载完成后扫描
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      console.log('🧠 GBrain Clipper: DOMContentLoaded, 开始扫描');
      scanMediaElements();
    });
  } else {
    console.log('🧠 GBrain Clipper: 页面已加载, 立即扫描');
    scanMediaElements();
  }

  console.log('🧠 GBrain Clipper content script loaded (+ button mode)');
})();

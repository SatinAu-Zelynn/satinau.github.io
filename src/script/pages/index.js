/*
  Copyright 2025 缎金SatinAu

  Licensed under the Apache License, Version 2.0 (the "License");
  you may not use this file except in compliance with the License.
  You may obtain a copy of the License at

      http://www.apache.org/licenses/LICENSE-2.0

  Unless required by applicable law or agreed to in writing, software
  distributed under the License is distributed on an "AS IS" BASIS,
  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
  See the License for the specific language governing permissions and
  limitations under the License.
*/

/* ============= index.html 独有逻辑 ============= */
/* 邮箱复制（支持多地址，带回退方案） */
window.copyEmail = function(email) {
if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(email).then(() => {
    showToast("📋 已复制: " + email);
    }).catch(err => {
    emailfallbackCopyText(email);
    });
} else {
    emailfallbackCopyText(email);
}
};

function emailfallbackCopyText(text) {
const input = document.createElement("textarea");
input.value = text;
input.style.position = "fixed";
input.style.opacity = "0";
document.body.appendChild(input);
input.select();
try {
    document.execCommand("copy");
    showToast("📋 已复制: " + text);
} catch (err) {
    alert("复制失败，请手动复制: " + text);
}
document.body.removeChild(input);
}

/* 邮箱选择弹窗 */
window.showEmailPopup  = () => { toggleModal("emailOverlay", true); toggleModal("emailPopup", true); };
window.closeEmailPopup = () => { toggleModal("emailOverlay", false); toggleModal("emailPopup", false); };

/* 微信二维码弹窗 */
window.showWeChatQR  = () => { toggleModal("wechatOverlay", true); toggleModal("wechatQR", true); };
window.closeWeChatQR = () => { toggleModal("wechatOverlay", false); toggleModal("wechatQR", false); };

/* ========== 泽凌卡片背景轮播逻辑 ========== */
let indexBgInterval = null;

function initZelynnCardBg() {
  const zelynnBg = document.getElementById('zelynn-bg');
  if (!zelynnBg) return;
  
  // 强制使用 webp 格式
  const imgExtension = '.webp';
  
  // 图片基础路径
  const listUrl = typeof fetchCdn === 'function' ? '/zelynn/list.json' : `${getCdnBaseUrl()}/zelynn/list.json`;
  
  let images = [];
  let currentIndex = 0;

  // 预加载图片
  function preloadImage(url) {
    const img = new Image();
    img.src = url;
  }

  // 切换背景
  function changeBackground(shouldPreloadNext = true) {
    if (images.length === 0 || !zelynnBg.isConnected) return;
    if (document.hidden && zelynnBg.style.backgroundImage) return;
    
    const imgInfo = images[currentIndex];
    const rawPath = `/zelynn/${imgInfo.filename}${imgExtension}`;
    const imgUrl = typeof getCdnUrl === 'function' ? getCdnUrl(rawPath) : `${getCdnBaseUrl()}${rawPath}`;
    
    // 创建临时图片对象检测加载并完成解码，确保平滑切换
    const tempImg = new Image();
    tempImg.decoding = 'async';
    tempImg.src = imgUrl;
    const applyBg = () => {
      if (!zelynnBg.isConnected) return;
      zelynnBg.style.backgroundImage = `url('${imgUrl}')`;
      
      // 重置动画类以触发重新播放
      zelynnBg.classList.remove('zooming');
      void zelynnBg.offsetWidth; // 触发重绘
      zelynnBg.classList.add('zooming');
    };
    tempImg.onload = () => {
      if (typeof tempImg.decode === 'function') {
        tempImg.decode().then(applyBg).catch(applyBg);
      } else {
        applyBg();
      }
    };

    // 索引递增
    currentIndex = (currentIndex + 1) % images.length;

    if (shouldPreloadNext) {
      const nextIndex = (currentIndex + 1) % images.length;
      const nextRawPath = `/zelynn/${images[nextIndex].filename}${imgExtension}`;
      const nextImgUrl = typeof getCdnUrl === 'function' ? getCdnUrl(nextRawPath) : `${getCdnBaseUrl()}${nextRawPath}`;
      preloadImage(nextImgUrl);
    }
  }

  // 获取图片列表
  const indexFetch = typeof fetchCdn === 'function' ? fetchCdn : fetch;
  indexFetch(listUrl)
    .then(res => res.json())
    .then(data => {
      if (!zelynnBg.isConnected) return;
      images = data;
      // 随机打乱顺序
      images.sort(() => Math.random() - 0.5);

      if (images.length > 0) {
        changeBackground(false); // 立即显示第一张，不预加载下一张
        const startSlideshow = () => {
          if (!zelynnBg.isConnected || indexBgInterval) return;
          indexBgInterval = setInterval(() => changeBackground(true), 5000);
        };
        if (typeof window.runAfterPageLoad === 'function') {
          window.runAfterPageLoad(startSlideshow, 500);
        } else {
          startSlideshow();
        }
      }
    })
    .catch(err => {
      console.error('首页背景加载失败:', err);
      // 加载失败时的保底渐变色
      if (zelynnBg.isConnected) {
        zelynnBg.style.background = 'linear-gradient(135deg, #a18cd1, #fbc2eb)'; 
      }
    });
}

/* ========== 最近动态板块 (Steam 与 QQ 空间) ========== */
let activitiesAbortController = null;
const ACTIVITY_CAROUSEL_DURATION = 8000;
const ACTIVITY_PROGRESS_CLEAR_DURATION = 400;

function formatActivityHours(minutes) {
  if (!minutes || minutes <= 0) return '0 小时';
  if (minutes < 60) return `${minutes} 分钟`;
  return `${(minutes / 60).toFixed(1)} 小时`;
}

function escapeActivityHtml(str) {
  return String(str).replace(/[&<>"']/g, s => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[s]));
}

function refreshActivityScrollAnimations() {
  if (typeof window.refreshScrollAnimations === 'function') {
    window.refreshScrollAnimations(false);
  }
}

function renderSteamSkeleton() {
  return `
    <div class="activity-card steam-card contact-card activity-skeleton-card">
      <div class="activity-media-thumb skeleton-box"></div>
      <div class="activity-content">
        <div class="skeleton-line skeleton-title"></div>
        <div class="skeleton-line skeleton-sub"></div>
      </div>
    </div>
  `.repeat(3);
}

async function loadSteamGames(signal) {
  const container = document.getElementById('steam-games-list');
  if (!container) return;

  const steamId = window.SITE_CONFIG?.STEAM_ID || '';
  const queryParam = steamId ? `?steamid=${encodeURIComponent(steamId)}` : '';

  try {
    const res = await fetch(`/api/steam/recent${queryParam}`, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    if (!container.isConnected) return;

    if (data.configured === false) {
      container.innerHTML = `
        <div class="activity-prompt-card contact-card">
          <div class="activity-empty-icon">🎮</div>
          <div class="activity-empty-text">
            <div class="label">Steam 官方接口已就绪</div>
            <div class="value">在环境变量中配置 STEAM_API_KEY 与 STEAM_ID 即可实时展示近两周在玩游戏与时长</div>
          </div>
        </div>
      `;
      refreshActivityScrollAnimations();
      return;
    }

    if (data.success && Array.isArray(data.games) && data.games.length > 0) {
      // 提取前 3 款游戏展示
      const games = data.games.slice(0, 3);
      container.innerHTML = games.map((game, index) => {
        const nameEscaped = escapeActivityHtml(game.name || '');
        const isRecent = game.is_recent !== false && Number(game.playtime_2weeks) > 0;
        const badgeText = isRecent
          ? `近两周 ${formatActivityHours(game.playtime_2weeks)}`
          : '历史常玩';

        return `
          <a class="activity-card steam-card contact-card" href="javascript:void(0);" data-game-index="${index}" data-url="${escapeActivityHtml(game.store_url || `https://store.steampowered.com/app/${game.appid}/`)}" data-title="${nameEscaped}" title="${nameEscaped}">
            <div class="activity-media-thumb steam-thumb">
              <img src="${escapeActivityHtml(game.header_image || '')}" alt="${nameEscaped}" loading="lazy" decoding="async" />
              <span class="activity-playtime-badge">${badgeText}</span>
            </div>
            <div class="activity-content">
              <h4 class="activity-item-title">${nameEscaped}</h4>
              <div class="activity-stats-row">
                <span class="activity-time-pill" title="总游戏时间">总时长: ${formatActivityHours(game.playtime_forever)}</span>
              </div>
            </div>
          </a>
        `;
      }).join('');

      container.querySelectorAll('.steam-card').forEach(card => {
        const game = games[Number(card.dataset.gameIndex)];
        if (!game) return;

        const img = card.querySelector('.activity-media-thumb img');
        if (img) {
          img.addEventListener('error', () => {
            if (!img.dataset.retried && game.capsule_image) {
              img.dataset.retried = '1';
              img.src = game.capsule_image;
            } else {
              img.style.opacity = '0';
            }
          });
        }

        card.addEventListener('click', (e) => {
          e.preventDefault();
          const storeUrl = game.store_url || `https://store.steampowered.com/app/${game.appid}/`;
          const appScheme = `steam://store/${game.appid}`;
          const modal = document.getElementById('globalModal');
          if (modal) {
            modal.with(card).alert(`是否前往 Steam 商店查看《${game.name || ''}》？`, storeUrl, appScheme);
          } else {
            window.open(storeUrl, '_blank');
          }
        });
      });
    } else {
      container.innerHTML = `
        <div class="activity-empty-card contact-card">
          <div class="activity-empty-icon">☕</div>
          <div class="activity-empty-text">
            <div class="label">Steam</div>
            <div class="value">近两周没有进行游戏，正在享受生活~</div>
          </div>
        </div>
      `;
    }
    refreshActivityScrollAnimations();
  } catch (err) {
    if (signal?.aborted) return;
    console.warn('获取Steam数据失败:', err);
    if (!container.isConnected) return;
    container.innerHTML = `
      <div class="activity-empty-card contact-card">
        <div class="activity-empty-icon">🎮</div>
        <div class="activity-empty-text">
          <div class="label">Steam</div>
          <div class="value">网络连接异常或接口服务暂不可用</div>
        </div>
      </div>
    `;
    refreshActivityScrollAnimations();
  }
}

function formatQzoneDate(timestamp) {
  if (!timestamp) return '时间未知';
  const date = new Date(timestamp * 1000);
  if (Number.isNaN(date.getTime())) return '时间未知';
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

function updateQzoneActivitySubtitle(isStale, updatedAt) {
  const slide = document.getElementById('qzone-status-list')?.closest('[data-activity-slide]');
  if (!slide) return;

  const updatedAtMs = Date.parse(updatedAt || '');
  const subtitle = isStale
    ? `缓存数据 · 更新于 ${Number.isFinite(updatedAtMs) ? formatQzoneDate(updatedAtMs / 1000) : '时间未知'}`
    : 'Recent Qzone Posts';
  slide.dataset.activitySubtitle = subtitle;

  const currentSubtitle = document.getElementById('activity-current-subtitle');
  if (!slide.hidden && currentSubtitle) {
    currentSubtitle.textContent = subtitle;
  }
}

function renderQzoneText(value) {
  const tokens = String(value).split(/(\[em\]e\d{1,7}\[\/em\])/gi);
  return tokens.map(token => {
    const emoji = token.match(/^\[em\](e\d{1,7})\[\/em\]$/i);
    if (emoji) {
      const code = emoji[1].toLowerCase();
      return `<img class="qzone-emoji" src="https://qzonestyle.gtimg.cn/qzone/em/${code}.gif" alt="[QQ 表情]" data-code="${code}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
    }
    return escapeActivityHtml(token)
      .replace(/\r\n?/g, '\n')
      .replace(/\n/g, '<br>');
  }).join('');
}

function getQzoneImageUrl(value) {
  if (typeof value !== 'string') return '';

  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    const trustedHost = hostname === 'qpic.cn'
      || hostname.endsWith('.qpic.cn')
      || hostname === 'gtimg.cn'
      || hostname.endsWith('.gtimg.cn')
      || hostname === 'photo.store.qq.com'
      || hostname.endsWith('.photo.store.qq.com');
    return trustedHost && url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

async function loadQzonePosts(signal) {
  const container = document.getElementById('qzone-status-list');
  if (!container) return;

  try {
    const response = await fetch('/api/qzone/recent', { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!container.isConnected) return;

    const posts = Array.isArray(data.posts) ? data.posts.slice(0, 3) : [];
    updateQzoneActivitySubtitle(data.stale === true, data.updatedAt);

    if (data.configured === false && posts.length === 0) {
      container.innerHTML = `
        <div class="activity-prompt-card contact-card">
          <div class="activity-empty-icon">💬</div>
          <div class="activity-empty-text">
            <div class="label">QQ 空间接口尚未配置</div>
            <div class="value">请联系站点维护者配置服务端接口</div>
          </div>
        </div>
      `;
      refreshActivityScrollAnimations();
      return;
    }

    if (posts.length === 0) {
      container.innerHTML = `
        <div class="activity-empty-card contact-card">
          <div class="activity-empty-icon">💬</div>
          <div class="activity-empty-text">
            <div class="label">QQ 空间</div>
            <div class="value">${data.success ? '暂时没有可展示的说说' : '暂时无法获取最近说说'}</div>
          </div>
        </div>
      `;
      refreshActivityScrollAnimations();
      return;
    }

    container.innerHTML = posts.map(post => {
      const text = renderQzoneText(post.text || '');
      const images = Array.isArray(post.images)
        ? post.images.map(getQzoneImageUrl).filter(Boolean)
        : [];
      const imageMarkup = images.length
        ? `<div class="qzone-photo-gallery">${images.map((image, index) => `
            <img src="${escapeActivityHtml(`/api/qzone/image?src=${encodeURIComponent(image)}`)}" alt="QQ 空间说说图片 ${index + 1}" loading="lazy" decoding="async" referrerpolicy="no-referrer">
          `).join('')}</div>`
        : '';
      const date = formatQzoneDate(Number(post.timestamp));
      const isoDate = Number(post.timestamp) > 0
        ? new Date(Number(post.timestamp) * 1000).toISOString()
        : '';
      const timeMarkup = `<time class="activity-time-pill" ${isoDate ? `datetime="${isoDate}"` : ''}>${date}</time>`;
      return `
        <article class="activity-card qzone-card contact-card${images.length ? ' has-images' : ''}">
          <div class="activity-content">
            <p class="qzone-post-text">${text}</p>
            ${timeMarkup}
          </div>
          ${imageMarkup}
        </article>
      `;
    }).join('');

    container.querySelectorAll('.qzone-emoji').forEach(image => {
      image.addEventListener('error', () => {
        const code = image.dataset.code;
        if (image.dataset.fallback === 'png') {
          image.replaceWith(document.createTextNode('[QQ 表情]'));
          return;
        }
        image.dataset.fallback = 'png';
        image.src = `https://qzonestyle.gtimg.cn/qzone/em/${code}.png`;
      });
    });

    const ViewerConstructor = window.Viewer;
    if (typeof ViewerConstructor === 'function') {
      if (typeof window.syncViewerOpenToHtml === 'function') {
        window.syncViewerOpenToHtml();
      }
      container.querySelectorAll('.qzone-photo-gallery').forEach(gallery => {
        const viewer = new ViewerConstructor(gallery, {
          url: 'src',
          backdrop: true,
          toolbar: true,
          navbar: true,
          tooltip: true,
          movable: true,
          zoomable: true,
          rotatable: true,
          scalable: true,
          transition: true,
          fullscreen: true,
          keyboard: true,
          title: false,
          className: 'viewer-custom'
        });
        const card = gallery.closest('.qzone-card');
        if (!card) return;

        card.tabIndex = 0;
        card.setAttribute('aria-label', `查看此说说的 ${gallery.querySelectorAll('img').length} 张图片`);
        card.addEventListener('click', () => viewer.show());
        card.addEventListener('keydown', event => {
          if (event.target !== card || (event.key !== 'Enter' && event.key !== ' ')) return;
          event.preventDefault();
          viewer.show();
        });
      });
    }
    refreshActivityScrollAnimations();
  } catch (error) {
    if (signal?.aborted) return;
    console.warn('获取 QQ 空间说说失败:', error);
    if (!container.isConnected) return;
    container.innerHTML = `
      <div class="activity-empty-card contact-card">
        <div class="activity-empty-icon">💬</div>
        <div class="activity-empty-text">
          <div class="label">QQ 空间</div>
          <div class="value">网络连接异常或接口服务暂不可用</div>
        </div>
      </div>
    `;
    refreshActivityScrollAnimations();
  }
}

function initActivityCarousel(signal, { onSlideActivate } = {}) {
  const carousel = document.getElementById('activity-carousel');
  if (!carousel) return;

  const slides = Array.from(carousel.querySelectorAll('[data-activity-slide]'));
  const steamSlide = slides.find(slide => slide.querySelector('#steam-games-list'));
  const switcherButtons = Array.from(carousel.querySelectorAll('[data-activity-target]'));
  const progress = document.getElementById('activity-carousel-progress');
  const title = document.getElementById('activity-current-title');
  const subtitle = document.getElementById('activity-current-subtitle');
  const titleEntrance = carousel.querySelector('.activity-carousel-title-entrance');
  const subtitleEntrance = carousel.querySelector('.activity-carousel-subtitle-entrance');
  if (
    slides.length < 2 ||
    switcherButtons.length !== slides.length ||
    !progress ||
    !title ||
    !subtitle ||
    !titleEntrance ||
    !subtitleEntrance
  ) return;

  let activeIndex = 0;
  let heightUpdateFrame = null;
  let transitionToken = 0;
  let transitionTargetIndex = null;
  let progressFrame = null;
  let progressPhase = 'filling';
  let progressPhaseStart = 0;
  let progressClearStartScale = 0;
  let progressScale = 0;
  let progressPaused = false;
  let progressPausedAt = 0;
  const modalHost = document.getElementById('globalModal');

  const animationClasses = [
    'activity-carousel-enter-from-left',
    'activity-carousel-enter-from-right',
    'activity-carousel-exit-to-left',
    'activity-carousel-exit-to-right'
  ];
  const animationElements = [titleEntrance, subtitleEntrance, ...slides];
  const cardAnimationTokens = new WeakMap();

  function clearCarouselAnimations() {
    const cardElements = slides.flatMap(slide => Array.from(slide.querySelectorAll('.activity-card')));
    cardElements.forEach(card => {
      cardAnimationTokens.set(card, (cardAnimationTokens.get(card) || 0) + 1);
    });
    [...animationElements, ...cardElements].forEach(element => {
      element.classList.remove(...animationClasses);
      element.style.removeProperty('--activity-carousel-delay');
    });
  }

  function startCarouselAnimation(element, animationClass, delay) {
    element.style.setProperty('--activity-carousel-delay', `${delay}ms`);
    void element.offsetWidth;
    element.classList.add(animationClass);
    const animation = element.getAnimations().find(item => item.animationName === animationClass);
    return animation ? animation.finished.catch(() => {}) : Promise.resolve();
  }

  function startSlideCardAnimation(card, animationClass, delay) {
    const token = (cardAnimationTokens.get(card) || 0) + 1;
    cardAnimationTokens.set(card, token);
    const animation = startCarouselAnimation(card, animationClass, delay);
    if (animationClass.startsWith('activity-carousel-enter-')) {
      animation.then(() => {
        if (cardAnimationTokens.get(card) !== token) return;
        card.classList.remove(animationClass);
        card.style.removeProperty('--activity-carousel-delay');
      });
    }
    return animation;
  }

  function startSlideCardAnimations(slide, animationClass, baseDelay) {
    const cards = Array.from(slide.querySelectorAll('.activity-card.steam-card, .activity-card.qzone-card')).slice(0, 3);
    if (window.matchMedia('(max-width: 768px)').matches) {
      return cards.map((card, index) => startSlideCardAnimation(card, animationClass, baseDelay + index * 60));
    }

    const movesRight = animationClass.endsWith('from-left') || animationClass.endsWith('to-right');
    const orderedCards = cards.sort((first, second) => {
      const horizontalDifference = first.getBoundingClientRect().left - second.getBoundingClientRect().left;
      return movesRight ? -horizontalDifference : horizontalDifference;
    });
    return orderedCards.map((card, index) => startSlideCardAnimation(card, animationClass, baseDelay + index * 60));
  }

  function getProgressScale(timestamp) {
    const elapsed = Math.max(0, timestamp - progressPhaseStart);
    if (progressPhase === 'clearing') {
      const progress = Math.min(elapsed / ACTIVITY_PROGRESS_CLEAR_DURATION, 1);
      return progressClearStartScale * Math.pow(1 - progress, 3);
    }
    return Math.min(elapsed / ACTIVITY_CAROUSEL_DURATION, 1);
  }

  function scheduleProgressFrame() {
    if (progressFrame === null) {
      progressFrame = requestAnimationFrame(updateProgress);
    }
  }

  function startProgress(timestamp = performance.now()) {
    progressPhase = 'filling';
    progressPhaseStart = timestamp;
    progressClearStartScale = 0;
    progressScale = 0;
    progress.style.transform = 'scaleX(0)';
    scheduleProgressFrame();
  }

  function clearProgress(timestamp = performance.now()) {
    const currentScale = getProgressScale(timestamp);
    if (currentScale <= 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      startProgress(timestamp);
      return;
    }

    progressPhase = 'clearing';
    progressPhaseStart = timestamp;
    progressClearStartScale = currentScale;
    progressScale = currentScale;
    scheduleProgressFrame();
  }

  function pauseProgress() {
    if (progressPaused) return;
    progressPaused = true;
    progressPausedAt = performance.now();
  }

  function resumeProgress() {
    if (!progressPaused) return;
    progressPhaseStart += performance.now() - progressPausedAt;
    progressPaused = false;
    scheduleProgressFrame();
  }

  function syncProgressPause() {
    const modalOpen = Boolean(modalHost?.childElementCount);
    const viewerOpen = document.body?.classList.contains('viewer-open');
    const objectMenuOpen = Boolean(document.querySelector('.object-menu-panel'));
    if (modalOpen || viewerOpen || objectMenuOpen) pauseProgress();
    else resumeProgress();
  }

  function updateProgress(timestamp) {
    progressFrame = null;
    if (progressPaused) return;
    const phaseElapsed = timestamp - progressPhaseStart;

    if (progressPhase === 'clearing') {
      progressScale = getProgressScale(timestamp);
      if (phaseElapsed >= ACTIVITY_PROGRESS_CLEAR_DURATION) {
        progressPhase = 'filling';
        progressPhaseStart = timestamp;
        progressClearStartScale = 0;
        progressScale = 0;
      }
    } else {
      progressScale = getProgressScale(timestamp);
      if (phaseElapsed >= ACTIVITY_CAROUSEL_DURATION) {
        progressScale = 1;
        showSlide(activeIndex + 1);
        progressScale = progressPhase === 'clearing' ? progressClearStartScale : 0;
      }
    }

    progress.style.transform = `scaleX(${progressScale})`;
    scheduleProgressFrame();
  }

  function activateSlide(index, enterClass = null) {
    activeIndex = index;
    slides.forEach((slide, slideIndex) => {
      slide.hidden = slideIndex !== activeIndex;
    });
    switcherButtons.forEach((button, buttonIndex) => {
      const isActive = buttonIndex === activeIndex;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });
    title.textContent = slides[activeIndex].dataset.activityTitle;
    subtitle.textContent = slides[activeIndex].dataset.activitySubtitle;

    if (enterClass) {
      startCarouselAnimation(titleEntrance, enterClass, 0);
      startCarouselAnimation(subtitleEntrance, enterClass, 100);
      startCarouselAnimation(slides[activeIndex], enterClass, 200);
      startSlideCardAnimations(slides[activeIndex], enterClass, 220);
    }
  }

  function showSlide(index, animate = true) {
    const nextIndex = (index + slides.length) % slides.length;

    if (transitionTargetIndex === nextIndex) return;

    if (transitionTargetIndex !== null) {
      transitionToken += 1;
      transitionTargetIndex = null;
      clearCarouselAnimations();
    }

    if (!animate) {
      transitionToken += 1;
      transitionTargetIndex = null;
      clearCarouselAnimations();
      activateSlide(nextIndex);
      if (typeof onSlideActivate === 'function') onSlideActivate(nextIndex);
      startProgress();
      return;
    }

    if (nextIndex === activeIndex) {
      clearProgress();
      return;
    }

    const previousIndex = activeIndex;
    const token = ++transitionToken;
    transitionTargetIndex = nextIndex;
    clearCarouselAnimations();
    clearProgress();
    if (typeof onSlideActivate === 'function') onSlideActivate(nextIndex);

    const movingRight = nextIndex > previousIndex;
    const exitClass = movingRight
      ? 'activity-carousel-exit-to-left'
      : 'activity-carousel-exit-to-right';
    Promise.all([
      startCarouselAnimation(titleEntrance, exitClass, 0),
      startCarouselAnimation(subtitleEntrance, exitClass, 80),
      startCarouselAnimation(slides[previousIndex], exitClass, 160),
      ...startSlideCardAnimations(slides[previousIndex], exitClass, 160)
    ]).then(() => {
      if (token !== transitionToken) return;

      transitionTargetIndex = null;
      clearCarouselAnimations();
      const enterClass = movingRight
        ? 'activity-carousel-enter-from-right'
        : 'activity-carousel-enter-from-left';
      activateSlide(nextIndex, enterClass);
    });
  }

  function updateCarouselHeight() {
    if (!carousel.isConnected) return;

    const slideContainer = carousel.querySelector('.activity-carousel-slides');
    if (!slideContainer || !steamSlide) return;

    slideContainer.style.height = 'auto';
    let steamHeight = steamSlide.offsetHeight;
    if (steamSlide.hidden) {
      const previousStyles = {
        position: steamSlide.style.position,
        top: steamSlide.style.top,
        left: steamSlide.style.left,
        width: steamSlide.style.width,
        height: steamSlide.style.height,
        visibility: steamSlide.style.visibility,
        pointerEvents: steamSlide.style.pointerEvents
      };

      // Measure Steam off-flow without hiding the active Qzone slide and restarting its entrance animations.
      steamSlide.hidden = false;
      steamSlide.style.position = 'absolute';
      steamSlide.style.top = '0';
      steamSlide.style.left = '-10000px';
      steamSlide.style.width = `${slideContainer.clientWidth}px`;
      steamSlide.style.height = 'auto';
      steamSlide.style.visibility = 'hidden';
      steamSlide.style.pointerEvents = 'none';
      try {
        steamHeight = steamSlide.offsetHeight;
      } finally {
        Object.assign(steamSlide.style, previousStyles);
        steamSlide.hidden = true;
      }
    }
    slideContainer.style.height = `${Math.ceil(steamHeight)}px`;
  }

  function scheduleCarouselHeightUpdate() {
    if (heightUpdateFrame !== null) cancelAnimationFrame(heightUpdateFrame);
    heightUpdateFrame = requestAnimationFrame(() => {
      heightUpdateFrame = null;
      updateCarouselHeight();
    });
  }

  switcherButtons.forEach(button => {
    button.addEventListener('click', () => {
      showSlide(Number(button.dataset.activityTarget));
    }, { signal });
  });

  showSlide(activeIndex, false);
  const contentObserver = new MutationObserver(scheduleCarouselHeightUpdate);
  const modalObserver = modalHost
    ? new MutationObserver(syncProgressPause)
    : null;
  if (modalObserver) {
    modalObserver.observe(modalHost, { childList: true });
  }
  const viewerObserver = document.body
    ? new MutationObserver(syncProgressPause)
    : null;
  viewerObserver?.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('satin-object-menu-open', syncProgressPause, { signal });
  window.addEventListener('satin-object-menu-close', syncProgressPause, { signal });
  syncProgressPause();
  slides.forEach(slide => {
    const content = slide.querySelector('.activity-cards-list, .qzone-cards-list');
    if (content) {
      contentObserver.observe(content, {
        childList: true,
        subtree: true,
        characterData: true
      });
    }
  });
  window.addEventListener('resize', scheduleCarouselHeightUpdate, { signal, passive: true });
  signal.addEventListener('abort', () => {
    contentObserver.disconnect();
    modalObserver?.disconnect();
    viewerObserver?.disconnect();
    if (heightUpdateFrame !== null) cancelAnimationFrame(heightUpdateFrame);
    if (progressFrame !== null) cancelAnimationFrame(progressFrame);
    progressFrame = null;
  }, { once: true });
  scheduleCarouselHeightUpdate();
}

function initRecentActivities() {
  const steamContainer = document.getElementById('steam-games-list');
  const qzoneContainer = document.getElementById('qzone-status-list');
  if (!steamContainer && !qzoneContainer) return;

  if (activitiesAbortController) {
    activitiesAbortController.abort();
  }
  activitiesAbortController = new AbortController();
  const signal = activitiesAbortController.signal;

  if (steamContainer) steamContainer.innerHTML = renderSteamSkeleton();
  if (qzoneContainer) {
    qzoneContainer.innerHTML = `
      <div class="activity-card qzone-card contact-card activity-skeleton-card">
        <div class="activity-content">
          <div class="skeleton-line skeleton-title"></div>
          <div class="skeleton-line skeleton-sub"></div>
        </div>
      </div>
    `.repeat(3);
  }

  refreshActivityScrollAnimations();
  let qzoneLoaded = false;
  const ensureQzoneLoaded = () => {
    if (qzoneLoaded || !qzoneContainer) return;
    qzoneLoaded = true;
    loadQzonePosts(signal);
  };

  initActivityCarousel(signal, {
    onSlideActivate: (index) => {
      if (index === 1) ensureQzoneLoaded();
    }
  });
  if (steamContainer) loadSteamGames(signal);
}

/* ========== 首页 LOGO 共享四色 C² 丝绸调色板 ========== */
const HERO_SILK_LUT = (() => {
  const toGam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055);
  const lchToOklab = ([L, C, H]) => {
    const rad = (H * Math.PI) / 180;
    return [L, C * Math.cos(rad), C * Math.sin(rad)];
  };
  const oklabToRgbBytes = ([L, a, b]) => {
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;
    const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    const bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
    return [
      Math.round(Math.max(0, Math.min(1, toGam(r))) * 255),
      Math.round(Math.max(0, Math.min(1, toGam(g))) * 255),
      Math.round(Math.max(0, Math.min(1, toGam(bl))) * 255)
    ];
  };

  // 按顺序经过 #00FFCC #FF9999 #FFE92C #5E447B，消除互补色发灰与亮度突变
  const knots = [
    [0.885, 0.162, 171.3], // #00FFCC
    [0.835, 0.118, 250.0], // 天青过渡桥
    [0.805, 0.128,  18.0], // #FF9999
    [0.865, 0.150,  62.0], // 暖杏过渡桥
    [0.905, 0.168, 100.0], // #FFE92C
    [0.725, 0.128, 352.0], // 玫紫过渡桥
    [0.575, 0.118, 304.7], // #5E447B（轻柔提亮消除暗坑）
    [0.745, 0.132, 222.0]  // 蔚蓝青过渡桥
  ].map(lchToOklab);

  const lutSize = 256;
  const plateauWeight = 0.48; // 拉长四个主题色本身的驻留长度，同时保持 C² 连续过渡
  const lut = new Array(lutSize);
  for (let i = 0; i < lutSize; i += 1) {
    const t0 = i / lutSize;
    const t = t0 - (plateauWeight * Math.sin(8 * Math.PI * t0)) / (8 * Math.PI);
    const u = (((t % 1) + 1) % 1) * knots.length;
    const idx = Math.floor(u);
    const f = u - idx;
    const f2 = f * f;
    const f3 = f2 * f;
    const b0 = (1 - 3 * f + 3 * f2 - f3) / 6;
    const b1 = (4 - 6 * f2 + 3 * f3) / 6;
    const b2 = (1 + 3 * f + 3 * f2 - 3 * f3) / 6;
    const b3 = f3 / 6;
    const n = knots.length;
    const p0 = knots[(idx - 1 + n) % n];
    const p1 = knots[idx % n];
    const p2 = knots[(idx + 1) % n];
    const p3 = knots[(idx + 2) % n];
    lut[i] = oklabToRgbBytes([
      b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0],
      b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1],
      b0 * p0[2] + b1 * p1[2] + b2 * p2[2] + b3 * p3[2]
    ]);
  }
  return lut;
})();

function sampleHeroSilkRgb(t01) {
  const wrapped = ((t01 % 1) + 1) % 1;
  return HERO_SILK_LUT[Math.floor(wrapped * HERO_SILK_LUT.length) % HERO_SILK_LUT.length];
}

function sampleHeroSilk(t01) {
  const [r, g, b] = sampleHeroSilkRgb(t01);
  return `rgb(${r},${g},${b})`;
}

/* ========== 首页 LOGO 点击 3D 空间飘带转场（跳转至关于我） ========== */
let activeLogoRibbonTransition = null;

function measureScrollbarWidth() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:-9999px;width:100px;height:100px;overflow:scroll;visibility:hidden;pointer-events:none;';
  document.documentElement.appendChild(probe);
  const sbw = Math.max(0, probe.offsetWidth - probe.clientWidth);
  probe.remove();
  return sbw;
}

function createScrollLocker() {
  let locked = false;
  let savedPaddingRight = '';
  let savedSbwVar = '';
  let reservedWidth = 0;
  const blockKeys = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ', 'Spacebar']);
  const onWheel = (e) => { if (locked) e.preventDefault(); };
  const onTouchMove = (e) => { if (locked) e.preventDefault(); };
  const onKeyDown = (e) => {
    if (!locked) return;
    if (blockKeys.has(e.key) && !e.target?.closest?.('input, textarea, select')) {
      e.preventDefault();
    }
  };
  const applyOverflow = () => {
    const html = document.documentElement;
    if (window.scrollY !== 0) window.scrollTo({ top: 0, behavior: 'instant' });
    html.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    // 用 padding-right 精确补偿被隐藏的滚动条宽度，确保锁定与解锁瞬间页面零左右跳动
    if (reservedWidth > 0) {
      html.style.paddingRight = `${reservedWidth}px`;
      html.style.setProperty('--logo-ribbon-sbw', `${reservedWidth}px`);
    }
  };
  return {
    lock() {
      if (!locked) {
        locked = true;
        const html = document.documentElement;
        savedPaddingRight = html.style.paddingRight;
        savedSbwVar = html.style.getPropertyValue('--logo-ribbon-sbw');
        const currentSbw = Math.max(0, window.innerWidth - html.clientWidth);
        const probeSbw = measureScrollbarWidth();
        reservedWidth = currentSbw > 0 ? currentSbw : probeSbw;
        window.addEventListener('wheel', onWheel, { passive: false });
        window.addEventListener('touchmove', onTouchMove, { passive: false });
        window.addEventListener('keydown', onKeyDown, { passive: false });
      }
      applyOverflow();
    },
    enforce() {
      if (locked) applyOverflow();
    },
    unlock() {
      if (!locked) return;
      locked = false;
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKeyDown);
      const html = document.documentElement;
      html.style.overflow = '';
      document.body.style.overflow = '';
      html.style.paddingRight = savedPaddingRight;
      if (savedSbwVar) html.style.setProperty('--logo-ribbon-sbw', savedSbwVar);
      else html.style.removeProperty('--logo-ribbon-sbw');
    }
  };
}

function startHeroLogoRibbonTransition(sourceRect, initialColorPhase, startNow, initialHoverSec) {
  if (activeLogoRibbonTransition) return;

  const TARGET_URL = '/pages/aboutme.html';
  const isReduced =
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) ||
    document.documentElement.classList.contains('disable-animation');

  if (isReduced) {
    if (typeof window.navigateTo === 'function') {
      window.navigateTo(TARGET_URL);
    } else {
      window.location.href = TARGET_URL;
    }
    return;
  }

  const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
  const vh = window.innerHeight || document.documentElement.clientHeight || 720;
  const focal = Math.max(vw, vh) * 0.92;
  const dpr = Math.min(2.5, Math.max(1, window.devicePixelRatio || 1));
  const glowDpr = Math.min(0.65, dpr); // 柔光层低分辨率渲染，大幅降低首帧 blur 分配卡顿且观感一致

  // 起点精确匹配首页 SDG 半环
  const ringScale = (sourceRect?.width || 93.75) / 375;
  const ringCx = sourceRect
    ? sourceRect.left + sourceRect.width * 0.5 - vw * 0.5
    : 0;
  const ringCy = sourceRect
    ? sourceRect.top + sourceRect.height * 0.5 - vh * 0.5
    : -vh * 0.08;
  const ringR = 151.05 * ringScale;
  const ringW = 53.7 * ringScale;
  const startRad = (-54.74 * Math.PI) / 180;
  const spanRad = (250.82 * Math.PI) / 180;
  const endRad = startRad - spanRad; // +54.44°（右下末端）
  const ringArcLen = ringR * spanRad;
  const headX = ringCx + ringR * Math.cos(endRad);
  const headY = ringCy + ringR * Math.sin(endRad);
  // SDG 半环右下末端（+54.44°）的精确逆时针切线方向（朝右上约 35.6°）
  const tanX = Math.sin(endRad);
  const tanY = -Math.cos(endRad);

  // 目标前景缩放：使单跨有理贝塞尔曲线扫过「嗨，我是缎金SatinAu」时无上下露字并持续逼近屏幕
  const approxH1Px = Math.max(40, Math.min(72, vw * 0.06));
  const h1HalfW = Math.min(vw * 0.44, approxH1Px * 4.8);
  const yTitle = -approxH1Px * 0.21; // 精确对准 aboutme #scene-1 标题行垂直中心
  const targetFgWidthPx = approxH1Px * 2.42;
  const targetFgScale = Math.max(4.0, Math.min(14.0, targetFgWidthPx / Math.max(8, ringW)));
  const zFgMid = focal * (1 - 1 / targetFgScale);
  const zFgExit = Math.min(focal * 0.935, zFgMid + focal * 0.025);
  const maxRibbonLen = Math.min(Math.max(ringArcLen * 2.8, Math.max(vw, vh) * 0.34), Math.min(vw * 0.40, 520));

  // 单跨 C∞ 六次有理贝塞尔（Z 轴俯瞰呈椭圆形环绕、两端微微上翘、两次拐弯上下幅度极小）：
  const sX = h1HalfW / 345.6;
  const xExit = vw * 0.54 + maxRibbonLen * 0.96;
  const tLen = Math.max(80, Math.min(168, ringR * 4.4));
  const bezierPts = [
    [headX, headY, 0],
    [headX + tLen * tanX, headY + tLen * tanY, -0.34 * focal],
    [-60 * sX, -32 * sX, -1.28 * focal],
    [-1080 * sX, -28 * sX, zFgMid * 1.005],
    [-260 * sX, yTitle - 1 * sX, zFgMid * 1.01],
    [440 * sX, yTitle - 12 * sX, zFgMid * 1.016],
    [xExit, yTitle - 195 * sX, zFgExit]
  ];
  const bezierWeights = [1.0, 1.85, 1.25, 4.0, 5.8, 3.2, 1.0];

  function evalRationalBezier(t) {
    const s = 1 - t;
    const pts = bezierPts.map((pt, idx) => {
      const w = bezierWeights[idx];
      return [pt[0] * w, pt[1] * w, pt[2] * w, w];
    });
    for (let r = 1; r < pts.length; r += 1) {
      for (let i = 0; i < pts.length - r; i += 1) {
        pts[i][0] = s * pts[i][0] + t * pts[i + 1][0];
        pts[i][1] = s * pts[i][1] + t * pts[i + 1][1];
        pts[i][2] = s * pts[i][2] + t * pts[i + 1][2];
        pts[i][3] = s * pts[i][3] + t * pts[i + 1][3];
      }
    }
    const invW = 1 / pts[0][3];
    return [pts[0][0] * invW, pts[0][1] * invW, pts[0][2] * invW];
  }

  function project(pt) {
    const zClamped = Math.min(focal * 0.945, Math.max(-focal * 0.85, pt[2]));
    const sc = focal / (focal - zClamped);
    return {
      x: vw * 0.5 + pt[0] * sc,
      y: vh * 0.5 + pt[1] * sc,
      z: zClamped,
      sc
    };
  }

  function evalOrbitWorldPoint(u) {
    const [sx, sy, z] = evalRationalBezier(u);
    const k = (focal - z) / focal;
    return [sx * k, sy * k, z];
  }

  // 采样连续轨道：分离几何弧长表（保持飘带空间长度稳定）与速率时间表（前后纵向放慢、横向掠过加快）
  const rawSamples = 320;
  const rawPts = new Array(rawSamples + 1);
  const rawProjs = new Array(rawSamples + 1);
  for (let i = 0; i <= rawSamples; i += 1) {
    const wp = evalOrbitWorldPoint(i / rawSamples);
    rawPts[i] = wp;
    rawProjs[i] = project(wp);
  }
  const cumLen = [0];
  let iRightApex = 0;
  let maxRightX = -Infinity;
  let iLeftApex = 0;
  let minLeftX = Infinity;
  for (let i = 0; i <= rawSamples; i += 1) {
    const sx = rawProjs[i].x;
    if (i < rawSamples * 0.35 && sx > maxRightX) {
      maxRightX = sx;
      iRightApex = i;
    }
    if (sx < minLeftX) {
      minLeftX = sx;
      iLeftApex = i;
    }
  }
  const uRight = iRightApex / rawSamples;
  const uLeft = iLeftApex / rawSamples;

  const timeCum = [0];
  for (let i = 1; i <= rawSamples; i += 1) {
    const uMid = (i - 0.5) / rawSamples;
    const pa = rawProjs[i - 1];
    const pb = rawProjs[i];
    const absDx = Math.abs(pb.x - pa.x);
    const absDy = Math.abs(pb.y - pa.y);
    const absDz = Math.abs(pb.z - pa.z);
    const dsScreen = Math.hypot(absDx, absDy);
    cumLen.push(cumLen[i - 1] + Math.max(0.5, dsScreen + absDz * 0.14));
    // 均衡「快 - 慢 - 快 - 慢 - 快」：以左右极值点为中心的平滑高斯减速窗，使两侧纵深减速时长与出弯加速对称
    const stepLen = dsScreen + absDz * 0.10;
    const rightBell = 2.0 * Math.exp(-Math.pow((uMid - (uRight + 0.01)) / 0.064, 2));
    const leftBell = 2.4 * Math.exp(-Math.pow((uMid - uLeft) / 0.066, 2));
    const lateralFrac = absDx / (absDx + absDz * 0.45 + 1e-4);
    const zHint = 0.35 * Math.pow(1 - lateralFrac, 2);
    // 左弯拐出后采用二次平滑加速（出弯柔和不突兀，飞出屏幕阶段持续更快）
    const postT = Math.max(0, Math.min(1, (uMid - (uLeft + 0.06)) / 0.34));
    const exitSpeedMult = 1 - 0.50 * postT * postT;
    const weight = (0.38 + zHint + rightBell + leftBell) * exitSpeedMult;
    timeCum.push(timeCum[i - 1] + Math.max(0.25, stepLen * weight));
  }
  const splineTotalLen = cumLen[rawSamples];
  const timeTotal = timeCum[rawSamples];
  const pathTotalLen = ringArcLen + splineTotalLen;

  function timeProgressToHeadS(p) {
    const targetT = Math.max(0, Math.min(timeTotal, timeTotal * p));
    let lo = 0;
    let hi = rawSamples;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (timeCum[mid] <= targetT) lo = mid;
      else hi = mid;
    }
    const span = timeCum[hi] - timeCum[lo] || 1;
    const f = (targetT - timeCum[lo]) / span;
    const geoLen = cumLen[lo] + (cumLen[hi] - cumLen[lo]) * f;
    return ringArcLen + geoLen;
  }

  function samplePath3D(s) {
    if (s <= 0) {
      return [ringCx + ringR * Math.cos(startRad), ringCy + ringR * Math.sin(startRad), 0];
    }
    if (s <= ringArcLen) {
      const th = startRad - (s / ringArcLen) * spanRad;
      return [ringCx + ringR * Math.cos(th), ringCy + ringR * Math.sin(th), 0];
    }
    const target = Math.min(splineTotalLen, s - ringArcLen);
    let lo = 0;
    let hi = rawSamples;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cumLen[mid] <= target) lo = mid;
      else hi = mid;
    }
    const span = cumLen[hi] - cumLen[lo] || 1;
    const f = (target - cumLen[lo]) / span;
    const a = rawPts[lo];
    const b = rawPts[hi];
    return [
      a[0] + (b[0] - a[0]) * f,
      a[1] + (b[1] - a[1]) * f,
      a[2] + (b[2] - a[2]) * f
    ];
  }

  // 3D 带壁方向向量：C 环段保持径向宽度，进入空间轨道后平滑过渡至竖直 (0,1,0)，彻底避免急弯处 2D 法线翻折/扭曲
  const radEndX = Math.cos(endRad);
  const radEndY = Math.sin(endRad);
  function sampleWidthDir3D(s) {
    if (s <= ringArcLen) {
      const th = startRad - (Math.max(0, s) / ringArcLen) * spanRad;
      return [Math.cos(th), Math.sin(th), 0];
    }
    const uBlend = Math.min(1, (s - ringArcLen) / (ringArcLen * 0.65));
    const ease = uBlend * uBlend * (3 - 2 * uBlend);
    const wx = radEndX * (1 - ease);
    const wy = radEndY * (1 - ease) + ease;
    const wl = Math.hypot(wx, wy) || 1;
    return [wx / wl, wy / wl, 0];
  }

  // 前端向右上推进的揭示梯度（匹配后半段直线斜率）
  const fgStart = rawProjs[Math.round(rawSamples * 0.62)];
  const fgEnd = rawProjs[Math.round(rawSamples * 0.88)];
  const swDx = fgEnd.x - fgStart.x;
  const swDy = fgEnd.y - fgStart.y;
  const swLen = Math.hypot(swDx, swDy) || 1;
  const ux = swDx / swLen;
  const uy = swDy / swLen;
  const sweepGradDeg = (Math.atan2(ux, -uy) * 180) / Math.PI;
  const cornerDots = [0, vw * ux, vh * uy, vw * ux + vh * uy];
  const minCornerDot = Math.min(...cornerDots);
  const cornerDotSpan = Math.max(...cornerDots) - minCornerDot || 1;

  // 双层前后景 Canvas：backCanvas 位于旧首页下方，frontCanvas 位于新页面上方
  const createCanvas = (cls, ratio) => {
    const c = document.createElement('canvas');
    c.className = `hero-ribbon-transition-canvas ${cls}`;
    c.width = Math.round(vw * ratio);
    c.height = Math.round(vh * ratio);
    const ctx = c.getContext('2d');
    if (ctx) ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { canvas: c, ctx };
  };
  const backGlow = createCanvas('is-back-glow', glowDpr);
  const backMain = createCanvas('is-back', dpr);
  const frontGlow = createCanvas('is-front-glow', glowDpr);
  const frontMain = createCanvas('is-front', dpr);
  if (!backMain.ctx || !frontMain.ctx) {
    if (typeof window.navigateTo === 'function') window.navigateTo(TARGET_URL);
    return;
  }

  document.body.appendChild(backGlow.canvas);
  document.body.appendChild(backMain.canvas);
  document.body.appendChild(frontGlow.canvas);
  document.body.appendChild(frontMain.canvas);
  document.body.classList.add('is-logo-ribbon-active', 'is-logo-ribbon-holding');

  const scrollLocker = createScrollLocker();
  scrollLocker.lock();

  let domSwapped = false;
  let animFinished = false;
  let startedPageFade = false;
  let startedSubEnter = false;
  let maxRevealPct = -20;
  let placeholderEl = null;
  let rafId = null;
  let safetyTimer = null;
  let subEnterTimer = null;
  let resolveSwapReady = null;
  const swapReadyPromise = new Promise((resolve) => {
    resolveSwapReady = resolve;
  });

  function applyRevealMask(el, pct) {
    if (!el) return;
    const h1El = el.querySelector('#scene-1 h1') || el.querySelector('h1');
    if (!h1El) return;
    if (pct >= 112) {
      h1El.style.removeProperty('-webkit-mask-image');
      h1El.style.removeProperty('mask-image');
      h1El.style.removeProperty('opacity');
      return;
    }
    if (pct <= -10) {
      h1El.style.setProperty('-webkit-mask-image', 'linear-gradient(transparent, transparent)');
      h1El.style.setProperty('mask-image', 'linear-gradient(transparent, transparent)');
      h1El.style.setProperty('opacity', '0');
      return;
    }
    // 仅对「嗨，我是缎金SatinAu」标题行做硬朗遮挡揭示，下面一行单独动画浮现
    const edgePct = pct.toFixed(2);
    const softPct = Math.max(0, pct - 1.2).toFixed(2);
    const maskVal = `linear-gradient(${sweepGradDeg.toFixed(1)}deg, #000 ${softPct}%, transparent ${edgePct}%)`;
    h1El.style.setProperty('-webkit-mask-image', maskVal);
    h1El.style.setProperty('mask-image', maskVal);
    h1El.style.setProperty('opacity', '1');
  }

  function ensurePlaceholder() {
    if (domSwapped || placeholderEl) return;
    placeholderEl = document.createElement('div');
    placeholderEl.className = 'hero-ribbon-scene-placeholder';
    placeholderEl.innerHTML = '<h1>嗨，我是缎金SatinAu</h1><p>男生，学生，ISTJ，就这样</p>';
    applyRevealMask(placeholderEl, maxRevealPct);
    document.body.appendChild(placeholderEl);
  }

  function getRevealTarget() {
    if (domSwapped) return document.getElementById('scroll-sequence');
    return placeholderEl;
  }

  function tryUnlockScroll() {
    if (!animFinished || !domSwapped) return;
    const readyPromise = window.__aboutMeReadyPromise;
    if (!readyPromise || typeof readyPromise.then !== 'function') {
      scrollLocker.unlock();
      return;
    }
    let settled = false;
    const release = () => {
      if (settled) return;
      settled = true;
      if (safetyTimer) {
        clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      scrollLocker.unlock();
    };
    readyPromise.then(release, release);
    safetyTimer = setTimeout(release, 8000);
  }

  // 启动无通用加载动画的并行路由拉取
  if (typeof window.navigateTo === 'function') {
    window.navigateTo(TARGET_URL, {
      skipDefaultTransition: true,
      beforeDomSwap: () => swapReadyPromise,
      onDomSwapped: () => {
        domSwapped = true;
        document.body.classList.remove('is-logo-ribbon-active', 'is-logo-ribbon-exiting');
        scrollLocker.enforce();
        if (placeholderEl) {
          placeholderEl.remove();
          placeholderEl = null;
        }
        const seq = document.getElementById('scroll-sequence');
        if (seq) {
          applyRevealMask(seq, animFinished ? 120 : maxRevealPct);
        }
        tryUnlockScroll();
      }
    });
  } else {
    window.location.href = TARGET_URL;
    return;
  }

  // 过渡时长与阶段（总时长等比加速至 1.90s，各阶段相对比例保持完全一致）
  const TOTAL_DURATION = 1900;
  const FADE_START_AT = 0.32;    // 绕到后方半圈后再平滑淡出旧首页其他元素
  const SWAP_RELEASE_AT = 0.58;  // 左侧纵深回返阶段挂载新 DOM
  const SUB_ENTER_AT = 0.86;     // 标题行即将完全带出时，副标题「男生，学生，ISTJ，就这样」柔和浮现
  const startTime = typeof startNow === 'number' ? startNow : performance.now();
  const baseColorPhase = initialColorPhase || 0;
  const hoverElapsedBase = typeof initialHoverSec === 'number' ? initialHoverSec : 0;
  const TRANS_COLOR_SPEED = 0.24; // 与 hover 流光角速度严格一致，点击衔接无顿挫
  const halfW3D = ringW * 0.5;   // 刚性等宽 3D 带宽，屏幕宽度仅由真实透视 sc 决定

  const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;

  function drawRibbonSlices(ctx, slices) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.65;
    for (let i = 0; i < slices.length; i += 1) {
      const s = slices[i];
      ctx.fillStyle = s.color;
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = s.alpha;
      ctx.beginPath();
      ctx.moveTo(s.x0L, s.y0L);
      ctx.lineTo(s.x0R, s.y0R);
      ctx.lineTo(s.x1R, s.y1R);
      ctx.lineTo(s.x1L, s.y1L);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function clearAll() {
    backMain.ctx.clearRect(0, 0, vw, vh);
    frontMain.ctx.clearRect(0, 0, vw, vh);
    if (backGlow.ctx) backGlow.ctx.clearRect(0, 0, vw, vh);
    if (frontGlow.ctx) frontGlow.ctx.clearRect(0, 0, vw, vh);
  }

  function renderFrame(progress, elapsedSec) {
    clearAll();

    const p = progress * 0.90 + easeInOutSine(progress) * 0.10;
    const headS = timeProgressToHeadS(p);

    // 飘带长度从原始半环无缝拉长为刚性等宽几何带，宽度保持固有 3D 等宽并随透视近大远小
    const stretchT = Math.min(1, progress / 0.22);
    const targetLen = ringArcLen + (maxRibbonLen - ringArcLen) * easeInOutSine(stretchT);
    const tailS = Math.max(0, headS - targetLen);
    const visLen = Math.max(1, headS - tailS);

    const sampleCount = 128;
    const projs = new Array(sampleCount + 1);
    const leftPts = new Array(sampleCount + 1);
    const rightPts = new Array(sampleCount + 1);
    for (let i = 0; i <= sampleCount; i += 1) {
      const sPos = tailS + visLen * (i / sampleCount);
      const cp = samplePath3D(sPos);
      const wd = sampleWidthDir3D(sPos);
      // 沿真实 3D 带壁向量偏移并分别投影，拐角处绝不出现 2D 法线反转导致的折叠扭曲
      const pTop = project([cp[0] + wd[0] * halfW3D, cp[1] + wd[1] * halfW3D, cp[2] + wd[2] * halfW3D]);
      const pBot = project([cp[0] - wd[0] * halfW3D, cp[1] - wd[1] * halfW3D, cp[2] - wd[2] * halfW3D]);
      projs[i] = project(cp);
      leftPts[i] = [pTop.x, pTop.y];
      rightPts[i] = [pBot.x, pBot.y];
    }

    // 揭示采样点靠向带尾（0.34），确保「嗨」字左上角在被更宽的前侧圆带完全扫过前保持遮挡
    const wake = projs[Math.round(sampleCount * 0.34)];
    if (progress >= 0.50 && wake.z > zFgMid * 0.65) {
      ensurePlaceholder();
      const rawPct = (((wake.x * ux + wake.y * uy) - minCornerDot) / cornerDotSpan) * 100;
      maxRevealPct = Math.max(maxRevealPct, rawPct);
      if (progress > 0.90) {
        maxRevealPct = Math.max(maxRevealPct, 118);
      }
      applyRevealMask(getRevealTarget(), maxRevealPct);
    } else if (domSwapped) {
      applyRevealMask(getRevealTarget(), maxRevealPct);
    }

    const colorPeriod = Math.max(ringArcLen, visLen * 0.92);
    // 首段 0.22s 内从 hover 弧长映射平滑过渡到线性色带，消除点击切换瞬间的色彩跳变
    const warpMix = Math.max(0, 1 - elapsedSec / 0.22);
    const hoverSec = hoverElapsedBase + elapsedSec;
    const hoverK = 0.36 + 0.08 * Math.sin(hoverSec * 1.7);
    const backSlices = [];
    const frontSlices = [];
    for (let i = 0; i < sampleCount; i += 1) {
      const fMid = (i + 0.5) / sampleCount;
      const sMid = tailS + visLen * fMid;
      const zAvg = (projs[i].z + projs[i + 1].z) * 0.5;
      const depthNorm = zAvg < 0 ? Math.min(1, -zAvg / (0.74 * focal)) : 0;

      const uNorm = sMid / colorPeriod;
      const warpedU = uNorm + (hoverK * Math.sin(2 * Math.PI * uNorm)) / (2 * Math.PI) + 0.015 * Math.sin(4 * Math.PI * uNorm - hoverSec * 2.3);
      const colorT = uNorm + (warpedU - uNorm) * warpMix - baseColorPhase - elapsedSec * TRANS_COLOR_SPEED;
      const [cr, cg, cb] = sampleHeroSilkRgb(colorT);
      const dim = 1 - depthNorm * 0.24;
      const color = `rgb(${Math.round(cr * dim)},${Math.round(cg * dim)},${Math.round(cb * dim)})`;
      const alpha = zAvg < 0 ? 1 - depthNorm * 0.28 : 1;

      const slice = {
        z: zAvg,
        color,
        alpha,
        x0L: leftPts[i][0],
        y0L: leftPts[i][1],
        x0R: rightPts[i][0],
        y0R: rightPts[i][1],
        x1L: leftPts[i + 1][0],
        y1L: leftPts[i + 1][1],
        x1R: rightPts[i + 1][0],
        y1R: rightPts[i + 1][1]
      };

      // z < -6 绘制在旧首页文字后方；起始环与前端段绘制在前景上方
      if (zAvg < -6) backSlices.push(slice);
      else frontSlices.push(slice);
    }

    backSlices.sort((s1, s2) => s1.z - s2.z);
    frontSlices.sort((s1, s2) => s1.z - s2.z);

    drawRibbonSlices(backMain.ctx, backSlices);
    if (backGlow.ctx) drawRibbonSlices(backGlow.ctx, backSlices);
    drawRibbonSlices(frontMain.ctx, frontSlices);
    if (frontGlow.ctx) drawRibbonSlices(frontGlow.ctx, frontSlices);
  }

  function finishTransition() {
    animFinished = true;
    rafId = null;
    backGlow.canvas.remove();
    backMain.canvas.remove();
    frontGlow.canvas.remove();
    frontMain.canvas.remove();
    document.body.classList.remove('is-logo-ribbon-active', 'is-logo-ribbon-exiting', 'is-logo-ribbon-holding');
    const seq = document.getElementById('scroll-sequence');
    if (seq) applyRevealMask(seq, 120);
    if (domSwapped && placeholderEl) {
      placeholderEl.remove();
      placeholderEl = null;
    }
    if (subEnterTimer) clearTimeout(subEnterTimer);
    subEnterTimer = setTimeout(() => {
      document.body.classList.remove('is-aboutme-sub-entering');
      subEnterTimer = null;
    }, 560);
    activeLogoRibbonTransition = null;
    tryUnlockScroll();
  }

  function tick(now) {
    const elapsedMs = Math.max(0, now - startTime);
    const progress = Math.min(1, elapsedMs / TOTAL_DURATION);

    // 绕到后方半圈后再平滑淡出旧首页其他元素
    if (progress >= FADE_START_AT && !startedPageFade) {
      startedPageFade = true;
      document.body.classList.add('is-logo-ribbon-exiting');
    }

    if (progress >= SWAP_RELEASE_AT && resolveSwapReady) {
      const done = resolveSwapReady;
      resolveSwapReady = null;
      done();
    }

    if (progress >= SUB_ENTER_AT && !startedSubEnter) {
      startedSubEnter = true;
      document.body.classList.add('is-aboutme-sub-entering');
    }

    renderFrame(progress, elapsedMs / 1000);

    if (progress < 1) {
      rafId = requestAnimationFrame(tick);
    } else {
      finishTransition();
    }
  }

  activeLogoRibbonTransition = { cancel: finishTransition };
  renderFrame(0, 0);
  rafId = requestAnimationFrame(tick);
}

/* ========== 首页 LOGO Hover 逆时针半环流光 ========== */
let heroLogoHoverCleanup = null;

function initHeroLogoHover() {
  if (heroLogoHoverCleanup) {
    heroLogoHoverCleanup();
    heroLogoHoverCleanup = null;
  }

  const titleRow = document.querySelector('body#index-page .title-row');
  const heroLogo = titleRow?.querySelector('.hero-logo');
  const introScreen = titleRow?.closest('.intro-screen');
  if (!titleRow || !heroLogo) return;

  // 创建双层 Canvas（柔光位于 SVG 下方，丝带主环位于 SVG 上方，空闲时完全清空）
  const createFlowCanvas = (variantClass) => {
    const canvas = document.createElement('canvas');
    canvas.className = `hero-sdg-flow-canvas ${variantClass}`;
    canvas.setAttribute('aria-hidden', 'true');
    return canvas;
  };

  let glowCanvas = titleRow.querySelector('.hero-sdg-flow-glow');
  if (!glowCanvas) {
    glowCanvas = createFlowCanvas('hero-sdg-flow-glow');
    titleRow.insertBefore(glowCanvas, heroLogo);
  }
  let ringCanvas = titleRow.querySelector('.hero-sdg-flow-ring');
  if (!ringCanvas) {
    ringCanvas = createFlowCanvas('hero-sdg-flow-ring');
    titleRow.appendChild(ringCanvas);
  }

  const glowCtx = glowCanvas.getContext('2d');
  const ringCtx = ringCanvas.getContext('2d');
  if (!ringCtx) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const sdgRingGroup = heroLogo.querySelector('#hero-sdg-ring');
  let heroDefs = heroLogo.querySelector('defs');
  let createdDefs = false;
  if (!heroDefs) {
    heroDefs = document.createElementNS(SVG_NS, 'defs');
    heroLogo.insertBefore(heroDefs, heroLogo.firstChild);
    createdDefs = true;
  }

  // 在原 SVG 内同步裁切被流光覆盖的 SDG 扇区，避免任何 DPR/抗锯齿或收窄处露出残边
  const CUT_MASK_ID = 'hero-sdg-cut-mask';
  const CUT_ARC_D = 'M 799.27 77.31 A 151.05 151.05 0 1 0 799.91 321.25';
  const CUT_PAD_DEG = 0.74;
  const CUT_SPAN_DEG = 252.3;
  const CUT_INSET_DEG = 0.18;

  let cutMaskEl = heroDefs.querySelector(`#${CUT_MASK_ID}`);
  if (!cutMaskEl) {
    cutMaskEl = document.createElementNS(SVG_NS, 'mask');
    cutMaskEl.setAttribute('id', CUT_MASK_ID);
    cutMaskEl.setAttribute('maskUnits', 'userSpaceOnUse');
    cutMaskEl.setAttribute('x', '0');
    cutMaskEl.setAttribute('y', '0');
    cutMaskEl.setAttribute('width', '1500');
    cutMaskEl.setAttribute('height', '400');

    const baseRect = document.createElementNS(SVG_NS, 'rect');
    baseRect.setAttribute('x', '0');
    baseRect.setAttribute('y', '0');
    baseRect.setAttribute('width', '1500');
    baseRect.setAttribute('height', '400');
    baseRect.setAttribute('fill', 'white');
    cutMaskEl.appendChild(baseRect);
    heroDefs.appendChild(cutMaskEl);
  }

  const cutPaths = [];
  let cutTotalLen = 0;

  function ensureCutPathCount(count) {
    while (cutPaths.length < count) {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', CUT_ARC_D);
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', 'black');
      p.setAttribute('stroke-width', '60');
      p.setAttribute('stroke-linecap', 'butt');
      p.setAttribute('stroke-dasharray', '0 2000');
      p.setAttribute('stroke-dashoffset', '0');
      cutMaskEl.appendChild(p);
      cutPaths.push(p);
    }
    if (!cutTotalLen && cutPaths[0] && typeof cutPaths[0].getTotalLength === 'function') {
      cutTotalLen = cutPaths[0].getTotalLength();
    }
    if (!cutTotalLen) {
      cutTotalLen = 151.05 * ((CUT_SPAN_DEG * Math.PI) / 180);
    }
  }

  function applyCutMask(activeSegments) {
    if (!sdgRingGroup) return;
    if (!activeSegments.length) {
      sdgRingGroup.removeAttribute('mask');
      for (let i = 0; i < cutPaths.length; i += 1) {
        cutPaths[i].setAttribute('stroke-dasharray', '0 2000');
      }
      return;
    }

    ensureCutPathCount(activeSegments.length);
    let anyDrawn = false;

    for (let i = 0; i < cutPaths.length; i += 1) {
      const seg = activeSegments[i];
      if (!seg || seg.end - seg.start <= 0.05) {
        cutPaths[i].setAttribute('stroke-dasharray', '0 2000');
        continue;
      }

      const cutStartDeg = seg.start <= 0.05
        ? 0
        : CUT_PAD_DEG + (seg.start / 100) * SPAN_DEG + CUT_INSET_DEG;
      const cutEndDeg = seg.end >= 99.95
        ? CUT_SPAN_DEG
        : CUT_PAD_DEG + (seg.end / 100) * SPAN_DEG - CUT_INSET_DEG;

      if (cutEndDeg <= cutStartDeg) {
        cutPaths[i].setAttribute('stroke-dasharray', '0 2000');
        continue;
      }

      const startLen = (cutStartDeg / CUT_SPAN_DEG) * cutTotalLen;
      const segLen = ((cutEndDeg - cutStartDeg) / CUT_SPAN_DEG) * cutTotalLen;
      cutPaths[i].setAttribute(
        'stroke-dasharray',
        `${segLen.toFixed(2)} ${(cutTotalLen * 2).toFixed(2)}`
      );
      cutPaths[i].setAttribute('stroke-dashoffset', `${(-startLen).toFixed(2)}`);
      anyDrawn = true;
    }

    if (anyDrawn) {
      sdgRingGroup.setAttribute('mask', `url(#${CUT_MASK_ID})`);
    } else {
      sdgRingGroup.removeAttribute('mask');
    }
  }

  // 复用共享的 C² 周期 OKLab 三次 B 样条调色板（#00FFCC #FF9999 #FFE92C #5E447B）
  const sampleSilk = sampleHeroSilk;

  // 几何与动画常量（保持圆环物理宽度恒定，通过弧长映射让内部色带上下短、中间长并首尾严格相接）
  const START_SVG_RAD = (-54.74 * Math.PI) / 180;
  const SPAN_DEG = 250.82;
  const SPAN_RAD = (SPAN_DEG * Math.PI) / 180;
  const BOX_VIEWBOX = 375; // 25% * 1500
  const R_MID_VB = 151.05;
  const RING_HALF_W_VB = 26.85; // 覆盖 r=124.20..177.90，与原始 SDG 环宽完全一致
  const COLOR_SPAN = 1; // 整段半环恰好对应 1 个完整周期，首端 u=0 与末端 u=1 颜色与进度严格首尾相接
  const GROW_DURATION = 540;
  const DRAIN_DURATION = 460;
  const MIN_SEGMENT_DURATION = 150;
  const MERGE_TOLERANCE = 0.36;
  const COLOR_SPEED = 0.24; // 约 4.17s/圈，匀速逆时针流淌

  const abortController = new AbortController();
  const { signal } = abortController;
  const reducedMotionQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  let segments = [];
  let rafId = null;
  let pointerInside = false;
  let isActive = false;
  let introReady = false;
  let introGeneration = 0;
  let flowStartTime = 0;
  let lastRingSize = 0;
  let lastGlowSize = 0;
  let ringCssSize = 0;
  let glowCssSize = 0;
  let needsCanvasResize = true;

  const isMotionReduced = () =>
    Boolean(reducedMotionQuery?.matches) ||
    document.documentElement.classList.contains('disable-animation');

  const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);
  const easeInOutCubic = (t) =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  function syncCanvasSize() {
    if (!needsCanvasResize && ringCssSize > 0) return;
    needsCanvasResize = false;
    const rect = ringCanvas.getBoundingClientRect();
    const cssSize = rect.width || 93.75;
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    const glowDpr = Math.min(1.5, dpr);

    const targetRingPx = Math.max(1, Math.round(cssSize * dpr));
    if (targetRingPx !== lastRingSize || Math.abs(cssSize - ringCssSize) > 0.25) {
      lastRingSize = targetRingPx;
      ringCssSize = cssSize;
      ringCanvas.width = targetRingPx;
      ringCanvas.height = targetRingPx;
      ringCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    if (glowCtx) {
      const targetGlowPx = Math.max(1, Math.round(cssSize * glowDpr));
      if (targetGlowPx !== lastGlowSize || Math.abs(cssSize - glowCssSize) > 0.25) {
        lastGlowSize = targetGlowPx;
        glowCssSize = cssSize;
        glowCanvas.width = targetGlowPx;
        glowCanvas.height = targetGlowPx;
        glowCtx.setTransform(glowDpr, 0, 0, glowDpr, 0, 0);
      }
    }
  }

  function clearCanvases() {
    if (ringCssSize) ringCtx.clearRect(0, 0, ringCssSize, ringCssSize);
    else ringCtx.clearRect(0, 0, ringCanvas.width, ringCanvas.height);
    if (glowCtx) {
      if (glowCssSize) glowCtx.clearRect(0, 0, glowCssSize, glowCssSize);
      else glowCtx.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
    }
  }

  // 严格单调的周期弧长映射：f'(u) 在 u=0/1（上下）大 -> 色带短；在 u=0.5（中间）小 -> 色带长，且 f(1)-f(0)=1
  function warpColorPosition(u01, elapsedSec, isStatic) {
    const k = isStatic ? 0.36 : 0.36 + 0.08 * Math.sin(elapsedSec * 1.7);
    const ripple = isStatic ? 0 : 0.015 * Math.sin(4 * Math.PI * u01 - elapsedSec * 2.3);
    const base = u01 + (k * Math.sin(2 * Math.PI * u01)) / (2 * Math.PI);
    return (base + ripple) * COLOR_SPAN;
  }

  function traceRingSegments(ctx, activeSegments, cx, cy, scale) {
    const rOut = (R_MID_VB + RING_HALF_W_VB) * scale;
    const rIn = (R_MID_VB - RING_HALF_W_VB) * scale;
    ctx.beginPath();
    for (let sIdx = 0; sIdx < activeSegments.length; sIdx += 1) {
      const seg = activeSegments[sIdx];
      const uStart = seg.start / 100;
      const uEnd = seg.end / 100;
      if (uEnd - uStart <= 0.0008) continue;

      const aStart = START_SVG_RAD - uStart * SPAN_RAD;
      const aEnd = START_SVG_RAD - uEnd * SPAN_RAD;
      ctx.moveTo(cx + rOut * Math.cos(aStart), cy + rOut * Math.sin(aStart));
      ctx.arc(cx, cy, rOut, aStart, aEnd, true);
      ctx.arc(cx, cy, rIn, aEnd, aStart, false);
      ctx.closePath();
    }
  }

  function renderToContext(ctx, size, activeSegments, elapsedSec, isStatic, withHighlight) {
    ctx.clearRect(0, 0, size, size);
    if (!activeSegments.length) return;

    const cx = size * 0.5;
    const cy = size * 0.5;
    const scale = size / BOX_VIEWBOX;
    const colorPhase = isStatic
      ? 0
      : elapsedSec * COLOR_SPEED + 0.016 * Math.sin(elapsedSec * 1.35);

    if (typeof ctx.createConicGradient === 'function') {
      ctx.save();
      traceRingSegments(ctx, activeSegments, cx, cy, scale);
      ctx.clip();

      const grad = ctx.createConicGradient(START_SVG_RAD, cx, cy);
      const arcFrac = SPAN_DEG / 360;
      const arcStops = 72;
      // 沿可见半环逆时针分布（对应 conic 顺时针 offset 从 1 递减到 1 - arcFrac）
      const startColor = sampleSilk(warpColorPosition(0, elapsedSec, isStatic) - colorPhase);
      const endColor = sampleSilk(warpColorPosition(1, elapsedSec, isStatic) - colorPhase);
      grad.addColorStop(0, startColor);
      // 不可见右缺口内做平滑回接，杜绝端点抗锯齿串色
      grad.addColorStop(1 - arcFrac, endColor);
      for (let i = arcStops - 1; i >= 1; i -= 1) {
        const u = i / arcStops;
        const off = 1 - u * arcFrac;
        grad.addColorStop(off, sampleSilk(warpColorPosition(u, elapsedSec, isStatic) - colorPhase));
      }
      grad.addColorStop(1, startColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // 柔和游走高光同样随弧长分布，增强丝绸流动层次
      if (withHighlight && !isStatic) {
        const sheen = ctx.createConicGradient(START_SVG_RAD, cx, cy);
        const sheenStops = 48;
        sheen.addColorStop(0, 'rgba(255,255,255,0)');
        sheen.addColorStop(1 - arcFrac, 'rgba(255,255,255,0)');
        for (let i = sheenStops - 1; i >= 1; i -= 1) {
          const u = i / sheenStops;
          const off = 1 - u * arcFrac;
          const w = warpColorPosition(u, elapsedSec, false);
          const pulse = 0.5 + 0.5 * Math.sin(w * Math.PI * 4 - elapsedSec * 2.2);
          const env = Math.sin(Math.PI * u);
          const alpha = (0.14 * env * Math.pow(pulse, 2.2)).toFixed(3);
          sheen.addColorStop(off, `rgba(255,255,255,${alpha})`);
        }
        sheen.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, size, size);
      }

      ctx.restore();
    } else {
      const rOut = (R_MID_VB + RING_HALF_W_VB) * scale;
      const rIn = (R_MID_VB - RING_HALF_W_VB) * scale;
      for (let sIdx = 0; sIdx < activeSegments.length; sIdx += 1) {
        const seg = activeSegments[sIdx];
        const uStart = seg.start / 100;
        const uEnd = seg.end / 100;
        const steps = Math.max(12, Math.ceil((uEnd - uStart) * 120));
        for (let i = 0; i < steps; i += 1) {
          const u0 = uStart + ((uEnd - uStart) * i) / steps;
          const u1 = Math.min(uEnd, uStart + ((uEnd - uStart) * (i + 1.35)) / steps);
          const th0 = START_SVG_RAD - u0 * SPAN_RAD;
          const th1 = START_SVG_RAD - u1 * SPAN_RAD;
          ctx.fillStyle = sampleSilk(warpColorPosition((u0 + u1) * 0.5, elapsedSec, isStatic) - colorPhase);
          ctx.beginPath();
          ctx.arc(cx, cy, rOut, th0, th1, true);
          ctx.arc(cx, cy, rIn, th1, th0, false);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  function renderFrame(elapsedSec, isStatic) {
    syncCanvasSize();
    renderToContext(ringCtx, ringCssSize, segments, elapsedSec, isStatic, true);
    if (glowCtx && !isStatic) {
      renderToContext(glowCtx, glowCssSize, segments, elapsedSec, false, false);
    }
  }

  function mergeSegments(now) {
    if (segments.length < 2) return false;
    segments.sort((a, b) => a.start - b.start);
    const merged = [segments[0]];
    let didMerge = false;

    for (let i = 1; i < segments.length; i += 1) {
      const prev = merged[merged.length - 1];
      const curr = segments[i];
      if (prev.end + MERGE_TOLERANCE >= curr.start) {
        didMerge = true;
        prev.end = Math.max(prev.end, curr.end);
        if (prev.mode === 'grow' || curr.mode === 'grow') {
          prev.mode = 'grow';
          prev.shiftAnim = false;
          if (prev.end >= 99.95) {
            prev.end = 100;
            prev.endAnim = false;
          } else {
            prev.endAnim = true;
            prev.endFrom = prev.end;
            prev.endTarget = 100;
            prev.endStartTime = now;
            prev.endDuration = Math.max(
              MIN_SEGMENT_DURATION,
              ((100 - prev.end) / 100) * GROW_DURATION
            );
          }
        } else {
          // 两段都在退场时，合并后作为一个整体继续逆时针旋转至末端 100 结束
          prev.mode = 'drain';
          prev.endAnim = false;
          prev.shiftAnim = true;
          prev.shiftStartFrom = prev.start;
          prev.shiftEndFrom = prev.end;
          prev.shiftTarget = 100 - prev.start;
          prev.shiftStartTime = now;
          prev.shiftDuration = Math.max(
            MIN_SEGMENT_DURATION,
            (prev.shiftTarget / 100) * DRAIN_DURATION
          );
        }
      } else {
        merged.push(curr);
      }
    }
    segments = merged;
    return didMerge;
  }

  function tick(now) {
    rafId = null;
    const alive = [];

    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];

      if (seg.endAnim) {
        const t = Math.min(1, (now - seg.endStartTime) / seg.endDuration);
        // 衔接转场时取消末尾减速（保持动量直冲 100% 飞出，不出现停顿）
        const eased = pendingTransitionAfterHover
          ? 0.72 * t + 0.28 * Math.sin(t * Math.PI * 0.5)
          : easeOutQuart(t);
        seg.end = seg.endFrom + (seg.endTarget - seg.endFrom) * eased;
        if (t >= 1) {
          seg.end = seg.endTarget;
          seg.endAnim = false;
        }
      }

      if (seg.shiftAnim) {
        const t = Math.min(1, (now - seg.shiftStartTime) / seg.shiftDuration);
        const shift = seg.shiftTarget * easeInOutCubic(t);
        seg.start = Math.min(100, seg.shiftStartFrom + shift);
        seg.end = Math.min(100, seg.shiftEndFrom + shift);
        if (t >= 1) {
          seg.start = 100;
          seg.end = 100;
          seg.shiftAnim = false;
        }
      }

      if (seg.mode === 'drain' && !seg.shiftAnim && seg.end - seg.start <= 0.05) {
        continue;
      }

      alive.push(seg);
    }

    segments = alive;
    mergeSegments(now);

    if (!segments.length) {
      clearCanvases();
      applyCutMask([]);
      titleRow.classList.remove('is-sdg-flowing');
      return;
    }

    const elapsedSec = Math.max(0, (now - flowStartTime) / 1000);
    renderFrame(elapsedSec, false);
    applyCutMask(segments);
    if (pendingTransitionAfterHover && isHoverRingComplete()) {
      launchLogoRibbonTransition(now);
      return;
    }
    rafId = requestAnimationFrame(tick);
  }

  function ensureFrame() {
    if (rafId === null) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function startFlow() {
    if (isActive || !introReady) return;
    isActive = true;

    if (isMotionReduced()) {
      segments = [{ start: 0, end: 100, mode: 'grow', endAnim: false, shiftAnim: false }];
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      applyCutMask([]);
      titleRow.classList.remove('is-sdg-flowing');
      renderFrame(0, true);
      titleRow.classList.add('is-sdg-static-active');
      return;
    }

    const now = performance.now();
    if (!segments.length) {
      flowStartTime = now;
    }

    const rootSeg = segments.find((seg) => seg.start <= 0.05);
    if (rootSeg) {
      rootSeg.mode = 'grow';
      rootSeg.shiftAnim = false;
      rootSeg.endAnim = true;
      rootSeg.endFrom = rootSeg.end;
      rootSeg.endTarget = 100;
      rootSeg.endStartTime = now;
      rootSeg.endDuration = Math.max(
        MIN_SEGMENT_DURATION,
        ((100 - rootSeg.end) / 100) * GROW_DURATION
      );
    } else {
      segments.push({
        start: 0,
        end: 0,
        mode: 'grow',
        endAnim: true,
        endFrom: 0,
        endTarget: 100,
        endStartTime: now,
        endDuration: GROW_DURATION,
        shiftAnim: false,
        shiftStartFrom: 0,
        shiftEndFrom: 0,
        shiftTarget: 0,
        shiftStartTime: now,
        shiftDuration: DRAIN_DURATION
      });
    }

    const elapsedSec = Math.max(0, (now - flowStartTime) / 1000);
    renderFrame(elapsedSec, false);
    applyCutMask(segments);
    titleRow.classList.remove('is-sdg-static-active');
    titleRow.classList.add('is-sdg-flowing');
    ensureFrame();
  }

  function stopFlow() {
    if (!isActive) return;
    isActive = false;

    if (isMotionReduced() || titleRow.classList.contains('is-sdg-static-active')) {
      titleRow.classList.remove('is-sdg-static-active');
      segments = [];
      return;
    }

    const now = performance.now();
    const nextSegments = [];
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      if (seg.mode === 'drain') {
        nextSegments.push(seg);
        continue;
      }

      if (seg.end - seg.start <= 0.05) {
        continue;
      }

      // 将已出现的流光段整体沿逆时针平移至右下末端 100，再顺势收尾消失
      seg.mode = 'drain';
      seg.endAnim = false;
      seg.shiftAnim = true;
      seg.shiftStartFrom = seg.start;
      seg.shiftEndFrom = seg.end;
      seg.shiftTarget = 100 - seg.start;
      seg.shiftStartTime = now;
      seg.shiftDuration = Math.max(
        MIN_SEGMENT_DURATION,
        (seg.shiftTarget / 100) * DRAIN_DURATION
      );
      nextSegments.push(seg);
    }

    segments = nextSegments;
    if (segments.length) {
      ensureFrame();
    } else {
      clearCanvases();
      applyCutMask([]);
      titleRow.classList.remove('is-sdg-flowing');
    }
  }

  // 等待首页加载遮罩退出且 SDG 半环自身入场动画结束（约 2.15s，较等待整屏标语结束提前约 1.1s）再解锁 hover
  function getActiveIntroAnimations() {
    const scopeEl = sdgRingGroup || heroLogo || introScreen;
    if (!scopeEl || typeof scopeEl.getAnimations !== 'function') return [];
    return scopeEl.getAnimations({ subtree: true }).filter((anim) => {
      if (anim.playState !== 'running' && anim.playState !== 'pending') return false;
      const timing = anim.effect?.getComputedTiming?.();
      return !timing || timing.iterations !== Infinity;
    });
  }

  function markIntroReady() {
    introReady = true;
    titleRow.classList.add('is-logo-ready');
    titleRow.setAttribute('role', 'link');
    titleRow.setAttribute('tabindex', '0');
    titleRow.setAttribute('aria-label', '前往关于我页面');
    if (pointerInside) startFlow();
  }

  function scheduleIntroReadyCheck() {
    const gen = ++introGeneration;
    introReady = false;
    titleRow.classList.remove('is-logo-ready');

    if (document.body.classList.contains('is-page-loading')) {
      return;
    }

    if (isMotionReduced()) {
      markIntroReady();
      return;
    }

    const waitNext = () => {
      if (gen !== introGeneration) return;
      if (document.body.classList.contains('is-page-loading')) {
        introReady = false;
        titleRow.classList.remove('is-logo-ready');
        return;
      }
      const pendingAnims = getActiveIntroAnimations();
      if (!pendingAnims.length) {
        markIntroReady();
        return;
      }
      Promise.allSettled(pendingAnims.map((anim) => anim.finished)).then(() => {
        if (gen !== introGeneration) return;
        const remaining = getActiveIntroAnimations();
        if (remaining.length) {
          waitNext();
          return;
        }
        markIntroReady();
      });
    };

    requestAnimationFrame(waitNext);
  }

  const loadingObserver = new MutationObserver(() => {
    if (document.body.classList.contains('is-page-loading')) {
      introGeneration += 1;
      introReady = false;
      pendingTransitionAfterHover = false;
      titleRow.classList.remove('is-logo-ready');
      stopFlow();
    } else if (!introReady) {
      scheduleIntroReadyCheck();
    }
  });
  loadingObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ['class']
  });

  let pendingScrollRaf = null;
  let pendingScrollStart = 0;
  let pendingTransitionAfterHover = false;

  function isHoverRingComplete() {
    return isActive && segments.some(
      (seg) => seg.mode === 'grow' && !seg.endAnim && seg.start <= 0.05 && seg.end >= 99.95
    );
  }

  function launchLogoRibbonTransition(nowTs) {
    pendingTransitionAfterHover = false;
    if (signal.aborted || activeLogoRibbonTransition) return;
    const now = typeof nowTs === 'number' ? nowTs : performance.now();
    const rect = ringCanvas.getBoundingClientRect();
    const elapsedSec = flowStartTime ? Math.max(0, (now - flowStartTime) / 1000) : 0;
    const phase = isActive ? elapsedSec * COLOR_SPEED + 0.016 * Math.sin(elapsedSec * 1.35) : 0;
    startHeroLogoRibbonTransition(rect, phase, now, elapsedSec);
  }

  function cancelPendingScroll() {
    if (pendingScrollRaf !== null) {
      cancelAnimationFrame(pendingScrollRaf);
      pendingScrollRaf = null;
    }
  }

  function runAfterScrollToTop(callback) {
    if (activeLogoRibbonTransition) return;
    if (isMotionReduced() || window.scrollY <= 2) {
      cancelPendingScroll();
      callback();
      return;
    }

    cancelPendingScroll();
    pendingScrollStart = performance.now();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const waitTop = (now) => {
      pendingScrollRaf = null;
      if (signal.aborted || activeLogoRibbonTransition) return;
      if (window.scrollY <= 2) {
        callback();
        return;
      }
      if (now - pendingScrollStart >= 1200) {
        window.scrollTo({ top: 0, behavior: 'instant' });
        callback();
        return;
      }
      pendingScrollRaf = requestAnimationFrame(waitTop);
    };

    pendingScrollRaf = requestAnimationFrame(waitTop);
  }

  function triggerLogoNavigation() {
    if (!introReady || document.body.classList.contains('is-page-loading')) return;
    if (activeLogoRibbonTransition || pendingTransitionAfterHover) return;
    runAfterScrollToTop(() => {
      if (signal.aborted || activeLogoRibbonTransition) return;
      if (isMotionReduced() || isHoverRingComplete()) {
        launchLogoRibbonTransition();
        return;
      }
      // 未处于完整 hover 状态时，先从首端逆时针完成流光环再无缝衔接 3D 转场
      pendingTransitionAfterHover = true;
      if (!isActive) {
        startFlow();
      } else {
        ensureFrame();
      }
    });
  }

  function isHomepageAboutMeLink(link) {
    if (!link) return false;
    const href = link.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return false;
    if (link.target === '_blank' || link.hasAttribute('download')) return false;
    try {
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return false;
      return url.pathname === '/pages/aboutme.html' || url.pathname === '/pages/aboutme';
    } catch {
      return false;
    }
  }

  function handleAboutMeLinkClick(event) {
    if (document.body.id !== 'index-page') return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (typeof event.button === 'number' && event.button !== 0) return;
    const link = event.target?.closest?.('a');
    if (!isHomepageAboutMeLink(link)) return;
    if (isMotionReduced()) return;

    event.preventDefault();
    event.stopPropagation();
    if (!introReady) {
      if (typeof window.navigateTo === 'function') window.navigateTo('/pages/aboutme.html');
      return;
    }
    triggerLogoNavigation();
  }

  function handleEnter(event) {
    if (event.pointerType === 'touch') return;
    pointerInside = true;
    if (!introReady || document.body.classList.contains('is-page-loading')) return;
    startFlow();
  }

  function handleLeave(event) {
    if (event && event.pointerType === 'touch') return;
    pointerInside = false;
    if (pendingTransitionAfterHover) return;
    stopFlow();
  }

  function handleClick(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (typeof event.button === 'number' && event.button !== 0) return;
    event.preventDefault();
    triggerLogoNavigation();
  }

  function handleKeyDown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    triggerLogoNavigation();
  }

  titleRow.addEventListener('pointerenter', handleEnter, { signal });
  titleRow.addEventListener('pointerleave', handleLeave, { signal });
  titleRow.addEventListener('click', handleClick, { signal });
  titleRow.addEventListener('keydown', handleKeyDown, { signal });
  document.addEventListener('click', handleAboutMeLinkClick, { signal, capture: true });
  window.addEventListener('blur', () => handleLeave(null), { signal });
  window.addEventListener('resize', () => {
    needsCanvasResize = true;
    if (titleRow.classList.contains('is-sdg-static-active')) {
      renderFrame(0, true);
    }
  }, { signal, passive: true });

  scheduleIntroReadyCheck();

  heroLogoHoverCleanup = () => {
    introGeneration += 1;
    pendingTransitionAfterHover = false;
    cancelPendingScroll();
    loadingObserver.disconnect();
    abortController.abort();
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    segments = [];
    pointerInside = false;
    isActive = false;
    introReady = false;
    clearCanvases();
    applyCutMask([]);
    cutMaskEl.remove();
    if (createdDefs) heroDefs.remove();
    titleRow.classList.remove('is-sdg-flowing', 'is-sdg-static-active', 'is-logo-ready');
    titleRow.removeAttribute('role');
    titleRow.removeAttribute('tabindex');
    titleRow.removeAttribute('aria-label');
    titleRow.querySelectorAll('.hero-sdg-flow-canvas').forEach((el) => el.remove());
  };
}

window.cleanupIndexPage = function() {
  if (heroLogoHoverCleanup) {
    heroLogoHoverCleanup();
    heroLogoHoverCleanup = null;
  }
  if (indexBgInterval) {
    clearInterval(indexBgInterval);
    indexBgInterval = null;
  }
  if (activitiesAbortController) {
    activitiesAbortController.abort();
    activitiesAbortController = null;
  }
};

window.initIndexPage = function() {
  window.cleanupIndexPage();
  initHeroLogoHover();
  initZelynnCardBg();
  initRecentActivities();
};

document.addEventListener('DOMContentLoaded', window.initIndexPage);

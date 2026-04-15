// Fides et Ratio Admin Panel
// ===========================

// Server Configuration
const API_URL = 'https://fides-at-ratioserver-production.up.railway.app';
const ADMIN_TOKEN = localStorage.getItem('adminToken') || '';

// Yandex Object Storage for media files
const YANDEX_CONFIG = {
    baseUrl: 'https://storage.yandexcloud.net/fidesetratio',
    folders: {
        videos: '',
        news: '',  // Картинки новостей в корне бакета
        audio: ''
    }
};

// Data Store
let appData = {
    videos: [],
    news: [],
    quotes: [],
    schedule: {}
};

// DOM Elements
const modalOverlay = document.getElementById('modal-overlay');
const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modal-title');
const modalForm = document.getElementById('modal-form');
const toast = document.getElementById('toast');
const toastMessage = document.getElementById('toast-message');

// Current modal type
let currentModalType = null;
let editingId = null;

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    checkAuth();
    initNavigation();
    setupMobileDrawer();
    await loadContent();
});

// Auth
function checkAuth() {
    if (!ADMIN_TOKEN) {
        showLoginModal();
    }
}

function showLoginModal() {
    const loginHTML = `
        <div class="login-modal" id="login-modal">
            <div class="login-container">
                <h2>🙏 Fides et Ratio</h2>
                <p>Введите токен администратора</p>
                <input type="password" id="login-token" placeholder="Admin Token">
                <button onclick="login()">Войти</button>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', loginHTML);
}

function login() {
    const token = document.getElementById('login-token').value;
    if (token) {
        localStorage.setItem('adminToken', token);
        location.reload();
    }
}

function logout() {
    localStorage.removeItem('adminToken');
    location.reload();
}

// API Functions
async function apiRequest(endpoint, method = 'GET', data = null) {
    const options = {
        method,
        headers: {
            'Content-Type': 'application/json',
            'X-Admin-Token': ADMIN_TOKEN
        }
    };
    if (data) {
        options.body = JSON.stringify(data);
    }
    
    const response = await fetch(`${API_URL}${endpoint}`, options);
    
    if (response.status === 401) {
        showToast('Неверный токен! Перезайдите.');
        logout();
        return null;
    }
    
    return response.json();
}

// Load content from server
async function loadContent() {
    try {
        const data = await apiRequest('/api/content');
        if (data) {
            appData = data;
            renderVideos();
            renderNews();
            renderQuotes();
            showToast('Контент загружен');
        }
        // Load schedule separately
        await loadSchedule();
    } catch (error) {
        console.error('Load error:', error);
        showToast('Ошибка загрузки');
    }
}

// Load radio schedule
async function loadSchedule() {
    try {
        const schedule = await apiRequest('/api/schedule');
        if (schedule) {
            appData.schedule = schedule;
            renderSchedule();
        }
    } catch (error) {
        console.error('Schedule load error:', error);
        // Use empty schedule if not available
        appData.schedule = {};
        renderSchedule();
    }
}

// Navigation
function switchTab(tabName) {
    document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
    document.querySelectorAll('.mobile-nav-item').forEach(i => i.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));

    document.querySelectorAll(`[data-tab="${tabName}"]`).forEach(i => i.classList.add('active'));
    const tabEl = document.getElementById(tabName + '-tab');
    if (tabEl) tabEl.classList.add('active');
}

function closeMobileDrawer() {
    document.body.classList.remove('admin-nav-open');
    const backdrop = document.getElementById('nav-backdrop');
    if (backdrop) backdrop.setAttribute('aria-hidden', 'true');
    const btn = document.getElementById('mobile-menu-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
}

function setupMobileDrawer() {
    const btn = document.getElementById('mobile-menu-btn');
    const backdrop = document.getElementById('nav-backdrop');
    if (!btn || !backdrop) return;
    btn.addEventListener('click', () => {
        const open = document.body.classList.toggle('admin-nav-open');
        backdrop.setAttribute('aria-hidden', open ? 'false' : 'true');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    backdrop.addEventListener('click', closeMobileDrawer);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeMobileDrawer();
    });
}

function initNavigation() {
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', () => {
            const tab = item.dataset.tab;
            switchTab(tab);
            closeMobileDrawer();
            if (tab === 'analytics') {
                loadAnalytics();
            } else if (tab === 'ai-logs') {
                loadAILogs();
            } else if (tab === 'users') {
                loadUsers();
            }
        });
    });
}

// Render Videos
function renderVideos() {
    const grid = document.getElementById('videos-grid');
    if (!grid) return;
    
    if (!appData.videos || appData.videos.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <polygon points="23 7 16 12 23 17 23 7"></polygon>
                    <rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect>
                </svg>
                <h3>Нет видео</h3>
                <p>Добавьте первое видео</p>
            </div>
        `;
        return;
    }
    
    grid.innerHTML = appData.videos.map(video => `
        <div class="video-card">
            <div class="video-thumbnail" onclick="playVideo('${video.videoUrl}', '${video.title.replace(/'/g, "\\'")}')">
                <video src="${video.videoUrl}" muted preload="metadata"></video>
                <div class="video-play-overlay">
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="white">
                        <polygon points="5 3 19 12 5 21 5 3"></polygon>
                    </svg>
                </div>
                <div class="video-badge">${video.type === 'long' ? 'Full' : 'Shorts'}</div>
            </div>
            <div class="video-info">
                <h3 class="video-title">${video.title}</h3>
                <p class="video-description">${video.description || 'Без описания'}</p>
                ${video.quote ? `
                    <div class="video-quote">
                        <p>"${video.quote}"</p>
                        ${video.quoteSource ? `<cite>— ${video.quoteSource}</cite>` : ''}
                    </div>
                ` : ''}
                <div class="video-actions">
                    <button class="btn btn-secondary btn-sm" onclick="editVideo(${video.id})">Редактировать</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteVideo(${video.id})">Удалить</button>
                </div>
            </div>
        </div>
    `).join('');
}

// Render News
function renderNews() {
    const list = document.getElementById('news-list');
    if (!list) return;
    
    if (!appData.news || appData.news.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                </svg>
                <h3>Нет новостей</h3>
                <p>Добавьте первую новость</p>
            </div>
        `;
        return;
    }
    
    // Сортировка по дате (новые сверху)
    const sortedNews = [...appData.news].sort((a, b) => {
        if (!a.date || !b.date) return 0;
        // Парсим дату из формата DD.MM.YYYY
        const parseDate = (dateStr) => {
            const [day, month, year] = dateStr.split('.');
            return new Date(year, month - 1, day);
        };
        return parseDate(b.date) - parseDate(a.date); // Новые сверху
    });
    
    list.innerHTML = sortedNews.map(news => `
        <div class="news-card">
            ${news.image ? 
                `<img src="${news.image}" class="news-image" alt="${news.title}" onerror="this.style.display='none'">` : 
                `<div class="news-image news-image-placeholder"></div>`
            }
            <div class="news-content">
                <span class="news-category">${news.category || 'Без категории'}</span>
                <h3 class="news-title">${news.title}</h3>
                <p class="news-preview">${news.preview || ''}</p>
                <div class="news-meta">
                    <span>📅 ${news.date || ''}</span>
                    <span>✍️ ${news.author || ''}</span>
                </div>
            </div>
            <div class="news-actions">
                <button class="btn btn-secondary btn-sm" onclick="editNews(${news.id})">Редактировать</button>
                <button class="btn btn-danger btn-sm" onclick="deleteNews(${news.id})">Удалить</button>
            </div>
        </div>
    `).join('');
}

// Render Quotes
function renderQuotes() {
    const list = document.getElementById('quotes-list');
    if (!list) return;
    
    if (!appData.quotes || appData.quotes.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                <h3>Нет цитат</h3>
                <p>Добавьте первую цитату</p>
            </div>
        `;
        return;
    }
    
    list.innerHTML = appData.quotes.map(quote => `
        <div class="quote-card">
            <p class="quote-text">"${quote.text}"</p>
            <p class="quote-author">— ${quote.author}</p>
            <div class="quote-actions">
                <button class="btn btn-secondary btn-sm" onclick="editQuote(${quote.id})">Редактировать</button>
                <button class="btn btn-danger btn-sm" onclick="deleteQuote(${quote.id})">Удалить</button>
            </div>
        </div>
    `).join('');
}

// Render Schedule
function renderSchedule() {
    const list = document.getElementById('schedule-list');
    if (!list) return;
    
    const scheduleEntries = Object.entries(appData.schedule || {});
    
    if (scheduleEntries.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <circle cx="12" cy="12" r="10"></circle>
                    <polyline points="12 6 12 12 16 14"></polyline>
                </svg>
                <h3>Нет расписания</h3>
                <p>Добавьте расписание на дату</p>
            </div>
        `;
        return;
    }
    
    // Sort by date (newest first)
    const sortedEntries = scheduleEntries.sort((a, b) => {
        const parseDate = (dateStr) => {
            const [day, month, year] = dateStr.split('.');
            return new Date(year, month - 1, day);
        };
        return parseDate(b[0]) - parseDate(a[0]);
    });
    
    list.innerHTML = sortedEntries.map(([date, content]) => `
        <div class="schedule-card">
            <div class="schedule-header">
                <h3 class="schedule-date">📅 ${date}</h3>
                <div class="schedule-actions">
                    <button class="btn btn-secondary btn-sm" onclick="editSchedule('${date}')">Редактировать</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteSchedule('${date}')">Удалить</button>
                </div>
            </div>
            <pre class="schedule-content">${content.substring(0, 300)}${content.length > 300 ? '...' : ''}</pre>
        </div>
    `).join('');
}

// Modal Functions
function openModal(type, id = null) {
    currentModalType = type;
    editingId = id;
    
    let formHTML = '';
    let title = '';
    
    if (type === 'video' || type === 'long-video') {
        title = id ? 'Редактировать видео' : 'Добавить видео';
        const video = id ? appData.videos.find(v => v.id === id) : null;
        
        formHTML = `
            <div class="form-group">
                <label>Название видео *</label>
                <input type="text" name="title" required placeholder="Введите название" value="${video?.title || ''}">
            </div>
            <div class="form-group">
                <label>Описание</label>
                <textarea name="description" placeholder="Краткое описание видео">${video?.description || ''}</textarea>
            </div>
            <div class="form-group">
                <label>Цитата</label>
                <textarea name="quote" placeholder="Цитата из Писания или святых отцов">${video?.quote || ''}</textarea>
            </div>
            <div class="form-group">
                <label>Источник цитаты</label>
                <input type="text" name="quoteSource" placeholder="Например: Матфей 7:7" value="${video?.quoteSource || ''}">
            </div>
            <div class="form-group">
                <label>URL видео *</label>
                <input type="text" name="videoUrl" required placeholder="https://..." value="${video?.videoUrl || ''}">
                <small>Яндекс Object Storage: <code>${YANDEX_CONFIG.baseUrl}/filename.mp4</code></small>
            </div>
            <div class="form-group">
                <label>Тип</label>
                <select name="type">
                    <option value="short" ${video?.type !== 'long' ? 'selected' : ''}>Shorts</option>
                    <option value="long" ${video?.type === 'long' ? 'selected' : ''}>Полное видео</option>
                </select>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Отмена</button>
                <button type="submit" class="btn btn-primary">${id ? 'Сохранить' : 'Добавить'}</button>
            </div>
        `;
    } else if (type === 'news') {
        title = id ? 'Редактировать новость' : 'Добавить новость';
        const news = id ? appData.news.find(n => n.id === id) : null;
        const isEditing = !!id;
        
        formHTML = `
            <div class="form-group">
                <label>Заголовок *</label>
                <input type="text" name="title" required placeholder="Введите заголовок" value="${news?.title || ''}">
            </div>
            <div class="form-group">
                <label>Категория *</label>
                <select name="category" required>
                    <option value="">Выберите категорию</option>
                    <option value="История" ${news?.category === 'История' ? 'selected' : ''}>История</option>
                    <option value="Духовность" ${news?.category === 'Духовность' ? 'selected' : ''}>Духовность</option>
                    <option value="Культура" ${news?.category === 'Культура' ? 'selected' : ''}>Культура</option>
                    <option value="События" ${news?.category === 'События' ? 'selected' : ''}>События</option>
                </select>
            </div>
            <div class="form-group">
                <label>Превью *</label>
                <textarea name="preview" required placeholder="Краткое описание">${news?.preview || ''}</textarea>
            </div>
            <div class="form-group">
                <label>Полный текст</label>
                <textarea name="content" placeholder="Полный текст..." style="min-height: 150px;">${news?.content || ''}</textarea>
            </div>
            ${isEditing ? `
                <div class="form-group">
                    <label>URL изображения</label>
                    <input type="text" name="image" placeholder="https://storage.yandexcloud.net/fidesetratio/filename.jpg" value="${news?.image || ''}">
                    <small>Яндекс Object Storage: <code>${YANDEX_CONFIG.baseUrl}/filename.jpg</code></small>
                </div>
                <div class="form-group">
                    <label>Автор</label>
                    <input type="text" name="author" placeholder="ruscatholic" value="${news?.author || 'ruscatholic'}">
                </div>
                <div class="form-group">
                    <label>Дата</label>
                    <input type="text" name="date" placeholder="11.12.2025" value="${news?.date || getTodayDate()}">
                </div>
            ` : `
                <div class="form-group">
                    <label>Название файла изображения *</label>
                    <input type="text" name="imageFilename" required placeholder="1news.jpg" value="">
                    <small>Только название файла (например: 1news.jpg). Полный путь: <code>${YANDEX_CONFIG.baseUrl}/имя_файла</code></small>
                </div>
            `}
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Отмена</button>
                <button type="submit" class="btn btn-primary">${id ? 'Сохранить' : 'Добавить'}</button>
            </div>
        `;
    } else if (type === 'quote') {
        title = id ? 'Редактировать цитату' : 'Добавить цитату';
        const quote = id ? appData.quotes.find(q => q.id === id) : null;
        
        formHTML = `
            <div class="form-group">
                <label>Текст цитаты *</label>
                <textarea name="text" required placeholder="Введите цитату">${quote?.text || ''}</textarea>
            </div>
            <div class="form-group">
                <label>Автор *</label>
                <input type="text" name="author" required placeholder="Иоанн Павел II" value="${quote?.author || ''}">
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Отмена</button>
                <button type="submit" class="btn btn-primary">${id ? 'Сохранить' : 'Добавить'}</button>
            </div>
        `;
    } else if (type === 'schedule') {
        title = id ? 'Редактировать расписание' : 'Добавить расписание';
        const scheduleContent = id ? appData.schedule[id] : '';
        
        formHTML = `
            <div class="form-group">
                <label>Дата *</label>
                <input type="text" name="date" required placeholder="ДД.ММ.ГГГГ" value="${id || getTodayDate()}" ${id ? 'readonly' : ''}>
                <small>Формат: 19.12.2025</small>
            </div>
            <div class="form-group">
                <label>Расписание *</label>
                <textarea name="content" required placeholder="Роксана Бондаревская &quot;Жить после беды&quot;
08:00 - 08:40 (МСК)

Галина Шаинская &quot;Бенедетта Бьянки Порро&quot;
08:40 - 09:00 (МСК)

..." style="min-height: 300px; font-family: monospace;">${scheduleContent}</textarea>
                <small>Каждая передача на новой строке. Формат: Название передачи + время (МСК)</small>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Отмена</button>
                <button type="submit" class="btn btn-primary">${id ? 'Сохранить' : 'Добавить'}</button>
            </div>
        `;
    }
    
    modalTitle.textContent = title;
    modalForm.innerHTML = formHTML;
    modalOverlay.classList.add('active');
    
    modalForm.onsubmit = handleFormSubmit;
}

function closeModal() {
    modalOverlay.classList.remove('active');
    currentModalType = null;
    editingId = null;
}

async function handleFormSubmit(e) {
    e.preventDefault();
    
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData.entries());
    
    try {
        if (currentModalType === 'video' || currentModalType === 'long-video') {
            if (editingId) {
                await apiRequest(`/api/admin/videos/${editingId}`, 'PUT', data);
                showToast('Видео обновлено!');
            } else {
                await apiRequest('/api/admin/videos', 'POST', data);
                showToast('Видео добавлено!');
            }
        } else if (currentModalType === 'news') {
            if (editingId) {
                await apiRequest(`/api/admin/news/${editingId}`, 'PUT', data);
                showToast('Новость обновлена!');
            } else {
                // При создании новой новости формируем полный URL изображения
                if (data.imageFilename) {
                    const folder = YANDEX_CONFIG.folders.news;
                    data.image = folder 
                        ? `${YANDEX_CONFIG.baseUrl}/${folder}/${data.imageFilename}`
                        : `${YANDEX_CONFIG.baseUrl}/${data.imageFilename}`;
                    delete data.imageFilename; // Удаляем временное поле
                }
                // Автоматически подставляем author и date
                if (!data.author) data.author = 'ruscatholic';
                if (!data.date) data.date = getTodayDate();
                const newNews = await apiRequest('/api/admin/news', 'POST', data);
                showToast('Новость добавлена!');
                
                // Отправляем push-уведомление всем пользователям
                try {
                    await apiRequest('/api/admin/notifications/send', 'POST', {
                        title: 'Новая новость',
                        body: data.title,
                        data: {
                            type: 'news',
                            newsId: newNews.id,
                        }
                    });
                    showToast('Новость добавлена и уведомление отправлено!');
                } catch (error) {
                    console.error('Error sending push notification:', error);
                    // Не показываем ошибку пользователю, новость уже добавлена
                }
            }
        } else if (currentModalType === 'quote') {
            if (editingId) {
                await apiRequest(`/api/admin/quotes/${editingId}`, 'PUT', data);
                showToast('Цитата обновлена!');
            } else {
                await apiRequest('/api/admin/quotes', 'POST', data);
                showToast('Цитата добавлена!');
            }
        } else if (currentModalType === 'schedule') {
            await apiRequest('/api/admin/schedule', 'POST', {
                date: data.date,
                content: data.content
            });
            showToast(editingId ? 'Расписание обновлено!' : 'Расписание добавлено!');
        }
        
        await loadContent();
        closeModal();
    } catch (error) {
        console.error('Save error:', error);
        showToast('Ошибка сохранения');
    }
}

// Edit Functions
function editVideo(id) { openModal('video', id); }
function editNews(id) { openModal('news', id); }
function editQuote(id) { openModal('quote', id); }
function editSchedule(date) { openModal('schedule', date); }

// Delete Functions
async function deleteVideo(id) {
    if (confirm('Удалить это видео?')) {
        await apiRequest(`/api/admin/videos/${id}`, 'DELETE');
        await loadContent();
        showToast('Видео удалено');
    }
}

async function deleteNews(id) {
    if (confirm('Удалить эту новость?')) {
        await apiRequest(`/api/admin/news/${id}`, 'DELETE');
        await loadContent();
        showToast('Новость удалена');
    }
}

async function deleteQuote(id) {
    if (confirm('Удалить эту цитату?')) {
        await apiRequest(`/api/admin/quotes/${id}`, 'DELETE');
        await loadContent();
        showToast('Цитата удалена');
    }
}

async function deleteSchedule(date) {
    if (confirm(`Удалить расписание на ${date}?`)) {
        await apiRequest(`/api/admin/schedule/${encodeURIComponent(date)}`, 'DELETE');
        await loadSchedule();
        showToast('Расписание удалено');
    }
}

// Toast
function showToast(message) {
    toastMessage.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
}

// Utility
function getTodayDate() {
    const today = new Date();
    return `${String(today.getDate()).padStart(2, '0')}.${String(today.getMonth() + 1).padStart(2, '0')}.${today.getFullYear()}`;
}

// Play video
function playVideo(url, title) {
    const playerHTML = `
        <div class="video-player-modal" id="video-player-modal" onclick="closeVideoPlayer(event)">
            <div class="video-player-container" onclick="event.stopPropagation()">
                <div class="video-player-header">
                    <h3>${title}</h3>
                    <button class="modal-close" onclick="closeVideoPlayer()">✕</button>
                </div>
                <video src="${url}" controls autoplay class="video-player-video"></video>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', playerHTML);
}

function closeVideoPlayer() {
    const modal = document.getElementById('video-player-modal');
    if (modal) modal.remove();
}

// Close modal on overlay click
modalOverlay?.addEventListener('click', (e) => {
    if (e.target === modalOverlay) closeModal();
});

// Close on Escape
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalOverlay?.classList.contains('active')) closeModal();
});

// ============ ANALYTICS ============

// Event type translations
const eventTypeNames = {
    'screen_view': '📱 Просмотры экранов',
    'news_read': '📰 Чтение новостей',
    'video_watch': '🎬 Просмотры видео',
    'audio_play': '🎵 Воспроизведение аудио',
    'audio_complete': '✅ Дослушали аудио',
    'chat_message': '💬 Сообщения в чат',
    'radio_listen': '📻 Слушали радио',
    'prayer_read': '🙏 Чтение молитв',
    'share': '↗️ Поделились',
    'notification_open': '🔔 Открыли уведомление',
};

async function loadAnalytics() {
    try {
        const data = await apiRequest('/api/admin/analytics/stats');
        
        // Update cards
        document.getElementById('total-users').textContent = data.users?.total || 0;
        document.getElementById('active-today').textContent = data.users?.activeToday || 0;
        document.getElementById('active-week').textContent = data.users?.activeWeek || 0;
        document.getElementById('avg-sessions').textContent = data.engagement?.avgSessionsPerUser || '0';
        
        // Platform stats
        const platformGrid = document.getElementById('platform-stats');
        const platforms = data.users?.byPlatform || {};
        
        const platformIcons = {
            'ios': '🍎',
            'android': '🤖',
            'unknown': '❓',
        };
        
        if (Object.keys(platforms).length > 0) {
            platformGrid.innerHTML = Object.entries(platforms).map(([platform, count]) => `
                <div class="platform-item">
                    <div class="platform-icon">${platformIcons[platform] || '📱'}</div>
                    <div class="platform-info">
                        <div class="platform-name">${platform === 'ios' ? 'iOS' : platform === 'android' ? 'Android' : platform}</div>
                        <div class="platform-count">${count}</div>
                    </div>
                </div>
            `).join('');
        } else {
            platformGrid.innerHTML = '<div class="no-data">Нет данных</div>';
        }
        
        // Top events
        const eventsList = document.getElementById('top-events');
        const topEvents = data.topEvents || [];
        
        if (topEvents.length > 0) {
            eventsList.innerHTML = topEvents.map(event => `
                <div class="event-item">
                    <div class="event-type">${eventTypeNames[event.type] || event.type}</div>
                    <div class="event-count">${event.count}</div>
                </div>
            `).join('');
        } else {
            eventsList.innerHTML = '<div class="no-data">Нет событий за последние 7 дней</div>';
        }
        
        // New users chart
        const chartContainer = document.getElementById('new-users-chart');
        const newUsersData = data.users?.newUsersWeek || [];
        
        if (newUsersData.length > 0) {
            const maxCount = Math.max(...newUsersData.map(d => d.count), 1);
            
            chartContainer.innerHTML = newUsersData.reverse().map(day => {
                const date = new Date(day.date);
                const dayName = date.toLocaleDateString('ru-RU', { weekday: 'short' });
                const heightPercent = (day.count / maxCount) * 100;
                
                return `
                    <div class="chart-bar-container">
                        <div class="chart-value">${day.count}</div>
                        <div class="chart-bar" style="height: ${Math.max(heightPercent, 10)}%"></div>
                        <div class="chart-label">${dayName}</div>
                    </div>
                `;
            }).join('');
        } else {
            chartContainer.innerHTML = '<div class="no-data">Нет новых пользователей за последние 7 дней</div>';
        }
        
        showToast('Аналитика обновлена');
    } catch (error) {
        console.error('Error loading analytics:', error);
        showToast('Ошибка загрузки аналитики');
    }
}

// ============ AI LOGS ============

let aiLogsData = {
    logs: [],
    total: 0
};

async function loadAILogs(deviceIdFilter = '') {
    try {
        const params = new URLSearchParams({
            days: 30,
            limit: 100
        });
        if (deviceIdFilter) {
            params.append('deviceId', deviceIdFilter);
        }
        
        const data = await apiRequest(`/api/admin/ai-logs?${params}`);
        aiLogsData = data;
        renderAILogs();
        
        // Load stats
        const stats = await apiRequest('/api/admin/ai-logs/stats');
        renderAIStats(stats);
        
        showToast('AI логи загружены');
    } catch (error) {
        console.error('Error loading AI logs:', error);
        showToast('Ошибка загрузки AI логов');
    }
}

function renderAIStats(stats) {
    const statsContainer = document.getElementById('ai-stats');
    if (!statsContainer) return;
    
    statsContainer.innerHTML = `
        <div class="stat-card">
            <div class="stat-value">${stats.totalMessages || 0}</div>
            <div class="stat-label">Всего сообщений</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${stats.todayMessages || 0}</div>
            <div class="stat-label">Сегодня</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${stats.uniqueUsers || 0}</div>
            <div class="stat-label">Уникальных пользователей</div>
        </div>
    `;
}

function renderAILogs() {
    const list = document.getElementById('ai-logs-list');
    if (!list) return;
    
    if (!aiLogsData.logs || aiLogsData.logs.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                <h3>Нет логов AI</h3>
                <p>Пока никто не писал в Fides AI</p>
            </div>
        `;
        return;
    }
    
    list.innerHTML = aiLogsData.logs.map(log => `
        <div class="ai-log-card ${log.isBlocked ? 'blocked' : ''}">
            <div class="ai-log-header">
                <span class="ai-log-device" title="${log.deviceId}">${log.deviceId.substring(0, 20)}...</span>
                <span class="ai-log-platform">${log.platform || '?'}</span>
                <span class="ai-log-time">${new Date(log.createdAt).toLocaleString('ru-RU')}</span>
                ${log.isBlocked ? '<span class="badge-blocked">🚫 Заблокирован</span>' : ''}
            </div>
            <div class="ai-log-message">
                <div class="ai-log-user">
                    <strong>👤 Пользователь:</strong>
                    <p>${escapeHtml(log.userMessage)}</p>
                </div>
                <div class="ai-log-response">
                    <strong>🤖 Fides AI:</strong>
                    <p>${escapeHtml(log.aiResponse?.substring(0, 500) || '')}${log.aiResponse?.length > 500 ? '...' : ''}</p>
                </div>
            </div>
            <div class="ai-log-actions">
                <button class="btn btn-secondary btn-sm" onclick="filterByDevice('${log.deviceId}')">Показать все от этого пользователя</button>
                ${!log.isBlocked ? 
                    `<button class="btn btn-danger btn-sm" onclick="blockUser('${log.deviceId}')">Заблокировать</button>` :
                    `<button class="btn btn-success btn-sm" onclick="unblockUser('${log.deviceId}')">Разблокировать</button>`
                }
            </div>
        </div>
    `).join('');
}

function filterByDevice(deviceId) {
    document.getElementById('ai-device-filter').value = deviceId;
    loadAILogs(deviceId);
}

function clearAIFilter() {
    document.getElementById('ai-device-filter').value = '';
    loadAILogs();
}

// ============ USERS MANAGEMENT ============

let usersData = {
    users: [],
    total: 0
};

async function loadUsers(blockedFilter = null, searchQuery = '') {
    try {
        const params = new URLSearchParams({ limit: 100 });
        if (blockedFilter !== null) {
            params.append('blocked', blockedFilter);
        }
        if (searchQuery) {
            params.append('search', searchQuery);
        }
        
        const data = await apiRequest(`/api/admin/users?${params}`);
        usersData = data;
        renderUsers();
        showToast('Пользователи загружены');
    } catch (error) {
        console.error('Error loading users:', error);
        showToast('Ошибка загрузки пользователей');
    }
}

function renderUsers() {
    const list = document.getElementById('users-list');
    if (!list) return;
    
    if (!usersData.users || usersData.users.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                <h3>Нет пользователей</h3>
                <p>Пока нет зарегистрированных пользователей</p>
            </div>
        `;
        return;
    }
    
    list.innerHTML = `
        <div class="users-summary">
            <strong>Всего:</strong> ${usersData.total} пользователей
        </div>
        <table class="users-table">
            <thead>
                <tr>
                    <th>Device ID</th>
                    <th>Платформа</th>
                    <th>Первый вход</th>
                    <th>Последняя активность</th>
                    <th>Сессий</th>
                    <th>Время (мин)</th>
                    <th>Статус</th>
                    <th>Действия</th>
                </tr>
            </thead>
            <tbody>
                ${usersData.users.map(user => `
                    <tr class="${user.isBlocked ? 'blocked-row' : ''}">
                        <td title="${user.deviceId}">${user.deviceId.substring(0, 15)}...</td>
                        <td>${user.platform === 'ios' ? '🍎' : '🤖'} ${user.platform}</td>
                        <td>${new Date(user.firstSeen).toLocaleDateString('ru-RU')}</td>
                        <td>${new Date(user.lastSeen).toLocaleString('ru-RU')}</td>
                        <td>${user.sessionsCount}</td>
                        <td>${user.totalTimeMinutes}</td>
                        <td>
                            ${user.isBlocked ? 
                                `<span class="status-blocked">🚫 Заблокирован</span>` : 
                                `<span class="status-active">✅ Активен</span>`
                            }
                        </td>
                        <td>
                            ${user.isBlocked ?
                                `<button class="btn btn-success btn-sm" onclick="unblockUser('${user.deviceId}')">Разблокировать</button>` :
                                `<button class="btn btn-danger btn-sm" onclick="blockUser('${user.deviceId}')">Заблокировать</button>`
                            }
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

async function blockUser(deviceId) {
    const reason = prompt('Причина блокировки (опционально):');
    
    if (confirm(`Заблокировать пользователя ${deviceId}?`)) {
        try {
            await apiRequest(`/api/admin/users/${encodeURIComponent(deviceId)}/block`, 'POST', { reason });
            showToast('Пользователь заблокирован');
            
            // Refresh both lists
            await loadUsers();
            await loadAILogs();
        } catch (error) {
            console.error('Error blocking user:', error);
            showToast('Ошибка блокировки');
        }
    }
}

async function unblockUser(deviceId) {
    if (confirm(`Разблокировать пользователя ${deviceId}?`)) {
        try {
            await apiRequest(`/api/admin/users/${encodeURIComponent(deviceId)}/unblock`, 'POST');
            showToast('Пользователь разблокирован');
            
            // Refresh both lists
            await loadUsers();
            await loadAILogs();
        } catch (error) {
            console.error('Error unblocking user:', error);
            showToast('Ошибка разблокировки');
        }
    }
}

function filterUsers(blockedOnly) {
    const blocked = blockedOnly ? 'true' : null;
    loadUsers(blocked);
}

function searchUsers() {
    const query = document.getElementById('users-search').value;
    loadUsers(null, query);
}

// Helper function to escape HTML
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

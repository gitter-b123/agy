/**
 * BigQuery Release Notes Explorer - Client Application
 * Handles fetching, filtering, searching, and sharing release notes.
 */

document.addEventListener('DOMContentLoaded', () => {
    // State management
    let state = {
        notes: [],          // Raw notes from the backend
        activeFilter: 'all', // 'all', 'Feature', 'Change', etc.
        searchQuery: '',     // Current query in search bar
        selectedUpdate: null // Current update selected for tweeting
    };

    // DOM Elements
    const btnRefresh = document.getElementById('btn-refresh');
    const refreshIcon = document.getElementById('refresh-icon');
    const lastUpdatedText = document.querySelector('#last-updated-badge .text');
    const searchInput = document.getElementById('search-input');
    const searchClearBtn = document.getElementById('search-clear-btn');
    const feedContainer = document.getElementById('feed-container');
    const loadingState = document.getElementById('loading-state');
    const errorState = document.getElementById('error-state');
    const errorMessage = document.getElementById('error-message');
    const btnRetry = document.getElementById('btn-retry');
    const noResultsState = document.getElementById('no-results-state');
    const btnResetSearch = document.getElementById('btn-reset-search');
    
    // Filter Elements
    const statCards = document.querySelectorAll('.stat-card');
    const filterStatusBar = document.getElementById('filter-status-bar');
    const filterText = document.getElementById('filter-text');
    const btnClearFilter = document.getElementById('btn-clear-filter');
    
    // Stat Counts
    const countAll = document.getElementById('count-all');
    const countFeature = document.getElementById('count-feature');
    const countChange = document.getElementById('count-change');
    const countAnnouncement = document.getElementById('count-announcement');
    const countIssue = document.getElementById('count-issue');
    const countBreaking = document.getElementById('count-breaking');

    // Tweet Modal Elements
    const tweetModal = document.getElementById('tweet-modal');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const previewDate = document.getElementById('preview-date');
    const previewText = document.getElementById('preview-text');
    const previewLink = document.getElementById('preview-link');
    const charCounter = document.getElementById('char-counter');
    const progressCircle = document.getElementById('progress-ring-circle');
    const btnCopyTweet = document.getElementById('btn-copy-tweet');
    const btnPostTwitter = document.getElementById('btn-post-twitter');

    // Toast Container
    const toastContainer = document.getElementById('toast-container');

    // Initialize
    fetchReleaseNotes(false);

    // Event Listeners
    btnRefresh.addEventListener('click', () => fetchReleaseNotes(true));
    btnRetry.addEventListener('click', () => fetchReleaseNotes(true));
    
    // Search input handler with debounce
    let searchTimeout;
    searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value.trim().toLowerCase();
        
        // Show/hide clear button
        if (state.searchQuery) {
            searchClearBtn.style.display = 'flex';
        } else {
            searchClearBtn.style.display = 'none';
        }
        
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            renderFeed();
        }, 150);
    });

    searchClearBtn.addEventListener('click', () => {
        searchInput.value = '';
        state.searchQuery = '';
        searchClearBtn.style.display = 'none';
        renderFeed();
    });

    btnResetSearch.addEventListener('click', () => {
        searchInput.value = '';
        state.searchQuery = '';
        searchClearBtn.style.display = 'none';
        setFilter('all');
    });

    // Category filter handler
    statCards.forEach(card => {
        card.addEventListener('click', () => {
            const filter = card.getAttribute('data-filter');
            setFilter(filter);
        });
    });

    btnClearFilter.addEventListener('click', () => {
        setFilter('all');
    });

    // Tweet Modal Close handlers
    btnCloseModal.addEventListener('click', closeModal);
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) closeModal();
    });

    // Textarea input handler for character count
    tweetTextarea.addEventListener('input', updateCharCount);

    // Copy Tweet button
    btnCopyTweet.addEventListener('click', () => {
        const text = tweetTextarea.value;
        navigator.clipboard.writeText(text).then(() => {
            showToast('Post copied to clipboard!', 'success');
        }).catch(err => {
            console.error('Failed to copy: ', err);
            showToast('Failed to copy text', 'error');
        });
    });

    // Post to X button
    btnPostTwitter.addEventListener('click', () => {
        const text = encodeURIComponent(tweetTextarea.value);
        const url = `https://twitter.com/intent/tweet?text=${text}`;
        window.open(url, '_blank', 'noopener,noreferrer');
        closeModal();
        showToast('Redirected to Twitter/X!', 'success');
    });

    // API calls
    async function fetchReleaseNotes(forceRefresh = false) {
        setLoadingState(true);
        try {
            const url = forceRefresh ? '/api/notes?refresh=true' : '/api/notes';
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const result = await response.json();
            
            if (result.success) {
                state.notes = result.data;
                updateStats(result.data);
                renderFeed();
                updateLastFetchedBadge(result.last_fetched, result.is_fresh);
                setLoadingState(false);
            } else {
                throw new Error(result.error || 'Failed to fetch release notes.');
            }
        } catch (error) {
            console.error("Fetch error:", error);
            errorMessage.textContent = error.message;
            setLoadingState(false);
            setErrorState(true);
        }
    }

    // State mutations
    function setFilter(filter) {
        state.activeFilter = filter;
        
        // Highlight active stat card
        statCards.forEach(card => {
            if (card.getAttribute('data-filter') === filter) {
                card.classList.add('active');
            } else {
                card.classList.remove('active');
            }
        });

        // Show/hide filter status bar
        if (filter === 'all') {
            filterStatusBar.style.display = 'none';
        } else {
            filterStatusBar.style.display = 'flex';
            filterText.textContent = filter === 'Issue' ? 'Issues & Fixes' : filter;
        }

        renderFeed();
    }

    // UI Render logic
    function setLoadingState(isLoading) {
        if (isLoading) {
            loadingState.style.display = 'flex';
            feedContainer.style.display = 'none';
            errorState.style.display = 'none';
            noResultsState.style.display = 'none';
            btnRefresh.classList.add('loading');
            btnRefresh.disabled = true;
        } else {
            btnRefresh.classList.remove('loading');
            btnRefresh.disabled = false;
        }
    }

    function setErrorState(isError) {
        if (isError) {
            errorState.style.display = 'flex';
            feedContainer.style.display = 'none';
            loadingState.style.display = 'none';
            noResultsState.style.display = 'none';
        } else {
            errorState.style.display = 'none';
        }
    }

    function updateStats(notes) {
        let counts = {
            all: 0,
            Feature: 0,
            Change: 0,
            Announcement: 0,
            Issue: 0,
            Breaking: 0
        };

        notes.forEach(day => {
            day.updates.forEach(update => {
                counts.all++;
                const type = update.type;
                if (counts.hasOwnProperty(type)) {
                    counts[type]++;
                }
            });
        });

        // Update HTML
        countAll.textContent = counts.all;
        countFeature.textContent = counts.Feature;
        countChange.textContent = counts.Change;
        countAnnouncement.textContent = counts.Announcement;
        countIssue.textContent = counts.Issue;
        countBreaking.textContent = counts.Breaking;
    }

    function updateLastFetchedBadge(isoString, isFresh) {
        const date = new Date(isoString);
        const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        let status = isFresh ? "Updated just now" : `Cached (Loaded at ${timeStr})`;
        lastUpdatedText.textContent = status;
        
        showToast(isFresh ? "Feed refreshed with latest data!" : "Loaded cached feed notes.", "success");
    }

    function renderFeed() {
        feedContainer.innerHTML = '';
        
        let hasVisibleUpdates = false;

        state.notes.forEach(day => {
            // Filter sub-updates of the day
            const matchedUpdates = day.updates.filter(update => {
                // Filter by category
                if (state.activeFilter !== 'all' && update.type !== state.activeFilter) {
                    return false;
                }
                
                // Filter by search query
                if (state.searchQuery) {
                    const text = update.snippet.toLowerCase() + ' ' + update.type.toLowerCase();
                    if (!text.includes(state.searchQuery)) {
                        return false;
                    }
                }
                
                return true;
            });

            if (matchedUpdates.length > 0) {
                hasVisibleUpdates = true;
                
                // Create Day Block
                const dayBlock = document.createElement('div');
                dayBlock.className = 'day-block';
                
                // Day timeline marker dot
                const dayDot = document.createElement('div');
                dayDot.className = 'day-dot';
                dayBlock.appendChild(dayDot);

                // Day header (Date and GCP Link)
                const dayHeader = document.createElement('div');
                dayHeader.className = 'day-header';
                
                const dateTitle = document.createElement('h2');
                dateTitle.className = 'day-date';
                dateTitle.textContent = day.date;
                dayHeader.appendChild(dateTitle);
                
                if (day.link) {
                    const originalLink = document.createElement('a');
                    originalLink.className = 'day-link';
                    originalLink.href = day.link;
                    originalLink.target = '_blank';
                    originalLink.innerHTML = '<i class="fa-solid fa-link"></i> Source';
                    dayHeader.appendChild(originalLink);
                }
                
                dayBlock.appendChild(dayHeader);

                // Day Updates List
                const updatesList = document.createElement('div');
                updatesList.className = 'day-updates-list';

                matchedUpdates.forEach(update => {
                    const updateCard = document.createElement('div');
                    // Add category class for accent border coloring
                    updateCard.className = `update-card type-${update.type.toLowerCase()}`;
                    
                    // Header inside card
                    const cardHeader = document.createElement('div');
                    cardHeader.className = 'update-card-header';
                    
                    const badge = document.createElement('span');
                    badge.className = 'update-badge';
                    
                    // Icon selection based on update type
                    let typeIcon = 'fa-solid fa-tags';
                    if (update.type === 'Feature') typeIcon = 'fa-solid fa-wand-magic-sparkles';
                    else if (update.type === 'Change') typeIcon = 'fa-solid fa-circle-nodes';
                    else if (update.type === 'Announcement') typeIcon = 'fa-solid fa-bullhorn';
                    else if (update.type === 'Issue') typeIcon = 'fa-solid fa-triangle-exclamation';
                    else if (update.type === 'Breaking') typeIcon = 'fa-solid fa-skull-crossbones';
                    
                    badge.innerHTML = `<i class="${typeIcon}"></i> ${update.type}`;
                    cardHeader.appendChild(badge);

                    // Action buttons (Tweet & Copy text)
                    const actions = document.createElement('div');
                    actions.className = 'update-actions';

                    const btnCopyText = document.createElement('button');
                    btnCopyText.className = 'btn-card-action';
                    btnCopyText.title = 'Copy text content';
                    btnCopyText.innerHTML = '<i class="fa-regular fa-copy"></i>';
                    btnCopyText.addEventListener('click', () => {
                        navigator.clipboard.writeText(update.snippet).then(() => {
                            showToast('Update text copied to clipboard!', 'success');
                        });
                    });
                    
                    const btnTweet = document.createElement('button');
                    btnTweet.className = 'btn-card-action btn-tweet';
                    btnTweet.title = 'Tweet about this update';
                    btnTweet.innerHTML = '<i class="fa-brands fa-x-twitter"></i>';
                    btnTweet.addEventListener('click', () => openTweetModal(day, update));

                    actions.appendChild(btnCopyText);
                    actions.appendChild(btnTweet);
                    cardHeader.appendChild(actions);
                    
                    updateCard.appendChild(cardHeader);

                    // Body inside card (Render HTML contents from BQ feed)
                    const cardBody = document.createElement('div');
                    cardBody.className = 'update-body';
                    cardBody.innerHTML = update.content;
                    
                    // Attach target="_blank" and noopener to any links inside the content
                    cardBody.querySelectorAll('a').forEach(link => {
                        link.target = '_blank';
                        link.rel = 'noopener noreferrer';
                    });
                    
                    updateCard.appendChild(cardBody);
                    updatesList.appendChild(updateCard);
                });

                dayBlock.appendChild(updatesList);
                feedContainer.appendChild(dayBlock);
            }
        });

        // Toggle feed vs empty states
        if (hasVisibleUpdates) {
            feedContainer.style.display = 'flex';
            noResultsState.style.display = 'none';
        } else {
            feedContainer.style.display = 'none';
            noResultsState.style.display = 'flex';
        }
    }

    // Tweet Modal Logic
    function openTweetModal(day, update) {
        state.selectedUpdate = { day, update };
        
        // 1. Generate default draft text
        const typeEmoji = update.type === 'Feature' ? '🚀 Feature' :
                          update.type === 'Issue' ? '⚠️ Issue' :
                          update.type === 'Breaking' ? '🚨 Breaking' :
                          update.type === 'Change' ? '⚙️ Change' : '📢 Update';

        // Truncate update text if it's too long to fit in 280 chars comfortably
        let maxSnippetLen = 140;
        let snippet = update.snippet;
        if (snippet.length > maxSnippetLen) {
            snippet = snippet.substring(0, maxSnippetLen - 3) + '...';
        }

        const link = day.link || 'https://cloud.google.com/bigquery/docs/release-notes';
        const tweetDraft = `${typeEmoji} BigQuery Update (${day.date}):\n\n"${snippet}"\n\nRead details here: ${link}\n#BigQuery #GoogleCloud`;
        
        tweetTextarea.value = tweetDraft;

        // 2. Setup mock preview card
        previewDate.textContent = day.date;
        previewText.textContent = update.snippet;
        
        const shortUrl = new URL(link);
        previewLink.textContent = shortUrl.hostname + (shortUrl.pathname !== '/' ? shortUrl.pathname.substring(0, 16) + '...' : '');

        // 3. Update character counter UI
        updateCharCount();

        // 4. Show modal
        tweetModal.classList.add('active');
        document.body.style.overflow = 'hidden'; // Lock background scroll
    }

    function closeModal() {
        tweetModal.classList.remove('active');
        document.body.style.overflow = ''; // Unlock scroll
        state.selectedUpdate = null;
    }

    function updateCharCount() {
        const text = tweetTextarea.value;
        const length = text.length;
        charCounter.textContent = `${length} / 280`;

        // Progress ring calculations
        const radius = 10;
        const circumference = 2 * Math.PI * radius; // ~62.83
        const percent = Math.min(length / 280, 1);
        const offset = circumference - (percent * circumference);
        progressCircle.style.strokeDashoffset = offset;

        // Visual warning states
        if (length > 280) {
            progressCircle.style.stroke = '#ef4444'; // Red
            charCounter.style.color = '#ef4444';
            btnPostTwitter.disabled = true;
            btnPostTwitter.style.opacity = '0.5';
        } else if (length > 250) {
            progressCircle.style.stroke = '#f59e0b'; // Yellow
            charCounter.style.color = '#f59e0b';
            btnPostTwitter.disabled = false;
            btnPostTwitter.style.opacity = '1';
        } else {
            progressCircle.style.stroke = '#3b82f6'; // Blue
            charCounter.style.color = 'var(--text-secondary)';
            btnPostTwitter.disabled = false;
            btnPostTwitter.style.opacity = '1';
        }
    }

    // Toast Notifications
    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        const icon = type === 'success' ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-exclamation';
        toast.innerHTML = `<i class="${icon}"></i> <span>${message}</span>`;
        
        toastContainer.appendChild(toast);
        
        // Auto remove toast
        setTimeout(() => {
            toast.style.animation = 'toast-in 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) reverse forwards';
            setTimeout(() => {
                toast.remove();
            }, 300);
        }, 3000);
    }
});

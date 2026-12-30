const prefersReducedMotion =
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Enable reveal transitions only after JS runs
document.documentElement.classList.add('js-enabled');

function initPortfolio() {
  // Automatically update footer year
  const yearEl = document.getElementById('year');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  // Mobile navigation toggle
  const navbar = document.getElementById('navbar');
  const menuToggle = document.getElementById('menu-toggle');
  const navLinks = document.getElementById('nav-links');

  function closeMenu() {
    if (!menuToggle || !navLinks) return;
    menuToggle.classList.remove('is-open');
    menuToggle.setAttribute('aria-expanded', 'false');
    navLinks.classList.remove('is-open');
  }

  if (menuToggle && navLinks) {
    menuToggle.addEventListener('click', () => {
      const isOpen = navLinks.classList.toggle('is-open');
      menuToggle.classList.toggle('is-open', isOpen);
      menuToggle.setAttribute('aria-expanded', String(isOpen));
    });

    document.addEventListener('click', (event) => {
      if (navbar && !navbar.contains(event.target)) {
        closeMenu();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        closeMenu();
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 768) {
        closeMenu();
      }
    });
  }

  // Navbar border/shadow on scroll
  function updateNavbarState() {
    if (!navbar) return;
    navbar.classList.toggle('scrolled', window.scrollY > 20);
  }

  window.addEventListener('scroll', updateNavbarState, { passive: true });
  updateNavbarState();

  // Smooth scrolling for valid hash links (safely ignores bare "#")
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (event) => {
      const href = anchor.getAttribute('href');
      if (!href || href === '#') {
        event.preventDefault();
        return;
      }

      const targetElement = document.querySelector(href);
      if (!targetElement) return;

      event.preventDefault();
      closeMenu();
      targetElement.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    });
  });

  // Active nav link highlight while scrolling
  const sections = document.querySelectorAll('main section[id]');
  const navAnchors = document.querySelectorAll('.nav-links a[href^="#"]');

  if ('IntersectionObserver' in window && sections.length && navAnchors.length) {
    const activeObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.getAttribute('id');
          navAnchors.forEach((link) => {
            link.classList.toggle('active', link.getAttribute('href') === `#${id}`);
          });
        });
      },
      { rootMargin: '-30% 0px -55% 0px' }
    );

    sections.forEach((section) => activeObserver.observe(section));
  }

  // Scroll reveal animations
  const revealElements = document.querySelectorAll('.reveal');

  if (prefersReducedMotion || !('IntersectionObserver' in window)) {
    revealElements.forEach((el) => el.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12 }
    );

    revealElements.forEach((el) => revealObserver.observe(el));
  }

  initGitHubProjects();
}

// --- Load GitHub Repositories Dynamically ---
const GITHUB_CONFIG = {
  username: 'SujeetKrJha',
  includeForks: true,     // Set false to hide forked repositories
  includeArchived: false, // Set true to show archived repositories
  excludeRepos: [],       // Example: ['SujeetKrJha'] to hide profile README repo
  maxRepos: null,         // Set a number (e.g. 12) or null to show all
  cacheMinutes: 15,
  timeoutMs: 10000,
};

function getSafeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }

  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch (e) {
    return null;
  }
}

function getRepoLiveUrl(repo) {
  const homepageUrl = getSafeUrl(repo.homepage);
  if (homepageUrl) return homepageUrl;

  if (repo.has_pages && repo.name) {
    const userSite = `${GITHUB_CONFIG.username.toLowerCase()}.github.io`;
    return repo.name.toLowerCase() === userSite
      ? `https://${userSite}/`
      : `https://${userSite}/${encodeURIComponent(repo.name)}/`;
  }

  return null;
}

function readRepoCache(cacheKey) {
  try {
    const raw = sessionStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const maxAgeMs = GITHUB_CONFIG.cacheMinutes * 60 * 1000;
    if (
      !parsed ||
      !Array.isArray(parsed.data) ||
      parsed.data.length === 0 ||
      Date.now() - parsed.timestamp > maxAgeMs
    ) {
      return null;
    }
    return parsed.data;
  } catch (e) {
    return null;
  }
}

function writeRepoCache(cacheKey, data) {
  if (!Array.isArray(data) || data.length === 0) return;
  try {
    sessionStorage.setItem(cacheKey, JSON.stringify({ timestamp: Date.now(), data }));
  } catch (e) {
    // Ignore storage errors (e.g., private browsing quota)
  }
}

function normalizeRepo(repo) {
  return {
    name: repo.name || '',
    description: repo.description || '',
    language: repo.language || '',
    topics: Array.isArray(repo.topics) ? repo.topics : [],
    stargazers_count: typeof repo.stargazers_count === 'number' ? repo.stargazers_count : 0,
    forks_count: typeof repo.forks_count === 'number' ? repo.forks_count : 0,
    updated_at: repo.updated_at || '',
    html_url: repo.html_url || '',
    homepage: repo.homepage || '',
    has_pages: Boolean(repo.has_pages),
    fork: Boolean(repo.fork),
    archived: Boolean(repo.archived),
  };
}

async function fetchWithTimeout(url, options, timeoutMs) {
  if (typeof AbortController === 'undefined') {
    return fetch(url, options);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, Object.assign({}, options, { signal: controller.signal }));
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAllPublicRepos(username) {
  const cacheKey = `gh_repos_${username.toLowerCase()}`;
  const cached = readRepoCache(cacheKey);
  if (cached) return cached;

  const allRepos = [];
  const perPage = 100;
  const maxPages = 5;

  for (let page = 1; page <= maxPages; page += 1) {
    const url = `https://api.github.com/users/${encodeURIComponent(
      username
    )}/repos?sort=updated&direction=desc&per_page=${perPage}&page=${page}`;

    const response = await fetchWithTimeout(
      url,
      { headers: { Accept: 'application/vnd.github+json' } },
      GITHUB_CONFIG.timeoutMs
    );

    if (!response.ok) {
      if (response.status === 403 || response.status === 429) {
        throw new Error(`GitHub API rate limit reached (HTTP ${response.status}).`);
      }
      if (response.status === 404) {
        throw new Error(`GitHub user "${username}" was not found (HTTP 404).`);
      }
      throw new Error(`GitHub API returned HTTP ${response.status}.`);
    }

    const batch = await response.json();
    if (!Array.isArray(batch) || batch.length === 0) break;

    allRepos.push(...batch.map(normalizeRepo));
    if (batch.length < perPage) break;
  }

  writeRepoCache(cacheKey, allRepos);
  return allRepos;
}

function createProjectCard(repo) {
  const card = document.createElement('article');
  card.className = 'project-card dynamic-card';

  const info = document.createElement('div');
  info.className = 'project-info';

  const header = document.createElement('div');
  header.className = 'project-header';

  const title = document.createElement('h3');
  title.textContent = repo.name;
  header.appendChild(title);

  if (repo.archived) {
    const badge = document.createElement('span');
    badge.className = 'repo-badge';
    badge.textContent = 'Archived';
    header.appendChild(badge);
  } else if (repo.fork) {
    const badge = document.createElement('span');
    badge.className = 'repo-badge';
    badge.textContent = 'Fork';
    header.appendChild(badge);
  }

  const desc = document.createElement('p');
  desc.textContent = repo.description || 'No description added on GitHub yet.';

  const tags = [];
  if (repo.language) tags.push(repo.language);
  for (const topic of repo.topics) {
    if (!tags.some((t) => t.toLowerCase() === topic.toLowerCase())) {
      tags.push(topic);
    }
    if (tags.length >= 4) break;
  }

  const techList = document.createElement('ul');
  techList.className = 'tech-stack';
  tags.forEach((tag) => {
    const li = document.createElement('li');
    li.textContent = tag;
    techList.appendChild(li);
  });

  const meta = document.createElement('div');
  meta.className = 'project-meta';

  const stars = document.createElement('span');
  stars.innerHTML = '<i class="far fa-star" aria-hidden="true"></i>';
  stars.appendChild(document.createTextNode(` ${repo.stargazers_count}`));

  const forks = document.createElement('span');
  forks.innerHTML = '<i class="fas fa-code-branch" aria-hidden="true"></i>';
  forks.appendChild(document.createTextNode(` ${repo.forks_count}`));

  meta.append(stars, forks);

  if (repo.updated_at) {
    const updatedDate = new Date(repo.updated_at);
    if (!Number.isNaN(updatedDate.getTime())) {
      const updated = document.createElement('span');
      updated.textContent = `Updated ${updatedDate.toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
      })}`;
      meta.appendChild(updated);
    }
  }

  const links = document.createElement('div');
  links.className = 'project-links';

  const codeUrl = getSafeUrl(repo.html_url);
  if (codeUrl) {
    const codeLink = document.createElement('a');
    codeLink.href = codeUrl;
    codeLink.target = '_blank';
    codeLink.rel = 'noopener noreferrer';
    codeLink.innerHTML = '<i class="fab fa-github" aria-hidden="true"></i> Code';
    links.appendChild(codeLink);
  }

  const liveUrl = getRepoLiveUrl(repo);
  if (liveUrl) {
    const liveLink = document.createElement('a');
    liveLink.href = liveUrl;
    liveLink.target = '_blank';
    liveLink.rel = 'noopener noreferrer';
    liveLink.innerHTML = '<i class="fas fa-external-link-alt" aria-hidden="true"></i> Live Demo';
    links.appendChild(liveLink);
  }

  info.append(header, desc);
  if (tags.length > 0) info.appendChild(techList);
  info.append(meta, links);
  card.appendChild(info);

  return card;
}

function initGitHubProjects() {
  const grid = document.getElementById('projects-grid');
  const countEl = document.getElementById('projects-count');
  const searchInput = document.getElementById('repo-search');
  const sortSelect = document.getElementById('repo-sort');
  if (!grid) return;

  const excludedSet = new Set(GITHUB_CONFIG.excludeRepos.map((name) => name.toLowerCase()));
  let baseRepos = [];

  function render() {
    const query = (searchInput && searchInput.value ? searchInput.value : '').trim().toLowerCase();
    const sortBy = sortSelect && sortSelect.value ? sortSelect.value : 'updated';

    let filtered = baseRepos.filter((repo) => {
      if (!query) return true;
      const haystack = [repo.name, repo.description, repo.language, ...repo.topics]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });

    filtered.sort((a, b) => {
      if (sortBy === 'stars') {
        return b.stargazers_count - a.stargazers_count;
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      return (Date.parse(b.updated_at) || 0) - (Date.parse(a.updated_at) || 0);
    });

    if (typeof GITHUB_CONFIG.maxRepos === 'number' && GITHUB_CONFIG.maxRepos > 0) {
      filtered = filtered.slice(0, GITHUB_CONFIG.maxRepos);
    }

    grid.innerHTML = '';

    if (countEl) {
      countEl.textContent =
        filtered.length === baseRepos.length
          ? `${filtered.length} public repositor${filtered.length === 1 ? 'y' : 'ies'} loaded from GitHub`
          : `Showing ${filtered.length} of ${baseRepos.length} repositories`;
    }

    if (filtered.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'projects-status';
      empty.textContent = query
        ? `No repositories matched "${searchInput.value.trim()}".`
        : 'No public repositories found.';
      grid.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    filtered.forEach((repo) => fragment.appendChild(createProjectCard(repo)));
    grid.appendChild(fragment);
  }

  async function loadRepos() {
    if (countEl) countEl.textContent = 'Loading public repositories from GitHub…';
    grid.innerHTML = '';
    const loading = document.createElement('p');
    loading.className = 'projects-status';
    loading.textContent = 'Fetching repositories…';
    grid.appendChild(loading);

    try {
      const rawRepos = await fetchAllPublicRepos(GITHUB_CONFIG.username);
      baseRepos = rawRepos.filter((repo) => {
        if (!GITHUB_CONFIG.includeForks && repo.fork) return false;
        if (!GITHUB_CONFIG.includeArchived && repo.archived) return false;
        if (excludedSet.has(repo.name.toLowerCase())) return false;
        return true;
      });
      render();
    } catch (error) {
      const reason =
        error && error.name === 'AbortError'
          ? 'Request timed out after 10 seconds.'
          : (error && error.message) || 'Network or connection error.';

      if (countEl) countEl.textContent = 'Could not load repositories automatically.';
      grid.innerHTML = '';

      const fallback = document.createElement('div');
      fallback.className = 'projects-status';

      const msg = document.createElement('p');
      msg.textContent = `${reason} Use the button below to view them directly on GitHub.`;

      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn secondary-btn';
      retryBtn.style.marginTop = '1rem';
      retryBtn.textContent = 'Retry';
      retryBtn.addEventListener('click', loadRepos);

      fallback.append(msg, retryBtn);
      grid.appendChild(fallback);
      console.error('GitHub repos fetch error:', error);
    }
  }

  if (searchInput) searchInput.addEventListener('input', render);
  if (sortSelect) sortSelect.addEventListener('change', render);

  loadRepos();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPortfolio);
} else {
  initPortfolio();
}

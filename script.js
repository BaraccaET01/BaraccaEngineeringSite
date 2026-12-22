(() => {
  const gtmId = window.BET_GTM_CONTAINER_ID || '';
  const analyticsId = window.BET_GA_MEASUREMENT_ID || '';
  if (/^GTM-[A-Z0-9]+$/i.test(gtmId) && /^G-[A-Z0-9]+$/i.test(analyticsId)) {
    const consentKey = 'bet-analytics-consent-v1';
    const readConsent = () => { try { return localStorage.getItem(consentKey); } catch (_) { return null; } };
    const saveConsent = (choice) => { try { localStorage.setItem(consentKey, choice); } catch (_) {} };
    let analyticsStarted = false;
    const startAnalytics = () => {
      if (analyticsStarted) return;
      analyticsStarted = true;
      window.dataLayer = window.dataLayer || [];
      window.gtag = function(){ window.dataLayer.push(arguments); };
      window.gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      window.gtag('consent', 'update', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      window.dataLayer.push({ bet_ga_measurement_id: analyticsId });
      window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
      const tag = document.createElement('script');
      tag.async = true;
      tag.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(gtmId);
      document.head.append(tag);
    };
    const banner = document.createElement('aside');
    banner.className = 'analytics-consent';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Preferenze di misurazione');
    banner.hidden = true;
    banner.innerHTML = '<div class="analytics-consent-copy"><span class="analytics-consent-kicker">PREFERENZE / PRIVACY</span><p>Possiamo usare Google Analytics per capire come viene usato il sito. Si attiva solo se scegli “Consenti”.</p><a class="analytics-policy-link" href="cookie-policy.html">Leggi la Cookie Policy ↗</a></div><div class="analytics-consent-actions"><button type="button" class="analytics-deny">Rifiuta</button><button type="button" class="analytics-accept">Consenti analytics</button></div>';
    const settings = document.createElement('button');
    settings.type = 'button';
    settings.className = 'analytics-settings';
    settings.textContent = 'Preferenze analytics';
    settings.setAttribute('aria-label', 'Apri le preferenze analytics');
    const openConsent = () => { banner.hidden = false; banner.querySelector('.analytics-accept').focus(); };
    const closeConsent = () => { banner.hidden = true; settings.focus(); };
    banner.querySelector('.analytics-accept').addEventListener('click', () => { saveConsent('granted'); closeConsent(); startAnalytics(); });
    banner.querySelector('.analytics-deny').addEventListener('click', () => {
      saveConsent('denied');
      if (window.gtag) window.gtag('consent', 'update', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      closeConsent();
    });
    settings.addEventListener('click', openConsent);
    document.body.append(banner, settings);
    if (readConsent() === 'granted') startAnalytics();
    else if (!readConsent() && !location.pathname.endsWith('/cookie-policy.html') && location.pathname !== 'cookie-policy.html') openConsent();
  }
  const cleanArticleHtml = (html) => {
    const allowed = new Set(['P', 'H2', 'H3', 'STRONG', 'B', 'EM', 'I', 'U', 'A', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'BR']);
    const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const cleanNode = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent || '');
      if (node.nodeType !== Node.ELEMENT_NODE) return document.createDocumentFragment();
      if (!allowed.has(node.tagName)) {
        const fragment = document.createDocumentFragment();
        Array.from(node.childNodes).forEach((child) => fragment.append(cleanNode(child)));
        return fragment;
      }
      const clean = document.createElement(node.tagName.toLowerCase());
      if (node.tagName === 'A') {
        const href = node.getAttribute('href') || '';
        if (/^(https?:|mailto:)/i.test(href)) {
          clean.href = href;
          clean.target = '_blank';
          clean.rel = 'noopener noreferrer';
        }
      }
      Array.from(node.childNodes).forEach((child) => clean.append(cleanNode(child)));
      return clean;
    };
    const output = document.createElement('div');
    Array.from(parsed.body.childNodes).forEach((node) => output.append(cleanNode(node)));
    return output;
  };
  // Archivio HTML di riserva: con Supabase configurato, Home e News usano solo il database.
  const NEWS_ARTICLES = Array.from(document.querySelectorAll('.news-source .news-entry')).map((entry) => ({
    id: entry.dataset.id || '',
    title: entry.querySelector('[data-title]')?.textContent.trim() || '',
    summary: entry.querySelector('[data-summary]')?.textContent.trim() || '',
    createdAt: entry.dataset.date || '',
    category: entry.dataset.category || '',
    imageUrl: entry.dataset.image || '',
    visual: entry.dataset.visual || 'car',
    body: Array.from(entry.querySelectorAll('[data-body] p')).map((paragraph) => paragraph.textContent.trim())
  }));

  const BET_HISTORY = [
    {
      id: 'stem-racing-2025-2026',
      year: 'A.S. 2025/2026',
      type: 'RISULTATO',
      title: '5° posto nella classifica generale',
      imageUrl: 'https://lh3.googleusercontent.com/pw/AP1GczMGvbO3kT-x2hxdlOfQiJrxi1EUYmGyV6kt-OIhqKn3ldentl1AFOmlDWM-vJ3pkESyyw5bvVeS2SBKp4LcBo1LqS2Pu6Aq6CC-XSUefhdl_PPlhViUD4Ie0R_RZQBbX0Ag0kxqNr87OXkh7tlYnt5xBw=w1215-h911-s-no-gm?authuser=0',
      event: 'Competizione STEM Racing',
      result: 'Premio per la Miglior Ingegneria del Veicolo, assegnato dai giudici per la qualità della progettazione, la gestione dei pesi e lo sviluppo del pacchetto aerodinamico.'
    }
  ];

  const body = document.body;
  const themeButton = document.querySelector('.theme-toggle');
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const media = window.matchMedia('(prefers-color-scheme: light)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const applyTheme = (theme, animate = false) => {
    const dark = theme === 'dark';
    const light = !dark;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    body.classList.toggle('light', light);
    document.querySelectorAll('.stem-racing-footer-logo[data-light-src]').forEach((logo) => {
      logo.src = light ? logo.dataset.lightSrc : logo.dataset.darkSrc;
    });
    themeButton.setAttribute('aria-checked', String(dark));
    themeButton.setAttribute('aria-label', 'Modalità scura');
    themeButton.title = dark ? 'Passa alla modalità chiara' : 'Passa alla modalità scura';
    themeMeta.content = light ? '#e0e1dd' : '#0d1b2a';
    if (animate) {
      body.classList.remove('theme-switching');
      void body.offsetWidth;
      body.classList.add('theme-switching');
      window.setTimeout(() => body.classList.remove('theme-switching'), 950);
    }
  };
  let savedTheme = null;
  try { savedTheme = localStorage.getItem('theme') || localStorage.getItem('bet-theme'); } catch (_) {}
  applyTheme(savedTheme || (media.matches ? 'light' : 'dark'));
  themeButton.addEventListener('click', () => {
    const theme = themeButton.getAttribute('aria-checked') === 'true' ? 'light' : 'dark';
    try { localStorage.setItem('theme', theme); localStorage.setItem('bet-theme', theme); } catch (_) {}
    applyTheme(theme, true);
  });
  media.addEventListener('change', (event) => {
    let hasSavedTheme = false;
    try { hasSavedTheme = !!(localStorage.getItem('theme') || localStorage.getItem('bet-theme')); } catch (_) {}
    if (!hasSavedTheme) applyTheme(event.matches ? 'light' : 'dark');
  });

  const menuButton = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.main-nav');
  nav.querySelectorAll('[data-page]').forEach((link) => {
    if (link.dataset.page === body.dataset.page) link.setAttribute('aria-current', 'page');
  });
  menuButton.addEventListener('click', () => {
    const open = menuButton.getAttribute('aria-expanded') !== 'true';
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Chiudi il menu' : 'Apri il menu');
    nav.classList.toggle('is-open', open);
  });
  nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => {
    nav.classList.remove('is-open');
    menuButton.setAttribute('aria-expanded', 'false');
  }));

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const dateValue = (date) => Date.parse(date + 'T12:00:00Z');
  const dateLabel = (date) => new Intl.DateTimeFormat('it-IT', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC'
  }).format(new Date(dateValue(date))).replace('.', '').toUpperCase();
  const historyGrid = document.querySelector('.achievement-grid');
  if (historyGrid && BET_HISTORY.length) {
    const history = BET_HISTORY
      .filter((item) => item.id && item.year && item.type && item.title)
      .sort((a, b) => Number((String(b.year).match(/\d{4}/) || ['0'])[0]) - Number((String(a.year).match(/\d{4}/) || ['0'])[0]));
    historyGrid.innerHTML = history.map((item) => {
      const cover = item.imageUrl
        ? '<img src="' + escapeHtml(item.imageUrl) + '" alt="" loading="lazy">'
        : '<span class="achievement-cover-mark">BET</span>';
      return '<article class="achievement-card"><div class="achievement-cover">' + cover + '</div><div class="achievement-card-copy"><span class="achievement-type">' + escapeHtml(item.type) + ' / ' + escapeHtml(item.year) + '</span><h4>' + escapeHtml(item.title) + '</h4><p>' + escapeHtml(item.event || '') + '</p><b>' + escapeHtml(item.result || '') + '</b></div></article>';
    }).join('');
  }
  const sortNews = (articles) => articles
    .filter((item) => item.id && item.title && item.createdAt && Number.isFinite(dateValue(item.createdAt)))
    .sort((a, b) => dateValue(b.createdAt) - dateValue(a.createdAt));
  const liveNewsConfig = window.BET_SUPABASE_CONFIG || {};
  const liveNewsConfigured = Boolean(liveNewsConfig.url && !liveNewsConfig.url.includes('YOUR-PROJECT') && liveNewsConfig.publishableKey && !liveNewsConfig.publishableKey.includes('REPLACE_WITH'));
  let liveNewsEmptyMessage = liveNewsConfigured ? 'Caricamento news dal database…' : 'Nuovi aggiornamenti dal garage arriveranno presto.';
  let sortedNews = liveNewsConfigured ? [] : sortNews(NEWS_ARTICLES);
  const visualMarkup = (visual) => {
    if (visual === 'partner') return '<div class="news-graphic partner-graphic"><b>BET</b><span>×</span><b>+</b></div>';
    if (visual === 'airflow') return '<div class="news-graphic airflow"><span></span><span></span><span></span><b>CFD</b></div>';
    return '<div class="news-graphic car-graphic"><span>BET</span><i></i></div>';
  };
  const articleCard = (item, index) => {
    const cover = item.imageUrl
      ? '<img class="article-cover" src="' + escapeHtml(item.imageUrl) + '" alt="" loading="lazy">'
      : visualMarkup(item.visual);
    const visualClass = ['news-image-one', 'news-image-two', 'news-image-three'][index % 3];
    return '<article class="news-card"><button class="news-image ' + visualClass + '" type="button" data-article-id="' + escapeHtml(item.id) + '" aria-label="Leggi: ' + escapeHtml(item.title) + '"><span class="news-category">' + escapeHtml(item.category || 'BET / NEWS') + '</span>' + cover + '<span class="news-open" aria-hidden="true">↗</span></button><div class="news-meta"><span>AGGIORNAMENTO TEAM</span><time datetime="' + escapeHtml(item.createdAt) + '">' + dateLabel(item.createdAt) + '</time></div><h3><button class="article-title" type="button" data-article-id="' + escapeHtml(item.id) + '">' + escapeHtml(item.title) + '</button></h3><p>' + escapeHtml(item.summary || '') + '</p></article>';
  };
  const renderNewsGrids = () => document.querySelectorAll('.news-grid').forEach((grid) => {
    const items = body.dataset.page === 'news' ? sortedNews : sortedNews.slice(0, 3);
    grid.innerHTML = items.map(articleCard).join('');
    if (!items.length) grid.innerHTML = '<p class="news-empty">' + escapeHtml(liveNewsEmptyMessage) + '</p>';
  });
  renderNewsGrids();
  if (body.dataset.page === 'home' && location.protocol !== 'file:' && !liveNewsConfigured) {
    fetch('news.html', { cache: 'no-store' }).then((response) => {
      if (!response.ok) throw new Error('Archivio News non disponibile');
      return response.text();
    }).then((html) => new DOMParser().parseFromString(html, 'text/html'))
      .then((newsDocument) => {
        const latest = Array.from(newsDocument.querySelectorAll('.news-source .news-entry')).map((entry) => ({
          id: entry.dataset.id || '',
          title: entry.querySelector('[data-title]')?.textContent.trim() || '',
          summary: entry.querySelector('[data-summary]')?.textContent.trim() || '',
          createdAt: entry.dataset.date || '',
          category: entry.dataset.category || '',
          imageUrl: entry.dataset.image || '',
          visual: entry.dataset.visual || 'car',
          body: Array.from(entry.querySelectorAll('[data-body] p')).map((paragraph) => paragraph.textContent.trim())
        }));
        if (latest.length) {
          sortedNews = sortNews(latest);
          renderNewsGrids();
        }
      }).catch(() => {});
  }

  if (liveNewsConfigured && window.supabase?.createClient) {
    const publicNewsClient = window.supabase.createClient(liveNewsConfig.url, liveNewsConfig.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const refreshLiveNews = async () => {
      const { data, error } = await publicNewsClient.from('articles')
        .select('id, slug, title, summary, body, category, image_url, created_at, published')
        .eq('published', true).order('created_at', { ascending: false }).limit(100);
      if (error) {
        sortedNews = [];
        liveNewsEmptyMessage = 'Impossibile caricare le news dal database. Riprova più tardi.';
        renderNewsGrids();
        return;
      }
      const liveArticles = (data || []).map((item) => ({
          id: item.id,
          title: item.title,
          summary: item.summary || '',
          createdAt: item.created_at,
          category: item.category || 'BET / NEWS',
          imageUrl: item.image_url || '',
          visual: 'car',
          body: String(item.body || ''),
      }));
      sortedNews = sortNews(liveArticles);
      liveNewsEmptyMessage = sortedNews.length ? '' : 'Nessuna news pubblicata al momento.';
      renderNewsGrids();
    };
    refreshLiveNews().catch(() => {
      sortedNews = [];
      liveNewsEmptyMessage = 'Impossibile caricare le news dal database. Riprova più tardi.';
      renderNewsGrids();
    });
    publicNewsClient.channel('bet-published-news')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'articles' }, refreshLiveNews)
      .subscribe();
  } else if (liveNewsConfigured) {
    sortedNews = [];
    liveNewsEmptyMessage = 'Client Supabase non caricato. Riprova più tardi.';
    renderNewsGrids();
  }

  const sponsorPackages = document.querySelector('#sponsor-packages');
  if (sponsorPackages) {
    let sponsorStorageClient = null;
    const sponsorTiers = [
      { key: 'main', label: 'MAIN' },
      { key: 'medium', label: 'PARTNER' },
      { key: 'low', label: 'MINOR' },
    ];
    const renderSponsors = (sponsors, emptyText = 'Nessun partner in questo pacchetto al momento.') => {
      sponsorPackages.replaceChildren();
      sponsorTiers.forEach((tier) => {
        const section = document.createElement('section');
        section.className = 'partner-package';
        section.dataset.tier = tier.key;
        const heading = document.createElement('div');
        heading.className = 'partner-package-heading';
        const title = document.createElement('h3');
        title.textContent = tier.label;
        heading.append(title);
        const list = document.createElement('div');
        list.className = 'partner-logos';
        const items = sponsors.filter((sponsor) => sponsor.tier === tier.key);
        if (!items.length) {
          const empty = document.createElement('p');
          empty.className = 'sponsor-package-empty';
          empty.textContent = emptyText;
          list.append(empty);
        } else {
          items.forEach((sponsor) => {
            const card = document.createElement('article');
            card.className = 'sponsor-card';
            const trigger = document.createElement('button');
            trigger.type = 'button';
            trigger.className = 'sponsor-card-trigger';
            trigger.setAttribute('aria-expanded', 'false');
            trigger.setAttribute('aria-label', 'Mostra informazioni su ' + sponsor.name);
            const frame = document.createElement('span');
            frame.className = 'sponsor-logo-frame';
            const image = document.createElement('img');
            image.className = 'partner-logo-image';
            image.src = publicSponsorImageUrl(sponsor.image_path);
            image.alt = 'Logo ' + sponsor.name;
            image.loading = 'lazy';
            frame.append(image);
            trigger.append(frame);
            const info = document.createElement('div');
            info.className = 'sponsor-card-info';
            const tierLabel = document.createElement('span');
            tierLabel.textContent = tier.label.toUpperCase() + ' SPONSOR';
            const name = document.createElement('h4');
            name.textContent = sponsor.name;
            const description = document.createElement('p');
            description.textContent = sponsor.description || '';
            info.append(tierLabel, name, description);
            if (sponsor.website_url) {
              const website = document.createElement('a');
              website.className = 'sponsor-website';
              website.href = sponsor.website_url;
              website.target = '_blank';
              website.rel = 'noopener noreferrer';
              website.textContent = 'Visita il sito ↗';
              info.append(website);
            }
            trigger.addEventListener('click', () => {
              const open = !card.classList.contains('is-open');
              sponsorPackages.querySelectorAll('.sponsor-card.is-open').forEach((openCard) => {
                openCard.classList.remove('is-open');
                openCard.querySelector('.sponsor-card-trigger')?.setAttribute('aria-expanded', 'false');
              });
              card.classList.toggle('is-open', open);
              trigger.setAttribute('aria-expanded', String(open));
            });
            card.append(trigger, info);
            list.append(card);
          });
        }
        section.append(heading, list);
        sponsorPackages.append(section);
      });
      sponsorPackages.setAttribute('aria-busy', 'false');
    };
    const publicSponsorImageUrl = (imagePath) => {
      return sponsorStorageClient?.storage.from('sponsor-images').getPublicUrl(imagePath).data.publicUrl || '';
    };
    if (!liveNewsConfigured || !window.supabase?.createClient) {
      renderSponsors([], 'Database sponsor non configurato.');
    } else {
      const sponsorClient = window.supabase.createClient(liveNewsConfig.url, liveNewsConfig.publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      sponsorStorageClient = sponsorClient;
      const refreshSponsors = async () => {
        const { data, error } = await sponsorClient.from('sponsors')
          .select('id, name, description, tier, image_path, website_url, sort_order, active')
          .eq('active', true).order('sort_order').order('name');
        if (error) {
          renderSponsors([], 'Impossibile caricare gli sponsor. Riprova più tardi.');
          return;
        }
        renderSponsors(data || []);
      };
      refreshSponsors().catch(() => renderSponsors([], 'Impossibile caricare gli sponsor. Riprova più tardi.'));
      sponsorClient.channel('bet-public-sponsors')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sponsors' }, refreshSponsors)
        .subscribe();
    }
  }

  const newsDialog = document.createElement('dialog');
  newsDialog.className = 'article-dialog';
  newsDialog.setAttribute('aria-labelledby', 'article-dialog-title');
  newsDialog.innerHTML = '<div class="article-dialog-inner"><button class="dialog-close" type="button" aria-label="Chiudi articolo">×</button><div class="dialog-cover"></div><div class="dialog-copy"><p class="eyebrow dialog-category"></p><time class="dialog-date"></time><h2 id="article-dialog-title"></h2><p class="dialog-summary"></p><div class="dialog-body"></div></div></div>';
  document.body.append(newsDialog);
  document.querySelectorAll('.news-grid').forEach((grid) => grid.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-article-id]');
    if (!trigger) return;
    const item = sortedNews.find((entry) => entry.id === trigger.dataset.articleId);
    if (!item) return;
    newsDialog.querySelector('.dialog-category').textContent = item.category || 'BET / NEWS';
    newsDialog.querySelector('.dialog-date').textContent = dateLabel(item.createdAt);
    newsDialog.querySelector('#article-dialog-title').textContent = item.title;
    newsDialog.querySelector('.dialog-summary').textContent = item.summary || '';
    const cover = newsDialog.querySelector('.dialog-cover');
    cover.replaceChildren();
    if (item.imageUrl) {
      const image = new Image();
      image.src = item.imageUrl;
      image.alt = '';
      cover.append(image);
      cover.hidden = false;
    } else {
      cover.hidden = true;
    }
    const story = newsDialog.querySelector('.dialog-body');
    if (Array.isArray(item.body)) {
      story.replaceChildren(...item.body.filter(Boolean).map((paragraph) => {
        const element = document.createElement('p');
        element.textContent = paragraph;
        return element;
      }));
    } else {
      const rawBody = item.body || '';
      if (/<\/?[a-z][\s\S]*>/i.test(rawBody)) story.replaceChildren(cleanArticleHtml(rawBody));
      else story.replaceChildren(...rawBody.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean).map((paragraph) => {
        const element = document.createElement('p');
        element.textContent = paragraph;
        return element;
      }));
    }
    newsDialog.showModal();
  }));
  newsDialog.querySelector('.dialog-close').addEventListener('click', () => newsDialog.close());
  newsDialog.addEventListener('click', (event) => {
    if (event.target === newsDialog) newsDialog.close();
  });

  const revealObserver = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('is-visible');
      revealObserver.unobserve(entry.target);
    }
  }), { threshold: 0.12 });
  document.querySelectorAll('.value-card,.about-heading,.about-columns,.team-card,.team-note,.benefits article,.news-card,.legal-grid article').forEach((element) => {
    element.classList.add('reveal');
    revealObserver.observe(element);
  });

  const timeline = document.querySelector('.timeline');
  const timelineItems = [...document.querySelectorAll('.timeline-item')];
  const trackSvg = timeline?.querySelector('.timeline-race-track');
  const trackBase = trackSvg?.querySelector('.timeline-road-base');
  const trackCenter = trackSvg?.querySelector('.timeline-road-center');
  const trackProgress = trackSvg?.querySelector('.timeline-road-progress');
  const trackCar = trackSvg?.querySelector('.timeline-f1-car');
  const inspector = document.querySelector('.journey-inspector');
  const inspectorTitle = inspector?.querySelector('.inspector-title');
  const inspectorTag = inspector?.querySelector('.inspector-tag');
  const inspectorMetricA = inspector?.querySelector('.metric-a');
  const inspectorMetricB = inspector?.querySelector('.metric-b');
  const inspectorOutput = inspector?.querySelector('.output-value');
  const inspectorProgress = inspector?.querySelector('.inspector-progress b');
  const inspectorDrawings = inspector?.querySelectorAll('.blueprint-drawing');
  let activeTimelineStep = '';
  let timelineTrackLength = 0;
  const drawTimelineTrack = () => {
    if (!timeline || !trackSvg || !timelineItems.length) return;
    const bounds = trackSvg.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    trackSvg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    const points = timelineItems.map((item) => {
      const box = item.querySelector('.timeline-index').getBoundingClientRect();
      return { x: box.left + box.width / 2 - bounds.left, y: box.top + box.height / 2 - bounds.top };
    });
    let path = 'M ' + points[0].x + ' ' + points[0].y;
    const bend = Math.min(62, Math.max(18, width * 0.07));
    for (let i = 0; i < points.length - 1; i += 1) {
      const from = points[i];
      const to = points[i + 1];
      const side = i % 2 === 0 ? 1 : -1;
      const offset = side * bend;
      const deltaY = to.y - from.y;
      path += ' C ' + (from.x + offset) + ' ' + (from.y + deltaY * 0.34) + ', ' + (to.x + offset) + ' ' + (to.y - deltaY * 0.34) + ', ' + to.x + ' ' + to.y;
    }
    [trackBase, trackCenter, trackProgress].forEach((stroke) => stroke?.setAttribute('d', path));
    timelineTrackLength = trackBase?.getTotalLength() || 0;
    if (trackProgress && timelineTrackLength) {
      trackProgress.style.strokeDasharray = String(timelineTrackLength);
      trackProgress.style.strokeDashoffset = String(timelineTrackLength);
    }
  };
  const tapeSection = document.querySelector('.manifesto');
  const tape = document.querySelector('.manifesto-lines');
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const updateScrollEffects = () => {
    const view = window.innerHeight;
    const hero = document.querySelector('.hero');
    const heroVisual = document.querySelector('.car-stage');
    if (hero && heroVisual) {
      const heroRect = hero.getBoundingClientRect();
      const pinnedHero = hero.querySelector('.hero-pinned');
      const scrollRunway = Math.max(1, hero.offsetHeight - (pinnedHero ? pinnedHero.offsetHeight : 0));
      const progress = reducedMotion.matches ? 0 : clamp((78 - heroRect.top) / scrollRunway, 0, 1);
      const racecar = hero.querySelector('.racecar');
      const exploded = Math.sin(progress * Math.PI);
      heroVisual.style.transform = 'translateY(' + (progress * 14) + 'px)';
      if (racecar) {
        racecar.style.setProperty('--spin', (progress * 360) + 'deg');
        [
          ['.car-wheels', 0, -34], ['.car-chassis', 0, 20], ['.car-aero', -30, -10],
          ['.car-cockpit', 0, -30], ['.car-wingplates', 0, -52], ['.car-wings', 42, 14],
          ['.car-diffuser', 0, 40]
        ].forEach(([selector, dx, dy]) => {
          hero.querySelectorAll(selector).forEach((part) => {
            part.style.transform = 'translate(' + (dx * exploded) + 'px,' + (dy * exploded) + 'px)';
          });
        });
      }
    }
    if (tapeSection && tape) {
      const rect = tapeSection.getBoundingClientRect();
      const progress = reducedMotion.matches ? 0.5 : clamp((view - rect.top) / (view + rect.height), 0, 1);
      const x = reducedMotion.matches ? 0 : -18 + progress * 36;
      tape.style.transform = 'translate3d(' + x + 'vw,0,0) rotate(-10deg)';
    }
    if (timeline) {
      const rect = timeline.getBoundingClientRect();
      const amount = clamp((view * 0.78 - rect.top) / (rect.height + view * 0.2), 0, 1);
      if (trackProgress && timelineTrackLength) {
        trackProgress.style.strokeDashoffset = String(timelineTrackLength * (1 - amount));
        const distance = timelineTrackLength * amount;
        const point = trackBase.getPointAtLength(distance);
        const ahead = trackBase.getPointAtLength(Math.min(timelineTrackLength, distance + 2));
        const angle = Math.atan2(ahead.y - point.y, ahead.x - point.x) * 180 / Math.PI;
        trackCar?.setAttribute('transform', 'translate(' + point.x + ' ' + point.y + ') rotate(' + (angle - 90) + ')');
      }
      const focusLine = view * 0.46;
      const activeItem = timelineItems.reduce((closest, item) => {
        const rect = item.getBoundingClientRect();
        const center = rect.top + rect.height / 2;
        return !closest || Math.abs(center - focusLine) < closest.distance ? { item, distance: Math.abs(center - focusLine) } : closest;
      }, null)?.item;
      timelineItems.forEach((item) => item.classList.toggle('is-active', item === activeItem));
      if (activeItem && inspector && activeTimelineStep !== activeItem.dataset.step) {
        activeTimelineStep = activeItem.dataset.step;
        inspectorTitle.textContent = activeItem.querySelector('h3').textContent;
        inspectorTag.textContent = activeItem.dataset.tag;
        inspectorMetricA.textContent = activeItem.dataset.metricA;
        inspectorMetricB.textContent = activeItem.dataset.metricB;
        inspectorOutput.textContent = activeItem.dataset.output;
        inspectorProgress.textContent = activeTimelineStep;
        inspectorDrawings.forEach((drawing) => drawing.classList.toggle('is-current', drawing.classList.contains('blueprint-' + activeTimelineStep)));
        inspector.classList.remove('is-updating');
        void inspector.offsetWidth;
        inspector.classList.add('is-updating');
      }
    }
  };
  timelineItems.forEach((item) => {
    item.addEventListener('click', () => item.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'center' }));
    item.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        item.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'center' });
      }
    });
  });
  let ticking = false;
  const onScroll = () => {
    if (!ticking) {
      window.requestAnimationFrame(() => { updateScrollEffects(); ticking = false; });
      ticking = true;
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { drawTimelineTrack(); onScroll(); });
  drawTimelineTrack();
  document.fonts?.ready.then(() => { drawTimelineTrack(); updateScrollEffects(); });
  updateScrollEffects();

  const form = document.querySelector('#contact-form');
  if (form) {
    const status = form.querySelector('.form-status');
    const getEmailDraft = () => {
      const data = new FormData(form);
      return {
        subject: '[BET] ' + data.get('subject') + ' — ' + data.get('name'),
        body: ['Nome: ' + data.get('name'), 'Email: ' + data.get('email'), '', data.get('message')].join('\n')
      };
    };
    const copyEmailDraft = async () => {
      if (!form.reportValidity()) return false;
      const draft = getEmailDraft();
      const text = 'A: info@baraccaengineering.it\nOggetto: ' + draft.subject + '\n\n' + draft.body;
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = 'Messaggio copiato. Puoi incollarlo nella tua email.';
        return true;
      } catch (_) {
        const field = document.createElement('textarea');
        field.value = text;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.append(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        status.textContent = copied ? 'Messaggio copiato. Puoi incollarlo nella tua email.' : 'La copia automatica non è riuscita: seleziona e copia i campi del modulo.';
        return copied;
      }
    };
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const draft = getEmailDraft();
      status.textContent = 'Apro il programma email; controlla la bozza e premi Invia.';
      window.location.href = 'mailto:info@baraccaengineering.it?subject=' + encodeURIComponent(draft.subject) + '&body=' + encodeURIComponent(draft.body);
    });
    form.querySelector('.copy-email-button')?.addEventListener('click', copyEmailDraft);
  }
})();
document.querySelectorAll(".team-card").forEach((card) => { card.addEventListener("click", () => { const active = !card.classList.contains("is-active"); document.querySelectorAll(".team-card.is-active").forEach((item) => { item.classList.remove("is-active"); item.setAttribute("aria-expanded", "false"); }); if (active) { card.classList.add("is-active"); card.setAttribute("aria-expanded", "true"); } }); card.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); card.click(); } }); });
const sponsorPage = document.querySelector(".sponsor-page"); if (sponsorPage) { const packages = [...sponsorPage.querySelectorAll(".partner-package")]; sponsorPage.querySelectorAll("[data-tier-filter]").forEach((button) => button.addEventListener("click", () => { const tier = button.dataset.tierFilter; sponsorPage.querySelectorAll("[data-tier-filter]").forEach((item) => item.setAttribute("aria-pressed", String(item === button))); packages.forEach((section) => { section.hidden = tier !== "all" && section.dataset.tier !== tier; }); })); sponsorPage.querySelectorAll(".sponsor-card-trigger").forEach((button) => button.addEventListener("click", () => { const card = button.closest(".sponsor-card"); const open = !card.classList.contains("is-open"); sponsorPage.querySelectorAll(".sponsor-card.is-open").forEach((item) => { item.classList.remove("is-open"); item.querySelector(".sponsor-card-trigger")?.setAttribute("aria-expanded", "false"); }); if (open) { card.classList.add("is-open"); button.setAttribute("aria-expanded", "true"); } })); }

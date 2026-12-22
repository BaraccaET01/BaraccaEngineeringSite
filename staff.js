(() => {
  const config = window.BET_SUPABASE_CONFIG || {};
  const loginPanel = document.querySelector('#login-panel');
  const dashboard = document.querySelector('#dashboard');
  const loginForm = document.querySelector('#login-form');
  const loginStatus = document.querySelector('#login-status');
  const configNote = document.querySelector('#config-note');
  const globalStatus = document.querySelector('#global-status');
  const adminPanel = document.querySelector('#admin-panel');
  const sponsorPanel = document.querySelector('#sponsor-panel');
  const accountForm = document.querySelector('#account-form');
  const sponsorForm = document.querySelector('#sponsor-form');
  const sponsorStatus = document.querySelector('#sponsor-status');
  const articleBodyEditor = document.querySelector('#article-body-editor');
  const articleBodyValue = document.querySelector('#article-body-value');
  let supabaseClient = null;
  let currentUser = null;
  let currentProfile = null;
  let editingAccountId = null;
  let editingArticleId = null;
  let editingSponsorId = null;

  const setStatus = (element, message = '', success = false) => {
    element.textContent = message;
    element.classList.toggle('success', success);
  };
  const today = () => {
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  };
  const formatDate = (value) => {
    if (!value) return '';
    const date = new Date(value + 'T12:00:00');
    return new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: 'short', year: 'numeric' }).format(date).replace('.', '').toUpperCase();
  };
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
    return output.innerHTML;
  };
  const setLoggedOut = (message = '', success = false) => {
    currentUser = null;
    currentProfile = null;
    loginPanel.hidden = false;
    dashboard.hidden = true;
    setStatus(loginStatus, message, success);
  };
  const hasConfig = config.url && !config.url.includes('YOUR-PROJECT') &&
    config.publishableKey && !config.publishableKey.includes('REPLACE_WITH');
  let validProjectUrl = false;
  try {
    const parsedUrl = new URL(config.url);
    validProjectUrl = parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:';
  } catch (_) {
    validProjectUrl = false;
  }
  if (!hasConfig || !validProjectUrl || !window.supabase?.createClient) {
    configNote.hidden = false;
    const message = !hasConfig
      ? 'Completa staff-config.js con il Project URL e la chiave Publishable.'
      : !validProjectUrl
        ? 'Il Project URL non è valido: copia da Supabase l’URL completo che inizia con https://.'
        : 'Client Supabase non caricato: controlla la connessione e ricarica la pagina.';
    setStatus(loginStatus, message);
    loginForm.querySelector('button').disabled = true;
    return;
  }
  try {
    supabaseClient = window.supabase.createClient(config.url, config.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  } catch (error) {
    configNote.hidden = false;
    setStatus(loginStatus, 'Errore nella configurazione Supabase: ' + error.message);
    loginForm.querySelector('button').disabled = true;
    return;
  }

  const checkActiveProfile = async (user) => {
    const { data: profile, error } = await supabaseClient
      .from('staff_profiles').select('id, full_name, role, active, can_manage_sponsors').eq('id', user.id).maybeSingle();
    if (error || !profile || !profile.active) {
      await supabaseClient.auth.signOut();
      setLoggedOut('Questo account non è abilitato all’area staff. Contatta l’amministratore BET.');
      return;
    }
    currentUser = user;
    currentProfile = profile;
    loginPanel.hidden = true;
    dashboard.hidden = false;
    document.querySelector('#staff-name').textContent = profile.full_name || user.email || 'staff';
    document.querySelector('#role-pill').textContent = profile.role === 'admin' ? 'ADMIN' : 'STAFF';
    adminPanel.hidden = profile.role !== 'admin';
    sponsorPanel.hidden = profile.role !== 'admin' && profile.can_manage_sponsors !== true;
    document.querySelector('#article-form [name="created_at"]').value = today();
    setStatus(globalStatus, '');
    await loadArticles();
    if (!sponsorPanel.hidden) await loadSponsors();
    if (profile.role === 'admin') await loadAccounts();
  };

  const makeArticleRow = (article) => {
    const row = document.createElement('article');
    row.className = 'article-row';
    const copy = document.createElement('div');
    copy.className = 'row-copy';
    const title = document.createElement('h3');
    title.textContent = article.title;
    const summary = document.createElement('p');
    summary.textContent = article.summary || '';
    copy.append(title, summary);
    const meta = document.createElement('div');
    meta.className = 'row-meta';
    const date = document.createElement('time');
    date.textContent = formatDate(article.created_at);
    const state = document.createElement('span');
    state.className = 'publish-state';
    state.textContent = article.published ? 'PUBBLICATO' : 'BOZZA';
    meta.append(date, state);
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    if (currentProfile?.role === 'admin' || article.author_id === currentUser?.id) {
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'ghost-button';
      edit.textContent = 'Modifica';
      edit.addEventListener('click', () => beginArticleEdit(article));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'ghost-button danger-button';
      remove.textContent = 'Elimina';
      remove.addEventListener('click', () => deleteArticle(article));
      actions.append(edit, remove);
    }
    row.append(copy, meta, actions);
    return row;
  };

  const loadArticles = async () => {
    const list = document.querySelector('#article-list');
    list.replaceChildren();
    const { data, error } = await supabaseClient.from('articles')
      .select('id, slug, title, summary, body, category, image_url, created_at, published, author_id')
      .order('created_at', { ascending: false }).limit(100);
    if (error) {
      list.textContent = 'Non riesco a caricare gli articoli: ' + error.message;
      return;
    }
    if (!data.length) {
      list.textContent = 'Non ci sono ancora articoli salvati nel database.';
      return;
    }
    data.forEach((article) => list.append(makeArticleRow(article)));
  };

  const sponsorImageUrl = (imagePath) => imagePath
    ? supabaseClient.storage.from('sponsor-images').getPublicUrl(imagePath).data.publicUrl
    : '';
  const canManageSponsors = () => currentProfile?.active === true &&
    (currentProfile.role === 'admin' || currentProfile.can_manage_sponsors === true);
  const sponsorTierLabel = (tier) => ({ main: 'MAIN', medium: 'PARTNER', low: 'MINOR' }[tier] || String(tier || '').toUpperCase());

  const renderSponsorRow = (sponsor) => {
    const row = document.createElement('article');
    row.className = 'sponsor-admin-row';
    const image = document.createElement('img');
    image.src = sponsorImageUrl(sponsor.image_path);
    image.alt = '';
    image.loading = 'lazy';
    const copy = document.createElement('div');
    copy.className = 'sponsor-admin-copy';
    const title = document.createElement('h3');
    title.textContent = sponsor.name;
    const details = document.createElement('p');
    details.textContent = sponsorTierLabel(sponsor.tier) + ' · ' + (sponsor.active ? 'VISIBILE' : 'NASCOSTO') +
      (sponsor.description ? ' · ' + sponsor.description : '');
    copy.append(title, details);
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'ghost-button';
    edit.textContent = 'Modifica';
    edit.addEventListener('click', () => beginSponsorEdit(sponsor));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'ghost-button danger-button';
    remove.textContent = 'Elimina';
    remove.addEventListener('click', () => deleteSponsor(sponsor));
    actions.append(edit, remove);
    row.append(image, copy, actions);
    return row;
  };

  const loadSponsors = async () => {
    const list = document.querySelector('#sponsor-list');
    if (!list || !canManageSponsors()) return;
    list.replaceChildren();
    const { data, error } = await supabaseClient.from('sponsors')
      .select('id, name, description, tier, image_path, website_url, sort_order, active')
      .order('tier').order('sort_order').order('name');
    if (error) {
      list.textContent = 'Impossibile caricare gli sponsor: ' + error.message;
      return;
    }
    if (!data?.length) {
      list.textContent = 'Non ci sono ancora sponsor nel database.';
      return;
    }
    data.forEach((sponsor) => list.append(renderSponsorRow(sponsor)));
  };

  const resetSponsorForm = () => {
    editingSponsorId = null;
    sponsorForm.reset();
    sponsorForm.elements.tier.value = 'main';
    sponsorForm.elements.sort_order.value = '0';
    sponsorForm.elements.active.checked = true;
    const preview = document.querySelector('#sponsor-image-preview');
    preview.removeAttribute('src');
    preview.hidden = true;
    document.querySelector('#sponsor-image-hint').textContent = 'Il logo verrà caricato nello spazio immagini BET.';
    document.querySelector('#sponsors-heading').textContent = 'Gestione sponsor';
    document.querySelector('#sponsor-submit').innerHTML = 'Salva sponsor <span aria-hidden="true">↗</span>';
    document.querySelector('#cancel-sponsor-edit').hidden = true;
    setStatus(sponsorStatus, '');
  };

  const beginSponsorEdit = (sponsor) => {
    editingSponsorId = sponsor.id;
    sponsorForm.elements.name.value = sponsor.name || '';
    sponsorForm.elements.tier.value = sponsor.tier || 'main';
    sponsorForm.elements.description.value = sponsor.description || '';
    sponsorForm.elements.website_url.value = sponsor.website_url || '';
    sponsorForm.elements.sort_order.value = String(sponsor.sort_order || 0);
    sponsorForm.elements.active.checked = sponsor.active === true;
    sponsorForm.elements.image_file.value = '';
    const preview = document.querySelector('#sponsor-image-preview');
    preview.src = sponsorImageUrl(sponsor.image_path);
    preview.hidden = !sponsor.image_path;
    document.querySelector('#sponsor-image-hint').textContent = 'Logo attuale. Seleziona un file per sostituirlo.';
    document.querySelector('#sponsors-heading').textContent = 'Modifica sponsor';
    document.querySelector('#sponsor-submit').innerHTML = 'Salva modifiche <span aria-hidden="true">↗</span>';
    document.querySelector('#cancel-sponsor-edit').hidden = false;
    sponsorForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const deleteSponsor = async (sponsor) => {
    if (!canManageSponsors()) return;
    if (!window.confirm('Eliminare «' + sponsor.name + '» e il suo logo?')) return;
    setStatus(sponsorStatus, 'Elimino lo sponsor...');
    const { error } = await supabaseClient.from('sponsors').delete().eq('id', sponsor.id);
    if (error) {
      setStatus(sponsorStatus, 'Sponsor non eliminato: ' + error.message);
      return;
    }
    if (sponsor.image_path) await supabaseClient.storage.from('sponsor-images').remove([sponsor.image_path]);
    if (editingSponsorId === sponsor.id) resetSponsorForm();
    setStatus(sponsorStatus, 'Sponsor eliminato.', true);
    await loadSponsors();
  };

  sponsorForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!canManageSponsors()) {
      setStatus(sponsorStatus, 'Non hai il permesso di modificare gli sponsor.');
      return;
    }
    const values = new FormData(sponsorForm);
    const file = values.get('image_file');
    const hasFile = file instanceof File && file.size > 0;
    const currentRow = editingSponsorId
      ? await supabaseClient.from('sponsors').select('image_path').eq('id', editingSponsorId).maybeSingle()
      : { data: null, error: null };
    if (currentRow.error) {
      setStatus(sponsorStatus, 'Non riesco a leggere il logo corrente: ' + currentRow.error.message);
      return;
    }
    if (!editingSponsorId && !hasFile) {
      setStatus(sponsorStatus, 'Scegli il logo da caricare.');
      return;
    }
    if (hasFile && (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024)) {
      setStatus(sponsorStatus, 'Usa un file PNG, JPG o WebP fino a 8 MB.');
      return;
    }
    const previousPath = currentRow.data?.image_path || '';
    let imagePath = previousPath;
    let uploadedPath = '';
    const submit = document.querySelector('#sponsor-submit');
    submit.disabled = true;
    setStatus(sponsorStatus, hasFile ? 'Carico il logo e salvo lo sponsor...' : 'Salvo lo sponsor...');
    try {
      if (hasFile) {
        const safeName = file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-90) || 'logo';
        const unique = window.crypto?.randomUUID ? window.crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2);
        uploadedPath = currentUser.id + '/' + unique + '-' + safeName;
        const { error: uploadError } = await supabaseClient.storage.from('sponsor-images').upload(uploadedPath, file, {
          cacheControl: '3600', upsert: false, contentType: file.type,
        });
        if (uploadError) throw new Error('Logo non caricato: ' + uploadError.message);
        imagePath = uploadedPath;
      }
      const sponsor = {
        name: String(values.get('name') || '').trim(),
        tier: String(values.get('tier') || 'main'),
        description: String(values.get('description') || '').trim(),
        website_url: String(values.get('website_url') || '').trim() || null,
        sort_order: Math.max(0, Number.parseInt(String(values.get('sort_order') || '0'), 10) || 0),
        active: values.get('active') === 'on',
        image_path: imagePath,
      };
      const result = editingSponsorId
        ? await supabaseClient.from('sponsors').update(sponsor).eq('id', editingSponsorId)
        : await supabaseClient.from('sponsors').insert(sponsor);
      if (result.error) throw new Error('Dati sponsor non salvati: ' + result.error.message);
      if (uploadedPath && previousPath) await supabaseClient.storage.from('sponsor-images').remove([previousPath]);
      resetSponsorForm();
      setStatus(sponsorStatus, 'Sponsor salvato e aggiornato sul sito.', true);
      await loadSponsors();
    } catch (error) {
      if (uploadedPath) await supabaseClient.storage.from('sponsor-images').remove([uploadedPath]);
      setStatus(sponsorStatus, error.message || 'Errore durante il salvataggio dello sponsor.');
    } finally {
      submit.disabled = false;
    }
  });

  document.querySelector('#refresh-sponsors').addEventListener('click', loadSponsors);
  document.querySelector('#cancel-sponsor-edit').addEventListener('click', resetSponsorForm);
  sponsorForm.elements.image_file.addEventListener('change', () => {
    const file = sponsorForm.elements.image_file.files?.[0];
    if (!file) return;
    const preview = document.querySelector('#sponsor-image-preview');
    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
    document.querySelector('#sponsor-image-hint').textContent = file.name;
  });

  const resetArticleForm = () => {
    editingArticleId = null;
    const form = document.querySelector('#article-form');
    form.reset();
    articleBodyEditor.innerHTML = '';
    articleBodyValue.value = '';
    form.elements.created_at.value = today();
    form.elements.category.value = 'BET / NEWS';
    form.elements.published.checked = true;
    document.querySelector('#article-heading').textContent = 'Nuovo articolo';
    document.querySelector('#article-submit').innerHTML = 'Pubblica articolo <span aria-hidden="true">↗</span>';
    document.querySelector('#cancel-article-edit').hidden = true;
  };

  const beginArticleEdit = (article) => {
    editingArticleId = article.id;
    const form = document.querySelector('#article-form');
    form.elements.title.value = article.title || '';
    form.elements.created_at.value = article.created_at || today();
    form.elements.category.value = article.category || 'BET / NEWS';
    form.elements.image_url.value = article.image_url || '';
    form.elements.summary.value = article.summary || '';
    const rawBody = article.body || '';
    articleBodyEditor.innerHTML = cleanArticleHtml(/<\/?[a-z][\s\S]*>/i.test(rawBody)
      ? rawBody
      : rawBody.split(/\n\s*\n/).map((part) => '<p>' + part.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>') + '</p>').join(''));
    articleBodyValue.value = articleBodyEditor.innerHTML;
    form.elements.published.checked = article.published === true;
    document.querySelector('#article-heading').textContent = 'Modifica articolo';
    document.querySelector('#article-submit').innerHTML = 'Salva modifiche <span aria-hidden="true">↗</span>';
    document.querySelector('#cancel-article-edit').hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const deleteArticle = async (article) => {
    if (!window.confirm('Eliminare l’articolo «' + article.title + '»? L’operazione non si può annullare.')) return;
    setStatus(globalStatus, 'Elimino l’articolo...');
    const { error } = await supabaseClient.from('articles').delete().eq('id', article.id);
    if (error) {
      setStatus(globalStatus, 'Articolo non eliminato: ' + error.message);
      return;
    }
    if (editingArticleId === article.id) resetArticleForm();
    setStatus(globalStatus, 'Articolo eliminato.', true);
    await loadArticles();
  };

  const slugify = (value) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'articolo';

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!supabaseClient) {
      setStatus(loginStatus, 'Connessione a Supabase non pronta. Ricarica la pagina e riprova.');
      return;
    }
    setStatus(loginStatus, 'Verifica accesso...');
    const values = new FormData(loginForm);
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email: String(values.get('email')).trim(),
      password: String(values.get('password')),
    });
    if (error) {
      setStatus(loginStatus, 'Accesso non riuscito. Controlla email e password.');
      return;
    }
    await checkActiveProfile(data.user);
  });

  document.querySelector('#article-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!currentUser) return;
    const form = event.currentTarget;
    articleBodyValue.value = cleanArticleHtml(articleBodyEditor.innerHTML);
    if (!articleBodyEditor.innerText.trim()) {
      setStatus(globalStatus, 'Scrivi il testo dell’articolo prima di pubblicarlo.');
      return;
    }
    const values = new FormData(form);
    const imageUrl = String(values.get('image_url') || '').trim();
    if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
      setStatus(globalStatus, 'Il link immagine deve iniziare con https:// o http://.');
      return;
    }
    const title = String(values.get('title')).trim();
    const article = {
      slug: slugify(title) + '-' + Date.now().toString(36),
      title,
      summary: String(values.get('summary')).trim(),
      body: String(values.get('body')).trim(),
      category: String(values.get('category')).trim() || 'BET / NEWS',
      image_url: imageUrl || null,
      created_at: String(values.get('created_at')),
      published: values.get('published') === 'on',
      author_id: currentUser.id,
    };
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    setStatus(globalStatus, 'Salvo l’articolo...');
    const { author_id: _authorId, ...articleFields } = article;
    const result = editingArticleId
      ? await supabaseClient.from('articles').update(articleFields).eq('id', editingArticleId)
      : await supabaseClient.from('articles').insert(article);
    submit.disabled = false;
    if (result.error) {
      setStatus(globalStatus, 'Articolo non salvato: ' + result.error.message);
      return;
    }
    const wasEditing = Boolean(editingArticleId);
    resetArticleForm();
    setStatus(globalStatus, wasEditing ? 'Articolo aggiornato.' : 'Articolo salvato. Le pagine News e Home si aggiornano dal database.', true);
    await loadArticles();
  });

  articleBodyEditor.addEventListener('input', () => { articleBodyValue.value = articleBodyEditor.innerHTML; });
  document.querySelectorAll('.format-toolbar [data-format]').forEach((button) => {
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      const command = button.dataset.format;
      let value = button.dataset.value || null;
      if (command === 'createLink') {
        value = window.prompt('Incolla il link (https://...)');
        if (!value) return;
        if (!/^(https?:\/\/|mailto:)/i.test(value)) value = 'https://' + value;
      }
      articleBodyEditor.focus();
      document.execCommand(command, false, value);
      articleBodyValue.value = articleBodyEditor.innerHTML;
    });
  });
  document.querySelector('#refresh-articles').addEventListener('click', loadArticles);
  document.querySelector('#cancel-article-edit').addEventListener('click', resetArticleForm);

  const callAdminFunction = async (payload) => {
    const invoke = () => supabaseClient.functions.invoke('admin-users', { body: payload });
    let result = await invoke();
    if (result.error?.context?.status === 401) {
      const { data: sessionData } = await supabaseClient.auth.getSession();
      if (sessionData.session) {
        const { data: refreshed } = await supabaseClient.auth.refreshSession();
        if (refreshed.session) result = await invoke();
      }
    }
    const { data, error } = result;
    if (error) {
      let details = data?.error || '';
      const status = error.context?.status;
      if (!details && typeof error.context?.clone === 'function') {
        try {
          const responseBody = await error.context.clone().json();
          details = responseBody?.error || responseBody?.message || '';
        } catch (_) {
          // Keep the HTTP status fallback below when the response has no JSON body.
        }
      }
      if (status === 401) {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        const hint = sessionData.session
          ? 'Supabase non ha accettato il token: esci e accedi di nuovo. Se continua, controlla il deploy della funzione admin-users e verify_jwt=false.'
          : 'La sessione staff è scaduta: accedi di nuovo.';
        throw new Error(details ? `${details} (HTTP 401)` : hint);
      }
      if (status === 403 && !details) {
        details = 'Account senza permesso admin attivo. Verifica che il tuo account sia ancora attivo e con ruolo Admin.';
      }
      throw new Error(details || `${error.message || 'Funzione admin non raggiungibile.'}${status ? ` (HTTP ${status})` : ''}`);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  };

  const renderAccount = (account) => {
    const row = document.createElement('article');
    row.className = 'account-row';
    const copy = document.createElement('div');
    copy.className = 'row-copy';
    const name = document.createElement('h3');
    name.textContent = account.full_name || account.email;
    const role = document.createElement('span');
    role.className = 'role-tag';
    role.textContent = String(account.role || 'staff').toUpperCase() + (account.can_manage_sponsors ? ' · SPONSOR' : '');
    name.append(role);
    const email = document.createElement('p');
    email.textContent = account.email;
    const status = document.createElement('small');
    const dot = document.createElement('span');
    dot.className = 'active-dot' + (account.active ? '' : ' off');
    status.append(dot, document.createTextNode(account.active ? 'ATTIVO' : 'DISATTIVATO'));
    copy.append(name, email, status);
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'ghost-button';
    edit.textContent = 'Modifica';
    edit.addEventListener('click', () => beginAccountEdit(account));
    row.append(copy, edit);
    return row;
  };

  const loadAccounts = async () => {
    const list = document.querySelector('#account-list');
    list.replaceChildren();
    try {
      const { accounts } = await callAdminFunction({ action: 'list' });
      if (!accounts?.length) {
        list.textContent = 'Nessun account trovato.';
        return;
      }
      accounts.sort((a, b) => String(a.full_name || a.email).localeCompare(String(b.full_name || b.email), 'it'));
      accounts.forEach((account) => list.append(renderAccount(account)));
    } catch (error) {
      list.textContent = 'Impossibile caricare gli account: ' + error.message;
    }
  };

  const resetAccountForm = () => {
    editingAccountId = null;
    accountForm.reset();
    accountForm.elements.role.value = 'staff';
    accountForm.elements.password.required = true;
    accountForm.elements.can_manage_sponsors.checked = false;
    document.querySelector('#password-label').firstChild.textContent = 'Password iniziale';
    document.querySelector('#active-label').hidden = true;
    document.querySelector('#account-form-heading').textContent = 'Crea un account';
    document.querySelector('#account-submit').innerHTML = 'Crea account <span aria-hidden="true">↗</span>';
    document.querySelector('#cancel-account-edit').hidden = true;
  };

  const beginAccountEdit = (account) => {
    editingAccountId = account.id;
    accountForm.elements.full_name.value = account.full_name || '';
    accountForm.elements.email.value = account.email || '';
    accountForm.elements.password.value = '';
    accountForm.elements.password.required = false;
    accountForm.elements.role.value = account.role || 'staff';
    accountForm.elements.can_manage_sponsors.checked = account.can_manage_sponsors === true;
    accountForm.elements.active.checked = account.active === true;
    document.querySelector('#password-label').firstChild.textContent = 'Nuova password (facoltativa)';
    document.querySelector('#active-label').hidden = false;
    document.querySelector('#account-form-heading').textContent = 'Modifica account';
    document.querySelector('#account-submit').innerHTML = 'Salva modifiche <span aria-hidden="true">↗</span>';
    document.querySelector('#cancel-account-edit').hidden = false;
    accountForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  document.querySelector('#cancel-account-edit').addEventListener('click', resetAccountForm);
  document.querySelector('#refresh-accounts').addEventListener('click', loadAccounts);
  accountForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (currentProfile?.role !== 'admin') return;
    const values = new FormData(accountForm);
    const payload = {
      action: editingAccountId ? 'update' : 'create',
      id: editingAccountId,
      full_name: String(values.get('full_name')).trim(),
      email: String(values.get('email')).trim(),
      password: String(values.get('password') || ''),
      role: String(values.get('role')),
      active: values.get('active') === 'on',
      can_manage_sponsors: values.get('can_manage_sponsors') === 'on',
    };
    const submit = document.querySelector('#account-submit');
    submit.disabled = true;
    setStatus(globalStatus, editingAccountId ? 'Aggiorno l’account...' : 'Creo l’account...');
    try {
      const wasEditing = Boolean(editingAccountId);
      const wasEditingSelf = editingAccountId === currentUser.id;
      await callAdminFunction(payload);
      resetAccountForm();
      setStatus(globalStatus, wasEditing ? 'Account aggiornato.' : 'Account creato e pronto per l’accesso.', true);
      if (wasEditingSelf) {
        const { data: profile, error: profileError } = await supabaseClient.from('staff_profiles')
          .select('id, full_name, role, active, can_manage_sponsors').eq('id', currentUser.id).maybeSingle();
        if (profileError || !profile?.active) {
          await supabaseClient.auth.signOut();
          setLoggedOut(profileError
            ? 'Account aggiornato, ma non riesco a verificare il nuovo profilo. Accedi di nuovo.'
            : 'Il tuo account è stato disattivato.');
          return;
        }
        currentProfile = profile;
        adminPanel.hidden = profile.role !== 'admin';
        sponsorPanel.hidden = profile.role !== 'admin' && profile.can_manage_sponsors !== true;
        if (!sponsorPanel.hidden) await loadSponsors();
        document.querySelector('#role-pill').textContent = profile.role === 'admin' ? 'ADMIN' : 'STAFF';
        document.querySelector('#staff-name').textContent = profile.full_name || currentUser.email;
      }
      if (currentProfile?.role === 'admin') await loadAccounts();
    } catch (error) {
      setStatus(globalStatus, error.message);
    } finally {
      submit.disabled = false;
    }
  });

  document.querySelector('#logout-button').addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    setLoggedOut('Sei uscito dall’area staff.');
  }, { once: true });
  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' || !session) {
      setLoggedOut();
    } else if (event === 'SIGNED_IN') {
      window.setTimeout(() => {
        if (dashboard.hidden) checkActiveProfile(session.user);
      }, 0);
    }
  });
  supabaseClient.auth.getSession().then(({ data }) => {
    if (data.session) checkActiveProfile(data.session.user);
  });
})();

(() => {
  'use strict';

  const pageEl = document.getElementById('page');
  const modalRoot = document.getElementById('modalRoot');
  const toastEl = document.getElementById('toast');
  const quickBackupBtn = document.getElementById('quickBackup');
  const quickThemeBtn = document.getElementById('quickTheme');
  const STORAGE_KEY = 'evg-studio-manager-pro-v3';
  const budgetOptions = [15000, 20000, 25000, 30000, 35000, 40000, 45000, 50000];

  const routes = {
    dashboard: { title: 'نظرة عامة', subtitle: 'لوحة تحكم كاملة للعملاء، الدفعات، البلانات، التصوير والنشر.' },
    clients: { title: 'العملاء', subtitle: 'ملف كامل لكل عميل: صورة، بيانات، دفعات، ملاحظات، بلانات، تصوير ونشر.' },
    payments: { title: 'الدفعات', subtitle: 'تتبع المدفوع والمستحق وإضافة الدفعات لكل عميل.' },
    shoots: { title: 'مواعيد التصوير', subtitle: 'إدارة التصوير وربطه بالعميل والبلان.' },
    publishes: { title: 'مواعيد النشر', subtitle: 'تنظيم النشر وربطه بالعميل والبلان والمنصة.' },
    notes: { title: 'الملاحظات والبلان', subtitle: 'ملاحظات العميل وخطة العمل وصور البلانات في مكان واحد.' },
    settings: { title: 'الإعدادات', subtitle: 'البروفايل، الوضع الداكن/الفاتح، الميزانية، والنسخ الاحتياطي.' },
  };

  const app = {
    data: null,
    route: 'dashboard',
    search: { clients: '', payments: '', shoots: '', publishes: '', notes: '' },
    filters: { notesClient: 'all' },
  };

  document.addEventListener('DOMContentLoaded', init);

  async function init() {
    bindShell();
    await loadData();
    app.route = routeFromHash();
    window.addEventListener('hashchange', () => {
      app.route = routeFromHash();
      render();
    });
    render();
  }

  function bindShell() {
    document.querySelectorAll('.nav-link').forEach((button) => {
      button.addEventListener('click', () => {
        window.location.hash = button.dataset.route || 'dashboard';
      });
    });
    quickBackupBtn?.addEventListener('click', downloadBackup);
    quickThemeBtn?.addEventListener('click', async () => {
      if (!app.data) return;
      app.data.settings.theme = app.data.settings.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
      await saveData(false);
      showToast(app.data.settings.theme === 'dark' ? 'تم تفعيل الوضع الداكن' : 'تم تفعيل الوضع الفاتح', 'success');
    });
    modalRoot.addEventListener('click', (event) => {
      if (event.target === modalRoot) closeModal();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeModal();
    });
  }

  async function loadData() {
    try {
      const response = await fetch('/api/data', { cache: 'no-store' });
      if (!response.ok) throw new Error('load failed');
      app.data = normalizeData(await response.json());
    } catch (error) {
      const fallback = localStorage.getItem(STORAGE_KEY);
      app.data = normalizeData(fallback ? JSON.parse(fallback) : {});
      showToast('تم فتح نسخة محلية مؤقتة. شغّل server.py للحفظ الدائم.', 'error');
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(app.data));
    applyTheme();
  }

  async function saveData(showMessage = true) {
    if (!app.data) return;
    app.data.version = '3.0.0';
    app.data.updatedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(app.data));
    try {
      const response = await fetch('/api/data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(app.data),
      });
      if (!response.ok) throw new Error('save failed');
      if (showMessage) showToast('تم حفظ التعديلات', 'success');
    } catch (error) {
      if (showMessage) showToast('اتحفظ محليًا فقط. شغّل السيرفر للحفظ الدائم.', 'error');
    }
  }

  function normalizeData(raw) {
    const data = raw && typeof raw === 'object' ? raw : {};
    data.version = data.version || '3.0.0';
    data.profile = {
      name: 'م. محمود سعد',
      title: 'Senior Graphic Designer | Video Editor',
      avatarUrl: '/static/profile.png',
      ...(data.profile || {}),
    };
    if (!data.profile.avatarUrl) data.profile.avatarUrl = '/static/profile.png';
    data.settings = { theme: 'dark', currency: 'ج.م', accent: 'red', ...(data.settings || {}) };
    data.budgets = Array.isArray(data.budgets) ? data.budgets : [];
    data.clients = Array.isArray(data.clients) ? data.clients : [];
    data.payments = Array.isArray(data.payments) ? data.payments : [];
    data.notesLog = Array.isArray(data.notesLog) ? data.notesLog : [];
    data.plans = Array.isArray(data.plans) ? data.plans : [];
    data.shoots = Array.isArray(data.shoots) ? data.shoots : [];
    data.publishes = Array.isArray(data.publishes) ? data.publishes : [];

    data.budgets = data.budgets.map((b) => ({ id: b.id || uid(), month: b.month || currentMonthKey(), goal: numberValue(b.goal || 15000) }));
    data.clients = data.clients.map((c) => ({
      id: c.id || uid(),
      name: cleanText(c.name) || 'عميل بدون اسم',
      job: cleanText(c.job),
      total: numberValue(c.total),
      paid: numberValue(c.paid),
      phone: cleanText(c.phone),
      address: cleanText(c.address),
      link: cleanText(c.link),
      status: cleanText(c.status) || 'نشط',
      notes: cleanText(c.notes),
      avatarUrl: c.avatarUrl || c.photoUrl || '',
      createdAt: c.createdAt || new Date().toISOString(),
    }));
    data.payments = data.payments.map((p) => ({ id: p.id || uid(), clientId: p.clientId || '', amount: numberValue(p.amount), date: p.date || new Date().toISOString(), note: cleanText(p.note), method: cleanText(p.method) }));
    data.notesLog = data.notesLog.map((n) => ({ id: n.id || uid(), clientId: n.clientId || '', text: cleanText(n.text || n.note), date: n.date || n.createdAt || new Date().toISOString(), createdAt: n.createdAt || n.date || new Date().toISOString() })).filter((n) => n.text);
    data.plans = data.plans.map((p) => ({
      id: p.id || uid(), clientId: p.clientId || '', title: cleanText(p.title) || 'بلان جديد', details: cleanText(p.details), imageUrl: p.imageUrl || '', shootId: p.shootId || '', publishId: p.publishId || '', date: p.date || p.createdAt || new Date().toISOString(), createdAt: p.createdAt || new Date().toISOString(), status: cleanText(p.status) || 'قيد التنفيذ',
    }));
    data.shoots = data.shoots.map((s) => ({ id: s.id || uid(), title: cleanText(s.title) || 'موعد تصوير', clientId: s.clientId || '', planId: s.planId || '', date: s.date || new Date().toISOString(), location: cleanText(s.location), notes: cleanText(s.notes), done: Boolean(s.done) }));
    data.publishes = data.publishes.map((p) => ({ id: p.id || uid(), title: cleanText(p.title) || 'منشور جديد', clientId: p.clientId || '', planId: p.planId || '', platform: cleanText(p.platform), date: p.date || new Date().toISOString(), caption: cleanText(p.caption), done: Boolean(p.done) }));

    if (!data.notesLog.length) {
      data.clients.forEach((client) => {
        if (client.notes) data.notesLog.push({ id: uid(), clientId: client.id, text: client.notes, date: client.createdAt, createdAt: client.createdAt });
      });
    }
    if (!data.budgets.length) data.budgets.push({ id: uid(), month: currentMonthKey(), goal: 15000 });
    return data;
  }

  function routeFromHash() {
    const route = (window.location.hash || '#dashboard').replace('#', '');
    return routes[route] ? route : 'dashboard';
  }

  function render() {
    if (!app.data) return;
    pageEl.onclick = null;
    pageEl.oninput = null;
    pageEl.onchange = null;
    pageEl.onsubmit = null;
    updateActiveNav();
    updateProfileSidebar();
    applyTheme();
    const renderer = {
      dashboard: renderDashboard,
      clients: renderClients,
      payments: renderPayments,
      shoots: renderShoots,
      publishes: renderPublishes,
      notes: renderNotes,
      settings: renderSettings,
    }[app.route] || renderDashboard;
    renderer();
  }

  function updateActiveNav() {
    document.querySelectorAll('.nav-link').forEach((button) => button.classList.toggle('is-active', button.dataset.route === app.route));
  }

  function updateProfileSidebar() {
    const profile = app.data.profile;
    document.getElementById('profileName').textContent = profile.name;
    document.getElementById('profileTitle').textContent = profile.title;
    document.getElementById('profileAvatar').innerHTML = avatarHTML(profile.avatarUrl, profile.name, false, 'صورة البروفايل');
  }

  function applyTheme() {
    const theme = app.data?.settings?.theme === 'light' ? 'light' : 'dark';
    document.body.dataset.theme = theme;
    if (quickThemeBtn) quickThemeBtn.textContent = theme === 'dark' ? '☾' : '☀';
  }

  function renderDashboard() {
    const totals = getTotals();
    const budget = getActiveBudget();
    const collected = monthlyCollected(budget.month);
    const percent = budget.goal ? Math.min(100, Math.round((collected / budget.goal) * 100)) : 0;
    const upcomingShoots = app.data.shoots.filter((s) => !s.done && dateKey(s.date) >= todayKey()).length;
    const upcomingPublishes = app.data.publishes.filter((p) => !p.done && dateKey(p.date) >= todayKey()).length;
    pageEl.innerHTML = `${pageHeader(routes.dashboard.title, routes.dashboard.subtitle)}
      <section class="hero-panel"><div><h2>EVG Studio Manager Pro</h2><p>نظام كامل لإدارة العميل من أول الاتفاق والملاحظات والبلان، لحد التصوير والنشر والدفعات والنسخة الاحتياطية.</p></div><img class="hero-logo" src="/static/logo.png" alt="EVG" /></section>
      <div class="stats-grid">
        ${statCard('إجمالي العملاء', totals.clients, '👥')}
        ${statCard('إجمالي الأعمال', money(totals.total), '▦')}
        ${statCard('إجمالي المدفوع', money(totals.paid), '✓')}
        ${statCard('مستحقات خارجية', money(totals.due), '▭')}
      </div>
      <div class="stats-grid">
        ${statCard('بلانات العملاء', app.data.plans.length, '✦')}
        ${statCard('مواعيد تصوير قادمة', upcomingShoots, '▣')}
        ${statCard('منشورات مجدولة', upcomingPublishes, '▤')}
        ${statCard('ملاحظات مسجلة', app.data.notesLog.length, '✎')}
      </div>
      <div class="content-grid">
        <section class="panel"><div class="panel-title"><h2>أحدث النشاطات</h2></div><div class="activity-list">${buildActivities().slice(0, 8).map(activityHTML).join('') || emptyHTML('لا توجد نشاطات حتى الآن')}</div></section>
        <section class="panel"><div class="panel-title"><div><h2>ميزانية الشهر (${monthName(budget.month)})</h2><p class="subhead">الهدف: ${money(budget.goal)}</p></div><button class="secondary-btn" data-action="go-settings" type="button">تعديل الميزانية</button></div>
          <div class="budget-meter"><div class="budget-values"><div><small>المتبقي للهدف</small><strong class="danger">${money(Math.max(0, budget.goal - collected))}</strong></div><div><small>المحصل</small><strong class="success">${money(collected)}</strong></div></div><div class="progress"><span style="width:${percent}%"></span></div><div class="progress-labels"><span>100%</span><span>${percent}%</span></div></div></section>
      </div>`;
    pageEl.onclick = (event) => {
      if (event.target.closest('[data-action="go-settings"]')) window.location.hash = 'settings';
    };
  }

  function renderClients() {
    const clients = filteredClients(app.search.clients);
    pageEl.innerHTML = `${pageHeader(routes.clients.title, routes.clients.subtitle, '<button class="primary-btn" data-action="add-client" type="button">+ إضافة عميل جديد</button>')}
      <div class="toolbar"><div class="search-box"><input data-search="clients" value="${escapeAttr(app.search.clients)}" placeholder="ابحث بالاسم أو نوع العمل أو الهاتف..." /><span>⌕</span></div><button class="secondary-btn" data-action="export" type="button">تصدير نسخة</button></div>
      <div class="cards-grid">${clients.map(clientCardHTML).join('') || emptyHTML('لا يوجد عملاء. اضغط إضافة عميل جديد.')}</div>`;
    pageEl.oninput = (event) => {
      if (event.target.matches('[data-search="clients"]')) app.search.clients = event.target.value;
    };
    pageEl.onclick = async (event) => {
      const actionEl = event.target.closest('[data-action]');
      if (!actionEl) return;
      const action = actionEl.dataset.action;
      const id = actionEl.dataset.id || '';
      if (action === 'add-client') openClientModal();
      if (action === 'edit-client') openClientModal(id);
      if (action === 'delete-client') await deleteClient(id);
      if (action === 'view-client') openClientProfile(id);
      if (action === 'add-payment') openPaymentModal(id);
      if (action === 'add-note') openNoteModal(id);
      if (action === 'add-plan') openPlanModal('', id);
      if (action === 'download-client') await downloadClientCard(id);
      if (action === 'export') downloadBackup();
    };
  }

  function renderPayments() {
    const rows = filteredClients(app.search.payments);
    const totals = getTotals();
    pageEl.innerHTML = `${pageHeader(routes.payments.title, routes.payments.subtitle, '<button class="primary-btn" data-action="add-payment" type="button">+ إضافة دفعة</button>')}
      <div class="stats-grid">${statCard('إجمالي الأعمال', money(totals.total), '▦')}${statCard('إجمالي المدفوع', money(totals.paid), '✓')}${statCard('إجمالي المتبقي', money(totals.due), '▭')}${statCard('عدد الدفعات', app.data.payments.length, '▤')}</div>
      <div class="toolbar"><div class="search-box"><input data-search="payments" value="${escapeAttr(app.search.payments)}" placeholder="ابحث باسم العميل..." /><span>⌕</span></div></div>
      <section class="table-shell"><div class="table-responsive"><table class="data-table"><thead><tr><th>العميل</th><th>الإجمالي</th><th>المدفوع</th><th>المتبقي</th><th>الحالة</th><th>إجراء</th></tr></thead><tbody>${rows.map(paymentRowHTML).join('') || `<tr><td colspan="6">لا توجد بيانات</td></tr>`}</tbody></table></div></section>`;
    pageEl.oninput = (event) => { if (event.target.matches('[data-search="payments"]')) app.search.payments = event.target.value; };
    pageEl.onclick = (event) => {
      const actionEl = event.target.closest('[data-action]');
      if (!actionEl) return;
      if (actionEl.dataset.action === 'add-payment') openPaymentModal(actionEl.dataset.id || '');
      if (actionEl.dataset.action === 'view-client') openClientProfile(actionEl.dataset.id || '');
    };
  }

  function renderShoots() {
    const shoots = filteredShoots(app.search.shoots).sort((a, b) => dateKey(a.date).localeCompare(dateKey(b.date)));
    const upcoming = shoots.filter((s) => !s.done && dateKey(s.date) >= todayKey());
    const old = shoots.filter((s) => s.done || dateKey(s.date) < todayKey());
    pageEl.innerHTML = `${pageHeader(routes.shoots.title, routes.shoots.subtitle, '<button class="primary-btn" data-action="add-shoot" type="button">+ إضافة موعد تصوير</button>')}
      <div class="toolbar"><div class="search-box"><input data-search="shoots" value="${escapeAttr(app.search.shoots)}" placeholder="ابحث بالعميل أو المكان أو البلان..." /><span>⌕</span></div></div>
      <div class="sections-stack"><section><h2 class="section-title">مواعيد قادمة</h2><div class="timeline-list">${upcoming.map((s) => shootHTML(s)).join('') || emptyHTML('لا توجد مواعيد تصوير قادمة')}</div></section><section><h2 class="section-title">سابقة أو مكتملة</h2><div class="timeline-list">${old.map((s) => shootHTML(s)).join('') || emptyHTML('لا توجد مواعيد مكتملة')}</div></section></div>`;
    pageEl.oninput = (event) => { if (event.target.matches('[data-search="shoots"]')) app.search.shoots = event.target.value; };
    pageEl.onclick = async (event) => timelineActions(event, 'shoots', 'shoot');
  }

  function renderPublishes() {
    const items = filteredPublishes(app.search.publishes).sort((a, b) => dateKey(a.date).localeCompare(dateKey(b.date)));
    const upcoming = items.filter((p) => !p.done && dateKey(p.date) >= todayKey());
    const old = items.filter((p) => p.done || dateKey(p.date) < todayKey());
    pageEl.innerHTML = `${pageHeader(routes.publishes.title, routes.publishes.subtitle, '<button class="primary-btn" data-action="add-publish" type="button">+ إضافة نشر</button>')}
      <div class="toolbar"><div class="search-box"><input data-search="publishes" value="${escapeAttr(app.search.publishes)}" placeholder="ابحث بالعميل أو المنصة أو البلان..." /><span>⌕</span></div></div>
      <div class="sections-stack"><section><h2 class="section-title">منشورات قادمة</h2><div class="timeline-list">${upcoming.map((p) => publishHTML(p)).join('') || emptyHTML('لا توجد منشورات قادمة')}</div></section><section><h2 class="section-title">منشورات مكتملة</h2><div class="timeline-list">${old.map((p) => publishHTML(p)).join('') || emptyHTML('لا توجد منشورات مكتملة')}</div></section></div>`;
    pageEl.oninput = (event) => { if (event.target.matches('[data-search="publishes"]')) app.search.publishes = event.target.value; };
    pageEl.onclick = async (event) => timelineActions(event, 'publishes', 'publish');
  }

  function renderNotes() {
    const notes = filteredNotes(app.search.notes, app.filters.notesClient);
    const plans = filteredPlans(app.search.notes, app.filters.notesClient);
    pageEl.innerHTML = `${pageHeader(routes.notes.title, routes.notes.subtitle, '<button class="primary-btn" data-action="add-plan" type="button">+ إضافة بلان</button><button class="secondary-btn" data-action="add-note" type="button">+ ملاحظة</button>')}
      <div class="toolbar"><div class="search-box"><input data-search="notes" value="${escapeAttr(app.search.notes)}" placeholder="ابحث في الملاحظات والبلانات..." /><span>⌕</span></div><select class="form-field slim" data-filter="notes-client"><option value="all">كل العملاء</option>${clientOptions(app.filters.notesClient)}</select></div>
      <div class="two-columns"><section><h2 class="section-title">بلانات العملاء</h2><div class="plan-grid">${plans.map(planHTML).join('') || emptyHTML('لا توجد بلانات. اضغط إضافة بلان.')}</div></section><section><h2 class="section-title">الملاحظات</h2><div class="note-grid">${notes.map(noteHTML).join('') || emptyHTML('لا توجد ملاحظات بعد')}</div></section></div>`;
    pageEl.oninput = (event) => { if (event.target.matches('[data-search="notes"]')) app.search.notes = event.target.value; };
    pageEl.onchange = (event) => {
      if (event.target.matches('[data-filter="notes-client"]')) { app.filters.notesClient = event.target.value; renderNotes(); }
    };
    pageEl.onclick = async (event) => {
      const actionEl = event.target.closest('[data-action]');
      if (!actionEl) return;
      const action = actionEl.dataset.action;
      const id = actionEl.dataset.id || '';
      if (action === 'add-note') openNoteModal();
      if (action === 'edit-note') openNoteModal('', id);
      if (action === 'delete-note') await deleteNote(id);
      if (action === 'add-plan') openPlanModal();
      if (action === 'edit-plan') openPlanModal(id);
      if (action === 'delete-plan') await deleteItem('plans', id, 'البلان');
      if (action === 'view-client') openClientProfile(id);
    };
  }

  function renderSettings() {
    const profile = app.data.profile;
    const budget = getActiveBudget();
    pageEl.innerHTML = `${pageHeader(routes.settings.title, routes.settings.subtitle)}
      <div class="settings-grid">
        <section class="panel"><div class="panel-title"><h2>الملف الشخصي</h2></div><form id="profileForm" class="form-stack"><div class="profile-editor"><div class="avatar huge" id="avatarPreview">${avatarHTML(profile.avatarUrl, profile.name, false, 'صورة البروفايل')}</div><div><label>الاسم<input class="form-field" name="name" value="${escapeAttr(profile.name)}" /></label><label>المسمى<input class="form-field" name="title" value="${escapeAttr(profile.title)}" /></label><label>رابط الصورة<input class="form-field" name="avatarUrl" value="${escapeAttr(profile.avatarUrl)}" /></label><label>رفع صورة بروفايل<input class="form-field" id="avatarFile" type="file" accept="image/*" /></label></div></div><button class="primary-btn" type="submit">حفظ الملف</button></form></section>
        <section class="panel"><div class="panel-title"><h2>الوضع</h2></div><div class="segmented"><button data-action="theme" data-theme="dark" class="${app.data.settings.theme === 'dark' ? 'is-active' : ''}" type="button">Dark Mode</button><button data-action="theme" data-theme="light" class="${app.data.settings.theme === 'light' ? 'is-active' : ''}" type="button">Light Mode</button></div></section>
        <section class="panel"><div class="panel-title"><h2>ميزانية الشهر</h2><p class="subhead">من 15 إلى 50 ألف</p></div><form id="budgetForm" class="inline-form"><label>الشهر<input class="form-field" name="month" type="month" value="${escapeAttr(budget.month)}" /></label><label>الهدف<select class="form-field" name="goal">${budgetOptions.map((value) => `<option value="${value}" ${budget.goal === value ? 'selected' : ''}>${money(value)}</option>`).join('')}</select></label><button class="primary-btn" type="submit">حفظ الميزانية</button></form></section>
        <section class="panel danger-panel"><div class="panel-title"><div><h2>البيانات والنسخ الاحتياطي</h2><p class="subhead">النسخة تشمل العملاء والصور والبلانات والمواعيد.</p></div></div><div class="backup-actions"><button class="secondary-btn" data-action="backup" type="button">تصدير JSON</button><label class="upload-btn">استيراد JSON<input id="backupFile" type="file" accept="application/json,.json" hidden /></label><button class="danger-btn" data-action="clear" type="button">مسح جميع البيانات</button></div></section>
      </div>`;
    bindSettingsEvents();
  }

  function bindSettingsEvents() {
    const avatarFile = document.getElementById('avatarFile');
    avatarFile?.addEventListener('change', async () => {
      const file = avatarFile.files?.[0];
      if (!file) return;
      const dataUrl = await imageFileToDataUrl(file, 1400, 0.86);
      document.querySelector('#profileForm [name="avatarUrl"]').value = dataUrl;
      document.getElementById('avatarPreview').innerHTML = avatarHTML(dataUrl, app.data.profile.name, false, 'صورة البروفايل');
    });
    pageEl.onsubmit = async (event) => {
      event.preventDefault();
      const form = event.target;
      const fd = new FormData(form);
      if (form.id === 'profileForm') {
        app.data.profile.name = cleanText(fd.get('name')) || 'م. محمود سعد';
        app.data.profile.title = cleanText(fd.get('title')) || 'Senior Graphic Designer | Video Editor';
        app.data.profile.avatarUrl = cleanText(fd.get('avatarUrl')) || '/static/profile.png';
        await saveData();
        render();
      }
      if (form.id === 'budgetForm') {
        upsertBudget(cleanText(fd.get('month')), numberValue(fd.get('goal')) || 15000);
        await saveData();
        render();
      }
    };
    pageEl.onclick = async (event) => {
      const actionEl = event.target.closest('[data-action]');
      if (!actionEl) return;
      if (actionEl.dataset.action === 'theme') {
        app.data.settings.theme = actionEl.dataset.theme === 'light' ? 'light' : 'dark';
        applyTheme();
        await saveData(false);
        renderSettings();
      }
      if (actionEl.dataset.action === 'backup') downloadBackup();
      if (actionEl.dataset.action === 'clear') await clearAllData();
    };
    document.getElementById('backupFile')?.addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (file) await importBackup(file);
      event.target.value = '';
    });
  }

  function clientCardHTML(client) {
    const due = Math.max(0, numberValue(client.total) - numberValue(client.paid));
    const state = due === 0 ? ['خالص', 'done'] : client.paid > 0 ? ['مدفوع جزئيًا', 'partial'] : ['غير مدفوع', 'late'];
    return `<article class="client-card"><span class="card-menu">⋮</span><div class="client-head">${avatarHTML(client.avatarUrl, client.name)}<div><h3>${escapeHTML(client.name)}</h3><p>${escapeHTML(client.job || 'بدون نوع عمل')}</p></div></div><div class="divider"></div><dl class="money-list"><div><dt>الإجمالي:</dt><dd>${money(client.total)}</dd></div><div><dt>المدفوع:</dt><dd class="success">${money(client.paid)}</dd></div><div><dt>المتبقي:</dt><dd class="danger">${money(due)}</dd></div></dl><p class="small-note">${escapeHTML(client.notes || 'لا توجد ملاحظات')}</p><span class="status ${state[1]}">${state[0]}</span><div class="card-actions"><button data-action="view-client" data-id="${escapeAttr(client.id)}">ملف العميل</button><button data-action="edit-client" data-id="${escapeAttr(client.id)}">تعديل</button><button data-action="add-plan" data-id="${escapeAttr(client.id)}">+ بلان</button><button data-action="add-payment" data-id="${escapeAttr(client.id)}">+ دفعة</button><button data-action="download-client" data-id="${escapeAttr(client.id)}">تحميل صورة</button><button class="danger-text" data-action="delete-client" data-id="${escapeAttr(client.id)}">حذف</button></div></article>`;
  }

  function paymentRowHTML(client) {
    const due = Math.max(0, client.total - client.paid);
    const state = due === 0 ? ['خالص', 'done'] : client.paid > 0 ? ['مدفوع جزئيًا', 'partial'] : ['غير مدفوع', 'late'];
    return `<tr><td><button class="link-btn" data-action="view-client" data-id="${escapeAttr(client.id)}" type="button">${escapeHTML(client.name)}</button></td><td>${money(client.total)}</td><td class="success">${money(client.paid)}</td><td class="danger">${money(due)}</td><td><span class="status ${state[1]}">${state[0]}</span></td><td><button class="mini-btn" data-action="add-payment" data-id="${escapeAttr(client.id)}" type="button">+ دفعة</button></td></tr>`;
  }

  function shootHTML(shoot) {
    const client = clientById(shoot.clientId);
    const plan = planById(shoot.planId);
    return `<article class="timeline-item"><button class="check ${shoot.done ? 'is-done' : ''}" data-action="toggle" data-id="${escapeAttr(shoot.id)}" title="تم؟" type="button"></button><div class="timeline-main"><h3>${escapeHTML(shoot.title)}</h3><div class="meta-row"><span>${formatDate(shoot.date)}</span><span>${escapeHTML(client?.name || 'بدون عميل')}</span>${plan ? `<span>${escapeHTML(plan.title)}</span>` : ''}</div><p>${escapeHTML(shoot.location || '')} ${shoot.notes ? ` — ${escapeHTML(shoot.notes)}` : ''}</p></div><div class="timeline-actions"><button data-action="edit" data-id="${escapeAttr(shoot.id)}">تعديل</button><button class="danger-text" data-action="delete" data-id="${escapeAttr(shoot.id)}">حذف</button></div></article>`;
  }

  function publishHTML(item) {
    const client = clientById(item.clientId);
    const plan = planById(item.planId);
    return `<article class="timeline-item"><button class="check ${item.done ? 'is-done' : ''}" data-action="toggle" data-id="${escapeAttr(item.id)}" title="تم؟" type="button"></button><div class="timeline-main"><h3>${escapeHTML(item.title)}</h3><div class="meta-row"><span>${formatDate(item.date)}</span><span>${escapeHTML(client?.name || 'بدون عميل')}</span>${item.platform ? `<span>${escapeHTML(item.platform)}</span>` : ''}${plan ? `<span>${escapeHTML(plan.title)}</span>` : ''}</div><p>${escapeHTML(item.caption || '')}</p></div><div class="timeline-actions"><button data-action="edit" data-id="${escapeAttr(item.id)}">تعديل</button><button class="danger-text" data-action="delete" data-id="${escapeAttr(item.id)}">حذف</button></div></article>`;
  }

  function noteHTML(note) {
    const client = clientById(note.clientId);
    return `<article class="note-card"><div class="note-head"><strong>${escapeHTML(client?.name || 'عميل غير محدد')}</strong><span>${formatDate(note.date)}</span></div><p>${escapeHTML(note.text)}</p><div class="card-actions"><button data-action="view-client" data-id="${escapeAttr(note.clientId)}">ملف العميل</button><button data-action="edit-note" data-id="${escapeAttr(note.id)}">تعديل</button><button class="danger-text" data-action="delete-note" data-id="${escapeAttr(note.id)}">حذف</button></div></article>`;
  }

  function planHTML(plan) {
    const client = clientById(plan.clientId);
    const shoot = app.data.shoots.find((s) => s.id === plan.shootId);
    const publish = app.data.publishes.find((p) => p.id === plan.publishId);
    return `<article class="plan-card">${plan.imageUrl ? `<img class="plan-thumb" src="${escapeAttr(plan.imageUrl)}" alt="صورة البلان" />` : ''}<div class="note-head"><strong>${escapeHTML(plan.title)}</strong><span>${formatDate(plan.date)}</span></div><div class="meta-row"><span>${escapeHTML(client?.name || 'بدون عميل')}</span><span>${escapeHTML(plan.status || 'قيد التنفيذ')}</span>${shoot ? `<span>تصوير: ${escapeHTML(shoot.title)}</span>` : ''}${publish ? `<span>نشر: ${escapeHTML(publish.title)}</span>` : ''}</div><p>${escapeHTML(plan.details || 'لا توجد تفاصيل')}</p><div class="card-actions"><button data-action="view-client" data-id="${escapeAttr(plan.clientId)}">ملف العميل</button><button data-action="edit-plan" data-id="${escapeAttr(plan.id)}">تعديل</button><button class="danger-text" data-action="delete-plan" data-id="${escapeAttr(plan.id)}">حذف</button></div></article>`;
  }

  async function timelineActions(event, collection, type) {
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    const id = actionEl.dataset.id || '';
    if (action === `add-${type}`) type === 'shoot' ? openShootModal() : openPublishModal();
    if (action === 'edit') type === 'shoot' ? openShootModal(id) : openPublishModal(id);
    if (action === 'delete') await deleteItem(collection, id, type === 'shoot' ? 'موعد التصوير' : 'موعد النشر');
    if (action === 'toggle') await toggleDone(collection, id);
  }

  function openClientProfile(id) {
    const client = clientById(id);
    if (!client) return;
    const notes = clientNotes(id);
    const plans = clientPlans(id);
    const shoots = app.data.shoots.filter((s) => s.clientId === id).sort((a, b) => dateKey(a.date).localeCompare(dateKey(b.date)));
    const publishes = app.data.publishes.filter((p) => p.clientId === id).sort((a, b) => dateKey(a.date).localeCompare(dateKey(b.date)));
    const payments = app.data.payments.filter((p) => p.clientId === id).sort((a, b) => dateKey(b.date).localeCompare(dateKey(a.date)));
    const due = Math.max(0, client.total - client.paid);
    openInfoModal('ملف العميل الكامل', `<div class="client-profile-top">${avatarHTML(client.avatarUrl, client.name)}<div><h2>${escapeHTML(client.name)}</h2><p>${escapeHTML(client.job || 'بدون نوع عمل')}</p><div class="modal-actions-row"><button class="primary-btn" data-modal-action="download" data-id="${escapeAttr(client.id)}" type="button">تحميل ملف العميل صورة</button><button class="secondary-btn" data-modal-action="edit" data-id="${escapeAttr(client.id)}" type="button">تعديل العميل</button><button class="secondary-btn" data-modal-action="plan" data-id="${escapeAttr(client.id)}" type="button">+ بلان</button></div></div></div><div class="profile-info-grid"><div><b>الهاتف</b><span>${escapeHTML(client.phone || '-')}</span></div><div><b>العنوان</b><span>${escapeHTML(client.address || '-')}</span></div><div><b>الإجمالي</b><span>${money(client.total)}</span></div><div><b>المدفوع / المتبقي</b><span class="success">${money(client.paid)}</span><span class="danger">${money(due)}</span></div><div><b>الحالة</b><span>${escapeHTML(client.status || '-')}</span></div><div><b>رابط الملفات</b><span>${client.link ? `<a href="${escapeAttr(client.link)}" target="_blank" rel="noreferrer">فتح الرابط</a>` : '-'}</span></div><div class="full"><b>ملاحظات أساسية</b><span>${escapeHTML(client.notes || '-')}</span></div></div><div class="client-profile-grid"><section><h3>البلانات</h3>${plans.map((p) => `<div class="log-line"><b>${escapeHTML(p.title)}</b><br>${escapeHTML(p.details || '-')}</div>`).join('') || emptyHTML('لا توجد بلانات')}</section><section><h3>الملاحظات</h3>${notes.map((n) => `<div class="log-line"><b>${formatDate(n.date)}</b><br>${escapeHTML(n.text)}</div>`).join('') || emptyHTML('لا توجد ملاحظات')}</section><section><h3>التصوير</h3>${shoots.map((s) => `<div class="log-line"><b>${escapeHTML(s.title)}</b><br>${formatDate(s.date)} - ${escapeHTML(s.location || '-')}</div>`).join('') || emptyHTML('لا توجد مواعيد تصوير')}</section><section><h3>النشر</h3>${publishes.map((p) => `<div class="log-line"><b>${escapeHTML(p.title)}</b><br>${formatDate(p.date)} - ${escapeHTML(p.platform || '-')}</div>`).join('') || emptyHTML('لا توجد مواعيد نشر')}</section><section><h3>الدفعات</h3>${payments.map((p) => `<div class="log-line"><b>${money(p.amount)}</b><br>${formatDate(p.date)} - ${escapeHTML(p.note || p.method || '-')}</div>`).join('') || emptyHTML('لا توجد دفعات مسجلة')}</section></div>`, true);
  }

  function openClientModal(id = '') {
    const client = id ? clientById(id) : null;
    openFormModal({
      title: client ? 'تعديل بيانات العميل' : 'إضافة عميل جديد',
      submitText: 'حفظ العميل',
      body: `<div class="form-grid"><label>اسم العميل<input class="form-field" name="name" required value="${escapeAttr(client?.name || '')}" placeholder="اكتب اسم العميل" autocomplete="off" /></label><label>نوع العمل<input class="form-field" name="job" value="${escapeAttr(client?.job || '')}" placeholder="مثال: مونتاج 8 فيديوهات" /></label><label>الإجمالي<input class="form-field" name="total" type="number" min="0" value="${escapeAttr(client?.total || 0)}" /></label><label>المدفوع<input class="form-field" name="paid" type="number" min="0" value="${escapeAttr(client?.paid || 0)}" /></label><label>رقم الهاتف<input class="form-field" name="phone" value="${escapeAttr(client?.phone || '')}" /></label><label>العنوان<input class="form-field" name="address" value="${escapeAttr(client?.address || '')}" /></label><label>رابط ملفات العميل<input class="form-field" name="link" value="${escapeAttr(client?.link || '')}" placeholder="https://..." /></label><label>الحالة<input class="form-field" name="status" value="${escapeAttr(client?.status || 'نشط')}" placeholder="نشط / محتمل / متوقف" /></label><label class="full">رابط صورة العميل<input class="form-field" name="avatarUrl" value="${escapeAttr(client?.avatarUrl || '')}" /></label><label class="full">رفع صورة العميل<input class="form-field" id="clientAvatarFile" type="file" accept="image/*" /></label><label class="full">ملاحظات العميل<textarea class="form-field" name="notes" placeholder="الاتفاق، الزيادات، تفاصيل الشهر...">${escapeHTML(client?.notes || '')}</textarea></label></div>`,
      onReady: bindImageInput('clientAvatarFile', 'avatarUrl'),
      onSubmit: async (fd) => {
        const payload = { name: cleanText(fd.get('name')), job: cleanText(fd.get('job')), total: numberValue(fd.get('total')), paid: numberValue(fd.get('paid')), phone: cleanText(fd.get('phone')), address: cleanText(fd.get('address')), link: cleanText(fd.get('link')), status: cleanText(fd.get('status')) || 'نشط', avatarUrl: cleanText(fd.get('avatarUrl')), notes: cleanText(fd.get('notes')) };
        if (!payload.name) { showToast('اكتب اسم العميل الأول', 'error'); return false; }
        if (client) Object.assign(client, payload);
        else app.data.clients.unshift({ ...payload, id: uid(), createdAt: new Date().toISOString() });
        await saveData();
        render();
        return true;
      },
    });
  }

  function openNoteModal(clientId = '', noteId = '') {
    const note = noteId ? app.data.notesLog.find((n) => n.id === noteId) : null;
    openFormModal({ title: note ? 'تعديل ملاحظة' : 'إضافة ملاحظة', submitText: 'حفظ الملاحظة', body: `<div class="form-stack"><label>العميل<select class="form-field" name="clientId" required><option value="">اختار العميل</option>${clientOptions(note?.clientId || clientId)}</select></label><label>تاريخ<input class="form-field" name="date" type="date" value="${dateKey(note?.date || new Date())}" /></label><label>الملاحظة<textarea class="form-field" name="text" required placeholder="اكتب أي تعديل أو زيادة أو اتفاق جديد...">${escapeHTML(note?.text || '')}</textarea></label></div>`, onSubmit: async (fd) => { const payload = { clientId: cleanText(fd.get('clientId')), date: toISODate(fd.get('date')), text: cleanText(fd.get('text')), createdAt: note?.createdAt || new Date().toISOString() }; if (note) Object.assign(note, payload); else app.data.notesLog.unshift({ ...payload, id: uid() }); await saveData(); render(); return true; } });
  }

  function openPlanModal(planId = '', clientId = '') {
    const plan = planId ? planById(planId) : null;
    openFormModal({ title: plan ? 'تعديل البلان' : 'إضافة بلان للعميل', submitText: 'حفظ البلان', body: `<div class="form-stack"><label>العميل<select class="form-field" name="clientId" required><option value="">اختار العميل</option>${clientOptions(plan?.clientId || clientId)}</select></label><label>عنوان البلان<input class="form-field" name="title" value="${escapeAttr(plan?.title || '')}" required placeholder="مثال: بلان شهر مايو" /></label><label>الحالة<input class="form-field" name="status" value="${escapeAttr(plan?.status || 'قيد التنفيذ')}" /></label><label>التاريخ<input class="form-field" name="date" type="date" value="${dateKey(plan?.date || new Date())}" /></label><label>تفاصيل البلان<textarea class="form-field" name="details" placeholder="تفاصيل التصوير، النشر، الأفكار، الطلبات...">${escapeHTML(plan?.details || '')}</textarea></label><label>رابط صورة البلان<input class="form-field" name="imageUrl" value="${escapeAttr(plan?.imageUrl || '')}" /></label><label>رفع صورة البلان<input class="form-field" id="planImageFile" type="file" accept="image/*" /></label><label>ربط بميعاد تصوير<select class="form-field" name="shootId"><option value="">بدون</option>${shootOptions(plan?.shootId || '')}</select></label><label>ربط بميعاد نشر<select class="form-field" name="publishId"><option value="">بدون</option>${publishOptions(plan?.publishId || '')}</select></label></div>`, onReady: bindImageInput('planImageFile', 'imageUrl'), onSubmit: async (fd) => { const payload = { clientId: cleanText(fd.get('clientId')), title: cleanText(fd.get('title')) || 'بلان جديد', status: cleanText(fd.get('status')) || 'قيد التنفيذ', date: toISODate(fd.get('date')), details: cleanText(fd.get('details')), imageUrl: cleanText(fd.get('imageUrl')), shootId: cleanText(fd.get('shootId')), publishId: cleanText(fd.get('publishId')), createdAt: plan?.createdAt || new Date().toISOString() }; let savedPlan = plan; if (plan) Object.assign(plan, payload); else { savedPlan = { ...payload, id: uid() }; app.data.plans.unshift(savedPlan); } syncPlanLinks(savedPlan); await saveData(); render(); return true; } });
  }

  function openPaymentModal(clientId = '') {
    openFormModal({ title: 'إضافة دفعة', submitText: 'حفظ الدفعة', body: `<div class="form-stack"><label>العميل<select class="form-field" name="clientId" required><option value="">اختار العميل</option>${clientOptions(clientId)}</select></label><label>المبلغ<input class="form-field" name="amount" type="number" min="1" required /></label><label>التاريخ<input class="form-field" name="date" type="date" value="${todayKey()}" /></label><label>طريقة الدفع<input class="form-field" name="method" placeholder="كاش / فودافون / تحويل" /></label><label>ملاحظة<input class="form-field" name="note" placeholder="مثال: دفعة أولى" /></label></div>`, onSubmit: async (fd) => { const id = cleanText(fd.get('clientId')); const amount = numberValue(fd.get('amount')); const client = clientById(id); if (client) client.paid = numberValue(client.paid) + amount; app.data.payments.unshift({ id: uid(), clientId: id, amount, date: toISODate(fd.get('date')), method: cleanText(fd.get('method')), note: cleanText(fd.get('note')) }); await saveData(); render(); return true; } });
  }

  function openShootModal(id = '') {
    const shoot = id ? app.data.shoots.find((x) => x.id === id) : null;
    openFormModal({ title: shoot ? 'تعديل موعد تصوير' : 'إضافة موعد تصوير', submitText: 'حفظ الموعد', body: `<div class="form-stack"><label>العنوان<input class="form-field" name="title" value="${escapeAttr(shoot?.title || '')}" required placeholder="مثال: تصوير السبت الساعة 8" /></label><label>العميل<select class="form-field" name="clientId"><option value="">بدون</option>${clientOptions(shoot?.clientId || '')}</select></label><label>ربط بلان<select class="form-field" name="planId"><option value="">بدون</option>${planOptions(shoot?.planId || '')}</select></label><label>التاريخ<input class="form-field" name="date" type="date" value="${dateKey(shoot?.date || new Date())}" /></label><label>المكان<input class="form-field" name="location" value="${escapeAttr(shoot?.location || '')}" /></label><label>ملاحظات<textarea class="form-field" name="notes">${escapeHTML(shoot?.notes || '')}</textarea></label></div>`, onSubmit: async (fd) => { const payload = { title: cleanText(fd.get('title')) || 'موعد تصوير', clientId: cleanText(fd.get('clientId')), planId: cleanText(fd.get('planId')), date: toISODate(fd.get('date')), location: cleanText(fd.get('location')), notes: cleanText(fd.get('notes')), done: Boolean(shoot?.done) }; let saved = shoot; if (shoot) Object.assign(shoot, payload); else { saved = { ...payload, id: uid() }; app.data.shoots.unshift(saved); } if (saved.planId) { const plan = planById(saved.planId); if (plan) { plan.shootId = saved.id; if (!plan.clientId && saved.clientId) plan.clientId = saved.clientId; } } await saveData(); render(); return true; } });
  }

  function openPublishModal(id = '') {
    const item = id ? app.data.publishes.find((x) => x.id === id) : null;
    openFormModal({ title: item ? 'تعديل موعد نشر' : 'إضافة موعد نشر', submitText: 'حفظ النشر', body: `<div class="form-stack"><label>العنوان<input class="form-field" name="title" value="${escapeAttr(item?.title || '')}" required placeholder="مثال: نشر فيديو ريلز" /></label><label>العميل<select class="form-field" name="clientId"><option value="">بدون</option>${clientOptions(item?.clientId || '')}</select></label><label>ربط بلان<select class="form-field" name="planId"><option value="">بدون</option>${planOptions(item?.planId || '')}</select></label><label>المنصة<input class="form-field" name="platform" value="${escapeAttr(item?.platform || '')}" placeholder="Facebook / TikTok / YouTube" /></label><label>التاريخ<input class="form-field" name="date" type="date" value="${dateKey(item?.date || new Date())}" /></label><label>الكابشن<textarea class="form-field" name="caption">${escapeHTML(item?.caption || '')}</textarea></label></div>`, onSubmit: async (fd) => { const payload = { title: cleanText(fd.get('title')) || 'منشور جديد', clientId: cleanText(fd.get('clientId')), planId: cleanText(fd.get('planId')), platform: cleanText(fd.get('platform')), date: toISODate(fd.get('date')), caption: cleanText(fd.get('caption')), done: Boolean(item?.done) }; let saved = item; if (item) Object.assign(item, payload); else { saved = { ...payload, id: uid() }; app.data.publishes.unshift(saved); } if (saved.planId) { const plan = planById(saved.planId); if (plan) { plan.publishId = saved.id; if (!plan.clientId && saved.clientId) plan.clientId = saved.clientId; } } await saveData(); render(); return true; } });
  }

  function openFormModal({ title, body, submitText, onSubmit, onReady }) {
    modalRoot.innerHTML = `<form class="modal-card" id="modalForm" novalidate><div class="modal-head"><h2>${escapeHTML(title)}</h2><button class="modal-close" data-close-modal type="button">×</button></div><div class="modal-body">${body}</div><div class="modal-foot"><button class="secondary-btn" data-close-modal type="button">إلغاء</button><button class="primary-btn" type="submit">${escapeHTML(submitText)}</button></div></form>`;
    modalRoot.classList.add('is-open');
    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.querySelectorAll('[data-close-modal]').forEach((button) => button.addEventListener('click', closeModal));
    const form = document.getElementById('modalForm');
    if (onReady) onReady(form);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      const ok = await onSubmit(new FormData(form), form);
      if (ok !== false) closeModal();
    });
    setTimeout(() => form.querySelector('input,select,textarea')?.focus(), 60);
  }

  function openInfoModal(title, body, wide = false) {
    modalRoot.innerHTML = `<div class="modal-card ${wide ? 'wide' : ''}"><div class="modal-head"><h2>${escapeHTML(title)}</h2><button class="modal-close" data-close-modal type="button">×</button></div><div class="modal-body">${body}</div><div class="modal-foot"><button class="secondary-btn" data-close-modal type="button">إغلاق</button></div></div>`;
    modalRoot.classList.add('is-open');
    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.querySelectorAll('[data-close-modal]').forEach((button) => button.addEventListener('click', closeModal));
    modalRoot.querySelector('[data-modal-action="download"]')?.addEventListener('click', async (event) => downloadClientCard(event.currentTarget.dataset.id));
    modalRoot.querySelector('[data-modal-action="edit"]')?.addEventListener('click', (event) => { const id = event.currentTarget.dataset.id; closeModal(); openClientModal(id); });
    modalRoot.querySelector('[data-modal-action="plan"]')?.addEventListener('click', (event) => { const id = event.currentTarget.dataset.id; closeModal(); openPlanModal('', id); });
  }

  function closeModal() {
    modalRoot.classList.remove('is-open');
    modalRoot.setAttribute('aria-hidden', 'true');
    modalRoot.innerHTML = '';
  }

  function bindImageInput(fileId, inputName) {
    return (form) => {
      const fileInput = form.querySelector(`#${fileId}`);
      const textInput = form.elements[inputName];
      fileInput?.addEventListener('change', async () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        textInput.value = await imageFileToDataUrl(file, 1400, 0.86);
        showToast('تم رفع الصورة داخل الفورم', 'success');
      });
    };
  }

  async function deleteClient(id) {
    if (!confirm('حذف العميل وكل بياناته؟ خذ نسخة احتياطية لو البيانات مهمة.')) return;
    app.data.clients = app.data.clients.filter((c) => c.id !== id);
    app.data.notesLog = app.data.notesLog.filter((n) => n.clientId !== id);
    app.data.plans = app.data.plans.filter((p) => p.clientId !== id);
    app.data.payments = app.data.payments.filter((p) => p.clientId !== id);
    app.data.shoots = app.data.shoots.filter((s) => s.clientId !== id);
    app.data.publishes = app.data.publishes.filter((p) => p.clientId !== id);
    await saveData();
    render();
  }

  async function deleteNote(id) {
    if (!confirm('حذف الملاحظة؟')) return;
    app.data.notesLog = app.data.notesLog.filter((n) => n.id !== id);
    await saveData();
    render();
  }

  async function deleteItem(collection, id, label) {
    if (!confirm(`حذف ${label}؟`)) return;
    app.data[collection] = app.data[collection].filter((x) => x.id !== id);
    await saveData();
    render();
  }

  async function toggleDone(collection, id) {
    const item = app.data[collection].find((x) => x.id === id);
    if (!item) return;
    item.done = !item.done;
    await saveData(false);
    render();
  }

  async function clearAllData() {
    if (!confirm('متأكد من مسح جميع البيانات؟ الأفضل تعمل تصدير قبل المسح.')) return;
    const profile = app.data.profile;
    const settings = app.data.settings;
    app.data = normalizeData({ profile, settings, budgets: [{ id: uid(), month: currentMonthKey(), goal: 15000 }], clients: [], payments: [], notesLog: [], plans: [], shoots: [], publishes: [] });
    await saveData();
    render();
  }

  function syncPlanLinks(plan) {
    if (!plan) return;
    if (plan.shootId) {
      const shoot = app.data.shoots.find((s) => s.id === plan.shootId);
      if (shoot) { shoot.planId = plan.id; if (!shoot.clientId && plan.clientId) shoot.clientId = plan.clientId; }
    }
    if (plan.publishId) {
      const publish = app.data.publishes.find((p) => p.id === plan.publishId);
      if (publish) { publish.planId = plan.id; if (!publish.clientId && plan.clientId) publish.clientId = plan.clientId; }
    }
  }

  async function downloadClientCard(id) {
    const client = clientById(id);
    if (!client) return;
    const plans = clientPlans(id);
    const notes = clientNotes(id);
    const shoots = app.data.shoots.filter((s) => s.clientId === id).slice(0, 3);
    const publishes = app.data.publishes.filter((p) => p.clientId === id).slice(0, 3);
    const canvas = document.createElement('canvas');
    canvas.width = 1400;
    canvas.height = 1600;
    const ctx = canvas.getContext('2d');
    ctx.direction = 'rtl';
    const grad = ctx.createLinearGradient(0, 0, 1400, 1600);
    grad.addColorStop(0, '#060303');
    grad.addColorStop(0.45, '#21080a');
    grad.addColorStop(1, '#7d0710');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(ctx, 80, 80, 1240, 1440, 46);
    ctx.fill();
    await drawImageSafe(ctx, '/static/logo.png', 950, 105, 260, 160, false);
    await drawImageSafe(ctx, drawableImage(client.avatarUrl) ? client.avatarUrl : '/static/profile.png', 110, 130, 250, 250, true);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px Arial';
    ctx.fillText(client.name, 1240, 350);
    ctx.font = '30px Arial';
    ctx.fillStyle = '#ffd4d4';
    ctx.fillText(client.job || 'عميل EVG', 1240, 405);
    ctx.font = 'bold 34px Arial';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('البيانات المالية', 1240, 515);
    ctx.font = '30px Arial';
    ctx.fillStyle = '#ffd4d4';
    ctx.fillText(`الإجمالي: ${money(client.total)}    المدفوع: ${money(client.paid)}    المتبقي: ${money(Math.max(0, client.total - client.paid))}`, 1240, 565);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Arial';
    ctx.fillText('بيانات العميل', 1240, 665);
    ctx.font = '28px Arial';
    ctx.fillStyle = '#ffd4d4';
    wrapText(ctx, `الهاتف: ${client.phone || '-'}   العنوان: ${client.address || '-'}`, 1240, 715, 1080, 42);
    wrapText(ctx, `ملاحظات: ${client.notes || '-'}`, 1240, 815, 1080, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Arial';
    ctx.fillText('البلان', 1240, 970);
    ctx.font = '28px Arial';
    ctx.fillStyle = '#ffd4d4';
    wrapText(ctx, plans[0] ? `${plans[0].title}: ${plans[0].details || '-'}` : 'لا يوجد بلان مسجل', 1240, 1020, 1080, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Arial';
    ctx.fillText('التصوير والنشر', 1240, 1190);
    ctx.font = '26px Arial';
    ctx.fillStyle = '#ffd4d4';
    wrapText(ctx, `التصوير: ${shoots.map((s) => s.title).join(' | ') || '-'}    النشر: ${publishes.map((p) => p.title).join(' | ') || '-'}`, 1240, 1240, 1080, 38);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Arial';
    ctx.fillText('آخر الملاحظات', 1240, 1370);
    ctx.font = '25px Arial';
    ctx.fillStyle = '#ffd4d4';
    wrapText(ctx, notes.slice(0, 3).map((n) => `${dateKey(n.date)} - ${n.text}`).join(' | ') || '-', 1240, 1415, 1080, 38);
    ctx.textAlign = 'center';
    ctx.font = 'bold 25px Arial';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('EVG Studio Manager Pro', 700, 1525);
    try {
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `client-${safeFileName(client.name)}.png`;
      link.click();
      showToast('تم تنزيل صورة ملف العميل', 'success');
    } catch (error) {
      showToast('الصورة الخارجية منعت تحميل الكارت. ارفع الصورة من جهازك بدل الرابط.', 'error');
    }
  }

  function downloadBackup() {
    const blob = new Blob([JSON.stringify(app.data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `studio-backup-${todayKey()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('تم تجهيز النسخة الاحتياطية', 'success');
  }

  async function importBackup(file) {
    try {
      const imported = normalizeData(JSON.parse(await file.text()));
      if (!confirm('سيتم استبدال البيانات الحالية بالنسخة المستوردة. موافق؟')) return;
      app.data = imported;
      applyTheme();
      await saveData();
      render();
      showToast('تم استيراد النسخة الاحتياطية بنجاح', 'success');
    } catch (error) {
      showToast('ملف النسخة الاحتياطية غير صالح', 'error');
    }
  }

  function filteredClients(query) {
    const text = cleanText(query).toLowerCase();
    const clients = [...app.data.clients].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    if (!text) return clients;
    return clients.filter((client) => `${client.name} ${client.job} ${client.notes} ${client.phone} ${client.status}`.toLowerCase().includes(text));
  }

  function filteredShoots(query) {
    const text = cleanText(query).toLowerCase();
    if (!text) return [...app.data.shoots];
    return app.data.shoots.filter((shoot) => {
      const client = clientById(shoot.clientId);
      const plan = planById(shoot.planId);
      return `${shoot.title} ${shoot.location} ${shoot.notes} ${client?.name || ''} ${plan?.title || ''}`.toLowerCase().includes(text);
    });
  }

  function filteredPublishes(query) {
    const text = cleanText(query).toLowerCase();
    if (!text) return [...app.data.publishes];
    return app.data.publishes.filter((item) => {
      const client = clientById(item.clientId);
      const plan = planById(item.planId);
      return `${item.title} ${item.platform} ${item.caption} ${client?.name || ''} ${plan?.title || ''}`.toLowerCase().includes(text);
    });
  }

  function filteredNotes(query, clientFilter) {
    const text = cleanText(query).toLowerCase();
    return [...app.data.notesLog].sort((a, b) => (b.date || '').localeCompare(a.date || '')).filter((item) => clientFilter === 'all' || item.clientId === clientFilter).filter((item) => !text || `${item.text} ${clientById(item.clientId)?.name || ''}`.toLowerCase().includes(text));
  }

  function filteredPlans(query, clientFilter) {
    const text = cleanText(query).toLowerCase();
    return [...app.data.plans].sort((a, b) => (b.date || '').localeCompare(a.date || '')).filter((item) => clientFilter === 'all' || item.clientId === clientFilter).filter((item) => !text || `${item.title} ${item.details} ${clientById(item.clientId)?.name || ''}`.toLowerCase().includes(text));
  }

  function clientById(id) { return app.data.clients.find((client) => client.id === id) || null; }
  function planById(id) { return app.data.plans.find((plan) => plan.id === id) || null; }
  function clientNotes(id) { return app.data.notesLog.filter((note) => note.clientId === id).sort((a, b) => (b.date || '').localeCompare(a.date || '')); }
  function clientPlans(id) { return app.data.plans.filter((plan) => plan.clientId === id).sort((a, b) => (b.date || '').localeCompare(a.date || '')); }
  function clientOptions(selected = '') { return app.data.clients.map((client) => `<option value="${escapeAttr(client.id)}" ${client.id === selected ? 'selected' : ''}>${escapeHTML(client.name)}</option>`).join(''); }
  function planOptions(selected = '') { return app.data.plans.map((plan) => `<option value="${escapeAttr(plan.id)}" ${plan.id === selected ? 'selected' : ''}>${escapeHTML(plan.title)} - ${escapeHTML(clientById(plan.clientId)?.name || '')}</option>`).join(''); }
  function shootOptions(selected = '') { return app.data.shoots.map((shoot) => `<option value="${escapeAttr(shoot.id)}" ${shoot.id === selected ? 'selected' : ''}>${escapeHTML(shoot.title)} - ${escapeHTML(clientById(shoot.clientId)?.name || '')}</option>`).join(''); }
  function publishOptions(selected = '') { return app.data.publishes.map((item) => `<option value="${escapeAttr(item.id)}" ${item.id === selected ? 'selected' : ''}>${escapeHTML(item.title)} - ${escapeHTML(clientById(item.clientId)?.name || '')}</option>`).join(''); }

  function getTotals() {
    const total = app.data.clients.reduce((sum, client) => sum + numberValue(client.total), 0);
    const paid = app.data.clients.reduce((sum, client) => sum + numberValue(client.paid), 0);
    return { clients: app.data.clients.length, total, paid, due: Math.max(0, total - paid) };
  }

  function getActiveBudget() {
    return [...app.data.budgets].sort((a, b) => String(b.month).localeCompare(String(a.month)))[0] || { month: currentMonthKey(), goal: 15000 };
  }

  function upsertBudget(month, goal) {
    const key = month || currentMonthKey();
    const found = app.data.budgets.find((budget) => budget.month === key);
    if (found) found.goal = goal;
    else app.data.budgets.unshift({ id: uid(), month: key, goal });
  }

  function monthlyCollected(month) {
    const fromPayments = app.data.payments.filter((payment) => dateKey(payment.date).slice(0, 7) === month).reduce((sum, payment) => sum + numberValue(payment.amount), 0);
    if (fromPayments > 0) return fromPayments;
    return app.data.clients.reduce((sum, client) => sum + numberValue(client.paid), 0);
  }

  function buildActivities() {
    const clients = app.data.clients.map((item) => ({ date: item.createdAt, title: `عميل: ${item.name}`, subtitle: item.job, icon: '👥' }));
    const notes = app.data.notesLog.map((item) => ({ date: item.createdAt || item.date, title: `ملاحظة: ${clientById(item.clientId)?.name || 'عميل'}`, subtitle: item.text, icon: '✎' }));
    const plans = app.data.plans.map((item) => ({ date: item.createdAt, title: `بلان: ${clientById(item.clientId)?.name || 'عميل'}`, subtitle: item.title, icon: '✦' }));
    const payments = app.data.payments.map((item) => ({ date: item.date, title: `دفعة: ${clientById(item.clientId)?.name || 'عميل'}`, subtitle: money(item.amount), icon: '✓' }));
    return [...clients, ...notes, ...plans, ...payments].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }

  function pageHeader(title, subtitle, action = '') {
    return `<header class="page-header"><div><h1>${escapeHTML(title)}</h1><p>${escapeHTML(subtitle)}</p></div><div class="header-action">${action}</div></header>`;
  }
  function statCard(label, value, icon) { return `<article class="stat-card"><span>${icon}</span><small>${escapeHTML(label)}</small><strong>${value}</strong></article>`; }
  function activityHTML(item) { return `<div class="activity"><span>${item.icon}</span><div><strong>${escapeHTML(item.title)}</strong><p>${escapeHTML((item.subtitle || '').slice(0, 110))}</p></div></div>`; }
  function emptyHTML(text) { return `<div class="empty-state">${escapeHTML(text)}</div>`; }
  function avatarHTML(src, name, wrap = true, alt = 'صورة') { const content = src ? `<img src="${escapeAttr(src)}" alt="${escapeAttr(alt)}" />` : escapeHTML((cleanText(name).charAt(0) || 'م')); return wrap ? `<div class="avatar">${content}</div>` : content; }
  function showToast(message, type = 'success') { toastEl.textContent = message; toastEl.className = `toast is-open ${type}`; clearTimeout(showToast.timer); showToast.timer = setTimeout(() => toastEl.classList.remove('is-open'), 2600); }

  function imageFileToDataUrl(file, maxSize = 1400, quality = 0.86) {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) { reject(new Error('not image')); return; }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => resolve(reader.result);
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function drawableImage(src) {
    return Boolean(src && (src.startsWith('data:') || src.startsWith('/')));
  }

  function drawImageSafe(ctx, src, x, y, w, h, circle = false) {
    return new Promise((resolve) => {
      if (!src) { resolve(); return; }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        ctx.save();
        if (circle) { ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2); ctx.clip(); }
        ctx.drawImage(img, x, y, w, h);
        ctx.restore();
        resolve();
      };
      img.onerror = () => resolve();
      img.src = src;
    });
  }

  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath(); }
  function wrapText(ctx, text, x, y, maxWidth, lineHeight) { const words = String(text).split(' '); let line = ''; for (const word of words) { const test = line ? `${line} ${word}` : word; if (ctx.measureText(test).width > maxWidth && line) { ctx.fillText(line, x, y); line = word; y += lineHeight; } else line = test; } if (line) ctx.fillText(line, x, y); }
  function cleanText(value) { return String(value ?? '').trim(); }
  function numberValue(value) { const n = Number(value); return Number.isFinite(n) ? Math.max(0, n) : 0; }
  function money(value) { return `${numberValue(value).toLocaleString('en-US')} ${app.data?.settings?.currency || 'ج.م'}`; }
  function currentMonthKey() { return new Date().toISOString().slice(0, 7); }
  function todayKey() { return new Date().toISOString().slice(0, 10); }
  function dateKey(value) { if (!value) return todayKey(); if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10); const date = new Date(value); return Number.isNaN(date.getTime()) ? todayKey() : date.toISOString().slice(0, 10); }
  function toISODate(value) { return `${dateKey(value)}T00:00:00.000Z`; }
  function formatDate(value) { const [y, m, d] = dateKey(value).split('-').map(Number); return new Intl.DateTimeFormat('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(y, m - 1, d, 12)); }
  function monthName(month) { const [y, m] = String(month || currentMonthKey()).split('-').map(Number); return new Intl.DateTimeFormat('ar-EG', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1, 12)); }
  function uid() { return Math.random().toString(36).slice(2, 10); }
  function safeFileName(name) { return cleanText(name).replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '-').slice(0, 70) || 'client'; }
  function escapeHTML(value) { return String(value ?? '').replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char])); }
  function escapeAttr(value) { return escapeHTML(value); }
})();

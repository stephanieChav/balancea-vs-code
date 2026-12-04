const $ = (s) => document.querySelector(s);
const STORAGE_KEY = 'balancea_v3';
const TOKEN_KEY = 'balancea_token';
let pendingCheckout = null;
let chatHistory = [];
async function apiRequest(path, body) {
  const token = localStorage.getItem(TOKEN_KEY);
  const response = await fetch('/api' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'No se pudo completar la solicitud.');
  return data;
}

const money = (v) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2
  }).format(Number(v) || 0);

const esc = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const palettes = [
  '#1b5e4b',
  '#2563eb',
  '#b45309',
  '#7c3aed',
  '#0e7490',
  '#be185d',
  '#4d7c0f'
];

const PLANS = {
  personal: [
    {
      id: 'p_free',
      tier: 'Nivel 1 · Básico',
      name: 'Gratis',
      desc: 'Ideal para empezar a ordenar tus ingresos y apartados.',
      monthly: 0,
      annual: 0,
      featured: false,
      features: [
        'Presupuesto por categorías y apartados',
        'Cálculo automático de meta semanal',
        'Registro de gastos individuales',
        'Incluye anuncios discretos'
      ]
    },
    {
      id: 'p_plus',
      tier: 'Nivel 2 · Económico',
      name: 'Estándar',
      desc: 'Experiencia limpia sin interrupciones para tu día a día.',
      monthly: 49,
      annual: 39,
      featured: true,
      features: [
        'Elimina todos los anuncios',
        'Categorías y apartados ilimitados',
        'Exportación de reportes en PDF',
        'Respaldo local automático'
      ]
    },
    {
      id: 'p_pro',
      tier: 'Nivel 3 · Completo',
      name: 'Pro',
      desc: 'Información avanzada y consejos para optimizar tu dinero.',
      monthly: 119,
      annual: 95,
      featured: false,
      features: [
        'Todo lo del plan Estándar',
        'Sugerencias personalizadas según tus gastos',
        'Análisis detallado de consumo y ritmo semanal',
        'Alertas de categorías cercanas al límite',
        'Chat con IA financiera especializado en economía y manejo del dinero'
      ]
    }
  ],
  business: [
    {
      id: 'b_small',
      tier: 'Empresa Chica (1–10)',
      name: 'Impulso',
      desc: 'Para negocios locales, tiendas y equipos pequeños.',
      monthly: 299,
      annual: 239,
      featured: false,
      features: [
        'Sin anuncios',
        'Apartados operativos y meta semanal',
        'Sugerencias según tu giro comercial',
        'Hasta 2 usuarios colaboradores'
      ]
    },
    {
      id: 'b_medium',
      tier: 'Empresa Mediana (11–50)',
      name: 'PyME Pro',
      desc: 'Control financiero por áreas para empresas en crecimiento.',
      monthly: 799,
      annual: 639,
      featured: true,
      features: [
        'Todo lo de Impulso',
        'Análisis detallado de gastos por categoría',
        'Hasta 10 usuarios y 3 sucursales',
        'Reportes listos para PDF'
      ]
    },
    {
      id: 'b_large',
      tier: 'Empresa Grande (+50)',
      name: 'Corporativo',
      desc: 'Gestión escalable para operaciones consolidadas.',
      monthly: 1990,
      annual: 1592,
      featured: false,
      features: [
        'Usuarios y centros de costo ilimitados',
        'Análisis avanzado y sugerencias ejecutivas',
        'Permisos y flujos de aprobación',
        'Soporte prioritario'
      ]
    }
  ]
};

const ALL_PLANS = [...PLANS.personal, ...PLANS.business];

function buildDefaultCategories(key) {
  if (key === 'personal') {
    return [
      {
        id: 'c_ess',
        name: 'Esenciales',
        pct: 50,
        expanded: true,
        subitems: [
          { name: 'Vivienda / renta', amount: 5000 },
          { name: 'Comida / despensa', amount: 2200 },
          { name: 'Luz', amount: 450 },
          { name: 'Agua', amount: 250 },
          { name: 'Transporte', amount: 1100 }
        ]
      },
      {
        id: 'c_sav',
        name: 'Ahorro y metas',
        pct: 20,
        expanded: false,
        subitems: [
          { name: 'Fondo de emergencia', amount: 2000 },
          { name: 'Meta personal', amount: 1600 }
        ]
      },
      {
        id: 'c_life',
        name: 'Estilo de vida',
        pct: 20,
        expanded: false,
        subitems: [
          { name: 'Salidas y entretenimiento', amount: 2400 },
          { name: 'Suscripciones y telefonía', amount: 1200 }
        ]
      },
      {
        id: 'c_spec',
        name: 'Especiales',
        pct: 10,
        expanded: false,
        subitems: [{ name: 'Salud e imprevistos', amount: 1800 }]
      }
    ];
  }

  const presetsBySize = {
    small: [
      ['Operación y renta', 25, [{ name: 'Renta de local', amount: 12000 }, { name: 'Luz, agua e internet', amount: 3500 }]],
      ['Inventario / insumos', 25, [{ name: 'Compra de mercancía', amount: 18000 }]],
      ['Nómina', 20, [{ name: 'Sueldos', amount: 17000 }]],
      ['Marketing', 8, [{ name: 'Publicidad digital', amount: 4500 }]],
      ['Impuestos', 10, [{ name: 'Apartado fiscal', amount: 8500 }]],
      ['Reserva y utilidad', 12, [{ name: 'Fondo operativo', amount: 10200 }]]
    ],
    medium: [
      ['Operación e instalaciones', 20, [{ name: 'Renta y mantenimiento', amount: 22000 }, { name: 'Servicios', amount: 8000 }]],
      ['Inventario / producción', 22, [{ name: 'Insumos y proveedores', amount: 33000 }]],
      ['Nómina', 25, [{ name: 'Nómina quincenal', amount: 37500 }]],
      ['Marketing y ventas', 10, [{ name: 'Campañas y comisiones', amount: 15000 }]],
      ['Impuestos', 10, [{ name: 'Obligaciones fiscales', amount: 15000 }]],
      ['Tecnología y mejora', 5, [{ name: 'Software y equipo', amount: 7500 }]],
      ['Reserva y utilidad', 8, [{ name: 'Reserva empresarial', amount: 12000 }]]
    ],
    large: [
      ['Infraestructura', 18, [{ name: 'Sedes y logística', amount: 60000 }]],
      ['Producción / inventario', 20, [{ name: 'Cadena de suministro', amount: 70000 }]],
      ['Nómina y prestaciones', 25, [{ name: 'Capital humano', amount: 87500 }]],
      ['Marketing y ventas', 10, [{ name: 'Expansión comercial', amount: 35000 }]],
      ['Impuestos y cumplimiento', 10, [{ name: 'Cumplimiento fiscal', amount: 35000 }]],
      ['Tecnología e innovación', 7, [{ name: 'Sistemas y nube', amount: 24500 }]],
      ['Reserva y expansión', 10, [{ name: 'Reserva estratégica', amount: 35000 }]]
    ]
  };

  return (presetsBySize[key] || presetsBySize.small).map(([name, pct, subitems], i) => ({
    id: `c_biz_${i}`,
    name,
    pct,
    expanded: i === 0,
    subitems
  }));
}

const PROFILE_PCTS = {
  personal: {
    balanced: [50, 20, 20, 10],
    savings: [45, 30, 15, 10],
    growth: [45, 25, 15, 15]
  },
  small: {
    balanced: [25, 25, 20, 8, 10, 12],
    savings: [23, 22, 18, 6, 10, 21],
    growth: [22, 23, 18, 12, 8, 17]
  },
  medium: {
    balanced: [20, 22, 25, 10, 10, 5, 8],
    savings: [19, 20, 24, 8, 10, 5, 14],
    growth: [17, 22, 23, 12, 8, 10, 8]
  },
  large: {
    balanced: [18, 20, 25, 10, 10, 7, 10],
    savings: [17, 18, 24, 9, 10, 7, 15],
    growth: [15, 19, 22, 12, 9, 13, 10]
  }
};

const BUSINESS_ADVICE = {
  retail: [
    ['Controla inventario', 'Revisa productos de baja rotación para no tener capital detenido en mercancía.'],
    ['Cuida el margen', 'Calcula costos reales de envío y empaque antes de lanzar descuentos.']
  ],
  food: [
    ['Mide el costo por platillo', 'Incluye merma e insumos para sostener tu margen semanal.'],
    ['Separa caja y utilidad', 'Aparta semanalmente lo de proveedores y renta antes de retirar ganancias.']
  ],
  services: [
    ['Valora tus horas', 'Incluye tiempo administrativo y herramientas dentro de tus tarifas.'],
    ['Fondo operativo', 'Reserva para meses con menor volumen de proyectos.']
  ],
  technology: [
    ['Presupuesta infraestructura', 'Considera licencias, nube y mantenimiento como gastos fijos semanales.'],
    ['Controla CAC', 'Mide cuánto cuesta adquirir cada cliente frente a su ingreso recurrente.']
  ],
  manufacturing: [
    ['Mantenimiento preventivo', 'Aparta cada semana para evitar paros imprevistos de maquinaria.'],
    ['Monitorea mermas', 'Controla desperdicio por lote para proteger la utilidad.']
  ],
  other: [
    ['Protege el flujo', 'Registra cada gasto diario para anticipar semanas de pagos fuertes.'],
    ['Construye reserva', 'Sostén un apartado fijo semanal para imprevistos.']
  ]
};

function createInitialState() {
  return {
    theme: 'light',
    loggedIn: false,
    user: { name: '' },
    authToken: null,
    appTab: 'budget',
    mode: 'personal',
    landingPlanType: 'personal',
    landingBilling: 'monthly',
    appPlanType: 'personal',
    appBilling: 'monthly',
    subscription: {
      planId: 'p_free',
      billing: 'monthly'
    },
    
    personal: {
      income: 18000,
      profile: 'balanced',
      rows: buildDefaultCategories('personal'),
      expenses: [
        { id: 'e1', desc: 'Despensa semanal', amount: 1150, catId: 'c_ess', subName: 'Comida / despensa', date: todayISO() },
        { id: 'e2', desc: 'Recibo de luz', amount: 420, catId: 'c_ess', subName: 'Luz', date: todayISO() }
      ]
    },
    business: {
      income: 85000,
      size: 'small',
      industry: 'retail',
      profile: 'balanced',
      rows: buildDefaultCategories('small'),
      expenses: []
    }
  };
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function loadState(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey || (STORAGE_KEY + '_guest'));
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    const base = createInitialState();
    return {
      ...base,
      ...parsed,
      loggedIn: false,
      user: { name: '' },
      authToken: null,
      personal: { ...base.personal, ...(parsed.personal || {}) },
      business: { ...base.business, ...(parsed.business || {}) },
      subscription: { ...base.subscription, ...(parsed.subscription || {}) }
    };
  } catch {
    return createInitialState();
  }
}

let state = loadState();
let toastTimer = null;

function saveState() {
  try {
    const { users, authToken, ...safeState } = state;
    localStorage.setItem(STORAGE_KEY + '_' + (state.user?.id || 'guest'), JSON.stringify({ ...safeState, loggedIn: false }));
  } catch {
    // Ignorar en modo privado
  }
}

function showToast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
}

function getBucket() {
  return state[state.mode];
}

function getActivePlan() {
  return ALL_PLANS.find((p) => p.id === state.subscription.planId) || PLANS.personal[0];
}

function hasAds() {
  return state.subscription.planId === 'p_free';
}

function hasProInsights() {
  return ['p_pro', 'b_small', 'b_medium', 'b_large'].includes(state.subscription.planId);
}

/* ==================== TEMA ==================== */
function renderThemeIcons() {
  const isDark = state.theme === 'dark';
  const sun = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
  const moon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;
  const icon = isDark ? sun : moon;
  $('#landingThemeBtn').innerHTML = icon;
  $('#appThemeBtn').innerHTML = icon;
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  renderThemeIcons();
  saveState();
}

/* ==================== NAVEGACIÓN PRINCIPAL ==================== */
function showScreen(screen) {
  $('#landingView').classList.toggle('hidden', screen !== 'landing');
  $('#authView').classList.toggle('hidden', screen !== 'auth');
  $('#appView').classList.toggle('hidden', screen !== 'app');
  if (screen === 'landing') renderLandingPlans();
  if (screen === 'app') {
    switchAppTab(state.appTab);
    renderApp();
  }
}

function switchAuthTab(tab) {
  const isReg = tab === 'register';
  document.querySelectorAll('[data-auth-tab]').forEach((b) => b.classList.toggle('active', b.dataset.authTab === tab));
  $('#loginForm').classList.toggle('hidden', isReg);
  $('#registerForm').classList.toggle('hidden', !isReg);
  $('#loginError').textContent = '';
  $('#regError').textContent = '';
}

function switchAppTab(tab) {
  state.appTab = tab;
  $('#budgetTab').classList.toggle('hidden', tab !== 'budget');
  $('#expensesTab').classList.toggle('hidden', tab !== 'expenses');
  $('#plansTab').classList.toggle('hidden', tab !== 'plans');
  document.querySelectorAll('[data-app-tab]').forEach((b) => b.classList.toggle('active', b.dataset.appTab === tab));
  if (tab === 'expenses') renderExpensesTab();
  if (tab === 'plans') renderAppPlans();
  saveState();
}

/* ==================== PLANES (LANDING & APP) ==================== */
function renderPlanCards(container, type, billing, activePlanId, isLanding) {
  const list = PLANS[type];
  const isAnnual = billing === 'annual';

  container.innerHTML = list
    .map((p) => {
      const price = isAnnual ? p.annual : p.monthly;
      const isActive = !isLanding && activePlanId === p.id;
      const badge = isActive ? 'Plan actual' : p.featured ? 'Recomendado' : '';
      const priceHtml = price === 0 ? '<strong>Gratis</strong><span>para siempre</span>' : `<strong>${money(price)}</strong><span>/ mes</span>`;
      const note =
        price === 0
          ? 'Con anuncios discretos'
          : isAnnual
          ? `Cobro anual de ${money(price * 12)} (ahorras 20%)`
          : 'Facturación mensual flexible';

      return `
        <article class="plan-card ${p.featured ? 'is-featured' : ''} ${isActive ? 'is-active' : ''}">
          <div class="plan-top">
            <span class="plan-tier">${p.tier}</span>
            ${badge ? `<span class="plan-badge">${badge}</span>` : ''}
          </div>
          <h3>${p.name}</h3>
          <p class="plan-desc">${p.desc}</p>
          <div class="plan-price">${priceHtml}</div>
          <div class="plan-billing-note">${note}</div>
          <ul class="plan-features">
            ${p.features.map((f) => `<li><span class="plan-check">✓</span><span>${f}</span></li>`).join('')}
          </ul>
          <button type="button" class="plan-cta" data-choose-plan="${p.id}" data-plan-type="${type}">
            ${isActive ? 'Plan activo' : isLanding ? `Elegir ${p.name}` : `Cambiar a ${p.name}`}
          </button>
        </article>`;
    })
    .join('');
}

function renderLandingPlans() {
  document.querySelectorAll('[data-landing-ptype]').forEach((b) => b.classList.toggle('active', b.dataset.landingPtype === state.landingPlanType));
  document.querySelectorAll('[data-landing-billing]').forEach((b) => b.classList.toggle('active', b.dataset.landingBilling === state.landingBilling));
  renderPlanCards($('#landingPlansGrid'), state.landingPlanType, state.landingBilling, null, true);
}

function renderAppPlans() {
  document.querySelectorAll('[data-app-ptype]').forEach((b) => b.classList.toggle('active', b.dataset.appPtype === state.appPlanType));
  document.querySelectorAll('[data-app-billing]').forEach((b) => b.classList.toggle('active', b.dataset.appBilling === state.appBilling));
  renderPlanCards($('#appPlansGrid'), state.appPlanType, state.appBilling, state.subscription.planId, false);
}

/* ==================== REGISTRO ==================== */
let regMode = 'personal';

function updateRegisterPlanOptions() {
  const list = PLANS[regMode];
  const size = $('#regBizSize').value;
  $('#regPlanTier').innerHTML = list
    .map((p) => `<option value="${p.id}">${p.name} (${p.monthly === 0 ? 'Gratis' : money(p.monthly) + '/mes'})</option>`)
    .join('');

  if (regMode === 'business') {
    const match = list.find((p) => p.id === `b_${size}`);
    if (match) $('#regPlanTier').value = match.id;
  }
}

/* ==================== PRESUPUESTO Y APARTADOS ==================== */
function getSpentByCategory() {
  const map = {};
  getBucket().expenses.forEach((e) => {
    map[e.catId] = (map[e.catId] || 0) + (Number(e.amount) || 0);
  });
  return map;
}

function renderSubscriptionEffects() {
  const plan = getActivePlan();
  $('#currentPlanBadge').textContent = plan.name;
  $('#adBanner').classList.toggle('hidden', !hasAds());

  const unlocked = hasProInsights();
  $('#insightsLockBadge').classList.toggle('hidden', unlocked);
  $('#insightsLocked').classList.toggle('hidden', unlocked);
  $('#insightsContent').classList.toggle('hidden', !unlocked);
}

function renderDonut(totalPct) {
  const svg = $('#donutSvg');
  const radius = 58;
  const circ = 2 * Math.PI * radius;
  const scale = totalPct > 100 ? 100 / totalPct : 1;
  let offset = 0;

  const segs = getBucket()
    .rows.map((r, i) => {
      const pct = Math.max(0, Number(r.pct) || 0) * scale;
      if (pct <= 0) return '';
      const dash = (pct / 100) * circ;
      const color = palettes[i % palettes.length];
      const c = `<circle cx="80" cy="80" r="${radius}" fill="none" stroke="${color}" stroke-width="18" stroke-dasharray="${dash} ${circ}" stroke-dashoffset="${-offset}" />`;
      offset += dash;
      return c;
    })
    .join('');

  svg.innerHTML = `<circle cx="80" cy="80" r="${radius}" fill="none" stroke="var(--track)" stroke-width="18" />${segs}`;
  $('#donutTotal').textContent = `${Number(totalPct.toFixed(1))}%`;
  $('#donutCaption').textContent = totalPct > 100 ? 'excedido' : 'asignado';
}

function renderInsights(income, totalSpent, spentMap) {
  if (!hasProInsights()) return;
  const bucket = getBucket();
  let topCat = null;
  let topSpent = -1;

  bucket.rows.forEach((r) => {
    const s = spentMap[r.id] || 0;
    if (s > topSpent) {
      topSpent = s;
      topCat = r.name;
    }
  });

  const pctUsed = income > 0 ? Math.round((totalSpent / income) * 100) : 0;
  const weeklyBurn = totalSpent / 4;

  $('#insightMetrics').innerHTML = `
    <div class="insight-metric">
      <small>Consumo del ingreso</small>
      <strong>${pctUsed}% utilizado</strong>
    </div>
    <div class="insight-metric">
      <small>Mayor gasto</small>
      <strong>${topSpent > 0 ? esc(topCat) : 'Sin gastos'}</strong>
    </div>
    <div class="insight-metric">
      <small>Ritmo semanal actual</small>
      <strong>${money(weeklyBurn)} / sem</strong>
    </div>
    <div class="insight-metric">
      <small>Plan activo</small>
      <strong>${esc(getActivePlan().name)}</strong>
    </div>
  `;

  const recs = [];
  if (pctUsed > 85) {
    recs.push(['Atención al límite', 'Ya consumiste más del 85% de tu ingreso mensual. Reduce gastos variables esta semana.']);
  } else {
    recs.push(['Buen ritmo de control', 'Mantén el apartado semanal de tus esenciales para evitar desfases al cierre de mes.']);
  }

  if (state.mode === 'personal') {
    recs.push(['Regla semanal', 'Separa cada lunes la meta semanal de vivienda, comida y servicios antes de gastar en ocio.']);
  } else {
    const bizRecs = BUSINESS_ADVICE[state.business.industry] || BUSINESS_ADVICE.other;
    recs.push(...bizRecs);
  }

  $('#recommendations').innerHTML = recs
    .map(([t, d]) => `<div class="rec"><b>${esc(t)}</b>${esc(d)}</div>`)
    .join('');
}

function updateSummaryAndVisuals() {
  const bucket = getBucket();
  const income = Math.max(0, Number(bucket.income) || 0);
  const totalPct = bucket.rows.reduce((s, r) => s + Math.max(0, Number(r.pct) || 0), 0);
  const assigned = (income * totalPct) / 100;
  const spentMap = getSpentByCategory();
  const totalSpent = Object.values(spentMap).reduce((s, v) => s + v, 0);
  const available = assigned - totalSpent;

  $('#statIncome').textContent = money(income);
  $('#statAssigned').textContent = money(assigned);
  $('#statSpent').textContent = money(totalSpent);
  $('#statAvailable').textContent = money(available);

  const availCard = $('#statAvailableCard');
  availCard.classList.remove('is-ok', 'is-warn', 'is-over');
  if (available < 0) availCard.classList.add('is-over');
  else if (available < assigned * 0.2) availCard.classList.add('is-warn');
  else availCard.classList.add('is-ok');

  const diff = totalPct - 100;
  const pill = $('#totalPct');
  pill.classList.remove('warn', 'bad');
  if (Math.abs(diff) <= 0.05) {
    pill.textContent = '100%';
  } else if (diff < 0) {
    pill.classList.add('warn');
    pill.textContent = `${totalPct.toFixed(1)}%`;
  } else {
    pill.classList.add('bad');
    pill.textContent = `${totalPct.toFixed(1)}% (+${diff.toFixed(1)}%)`;
  }

  $('#autoBalanceBtn').classList.toggle('hidden', Math.abs(diff) <= 0.05);
  $('#resetProfileBtn').classList.toggle('hidden', bucket.profile !== 'custom' && Math.abs(diff) <= 0.05);

  renderDonut(totalPct);

  document.querySelectorAll('.cat-card').forEach((card, i) => {
    const row = bucket.rows[i];
    if (!row) return;
    const catBudget = (income * Math.max(0, Number(row.pct) || 0)) / 100;
    const catSpent = spentMap[row.id] || 0;
    const catAvail = catBudget - catSpent;

    card.querySelector('.cat-budget').textContent = `${money(catBudget)} / mes`;
    card.querySelector('.cat-spent').textContent = `Gastado: ${money(catSpent)}`;
    const availEl = card.querySelector('.cat-avail');
    availEl.textContent = `Disponible: ${money(catAvail)}`;
    availEl.classList.toggle('is-over', catAvail < 0);
    availEl.classList.toggle('is-ok', catAvail >= 0);

    const slider = card.querySelector('.pct-slider');
    const numInput = card.querySelector('.pct-input');
    if (slider && document.activeElement !== slider) slider.value = String(Math.min(100, row.pct));
    if (numInput && document.activeElement !== numInput) numInput.value = String(row.pct);
    if (slider) {
      const c = palettes[i % palettes.length];
      const clamped = Math.max(0, Math.min(100, Number(row.pct) || 0));
      slider.style.background = `linear-gradient(to right, ${c} 0%, ${c} ${clamped}%, var(--track) ${clamped}%, var(--track) 100%)`;
    }
  });

  $('#legend').innerHTML = bucket.rows
    .map(
      (r, i) => `
      <div class="legend-item">
        <span class="legend-label">
          <i class="cat-dot" style="background:${palettes[i % palettes.length]}"></i>
          <span class="legend-name">${esc(r.name || 'Sin nombre')}</span>
        </span>
        <span class="legend-pct">${Number(r.pct || 0)}%</span>
      </div>`
    )
    .join('');

  renderInsights(income, totalSpent, spentMap);
}

function renderCategoriesList() {
  const bucket = getBucket();
  const income = Math.max(0, Number(bucket.income) || 0);
  const spentMap = getSpentByCategory();
  const canDelete = bucket.rows.length > 1;

  $('#allocations').innerHTML = bucket.rows
    .map((row, i) => {
      const color = palettes[i % palettes.length];
      const catBudget = (income * Math.max(0, Number(row.pct) || 0)) / 100;
      const catSpent = spentMap[row.id] || 0;
      const catAvail = catBudget - catSpent;
      const subSum = (row.subitems || []).reduce((s, x) => s + (Number(x.amount) || 0), 0);

      const subitemsHtml = row.expanded
        ? `
        <div class="subitems-box">
          ${(row.subitems || [])
            .map((sub, si) => {
              const weekly = (Number(sub.amount) || 0) / 4;
              return `
              <div class="subitem-row">
                <input class="sub-input" type="text" maxlength="40" value="${esc(sub.name)}" data-sub-name="${i}:${si}" placeholder="Ej. Renta, luz...">
                <input class="sub-input sub-amount" type="number" min="0" step="50" value="${Number(sub.amount) || 0}" data-sub-amount="${i}:${si}" aria-label="Monto mensual">
                <span class="sub-weekly" title="Ahorro semanal necesario para cubrir este gasto">${money(weekly)} / sem</span>
                <button type="button" class="btn-remove" data-sub-del="${i}:${si}" title="Quitar apartado">×</button>
              </div>`;
            })
            .join('')}
          <div class="subitems-foot">
            <button type="button" class="btn-text" data-sub-add="${i}">+ Añadir apartado</button>
            <span class="sub-sum-note">Total apartados: ${money(subSum)} (${money(subSum / 4)}/sem)</span>
          </div>
        </div>`
        : '';

      return `
        <div class="cat-card" data-cat-index="${i}">
          <div class="cat-top">
            <div class="cat-name-wrap">
              <i class="cat-dot" style="background:${color}"></i>
              <input class="cat-name-input" type="text" maxlength="40" value="${esc(row.name)}" data-cat-name="${i}" aria-label="Nombre de categoría">
            </div>
            <div class="pct-wrap">
              <input class="pct-input" type="number" min="0" max="100" step="0.5" value="${row.pct}" data-cat-pct="${i}" aria-label="Porcentaje">
              <span class="pct-suffix">%</span>
            </div>
            <div class="cat-budget">${money(catBudget)} / mes</div>
            <button type="button" class="btn-remove" data-cat-del="${i}" title="Eliminar categoría" ${canDelete ? '' : 'disabled'}>×</button>
          </div>

          <input class="pct-slider" type="range" min="0" max="100" step="0.5" value="${Math.min(100, row.pct)}" data-cat-slider="${i}" style="--thumb-color:${color}">

          <div class="cat-meta-bar">
            <div class="cat-spent-info">
              <span class="cat-spent">Gastado: ${money(catSpent)}</span>
              <span class="cat-avail ${catAvail < 0 ? 'is-over' : 'is-ok'}">Disponible: ${money(catAvail)}</span>
            </div>
            <button type="button" class="btn-toggle-sub" data-toggle-sub="${i}">
              ${row.expanded ? 'Ocultar apartados ▲' : `Apartados (${(row.subitems || []).length}) ▼`}
            </button>
          </div>
          ${subitemsHtml}
        </div>`;
    })
    .join('');
}

function syncBudgetControls() {
  const isBiz = state.mode === 'business';
  const bucket = getBucket();

  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === state.mode));
  $('#sizeField').classList.toggle('hidden', !isBiz);
  $('#industryField').classList.toggle('hidden', !isBiz);
  $('#configTitle').textContent = isBiz ? 'Presupuesto empresarial' : 'Presupuesto personal';
  $('#configSub').textContent = isBiz
    ? 'Organiza tus áreas operativas, apartados semanales y gastos del negocio.'
    : 'Distribuye tu ingreso, define apartados y calcula tu meta semanal.';
  $('#incomeLabel').textContent = isBiz ? 'Ingresos mensuales estimados (MXN)' : 'Ingreso mensual neto (MXN)';

  $('#income').value = String(bucket.income);
  $('#profile').value = bucket.profile;
  if (isBiz) {
    $('#size').value = state.business.size;
    $('#industry').value = state.business.industry;
  }
}

function syncFinanceChatAccess() {
  const allowed = Boolean(state.loggedIn && state.mode === 'personal' && state.subscription.planId === 'p_pro');
  $('#financeChat').classList.toggle('hidden', !allowed);
  if (!allowed) {
    $('#chatPanel').classList.add('hidden');
    $('#chatToggleBtn').setAttribute('aria-expanded', 'false');
  }
}

function renderApp() {
  syncFinanceChatAccess();
  $('#userNameChip').textContent = state.user.name;
  renderSubscriptionEffects();
  syncBudgetControls();
  renderCategoriesList();
  updateSummaryAndVisuals();
  if (state.appTab === 'expenses') renderExpensesTab();
  if (state.appTab === 'plans') renderAppPlans();
}

/* ==================== GASTOS REALIZADOS ==================== */
function populateExpenseSubitems() {
  const catId = $('#expCategory').value;
  const cat = getBucket().rows.find((r) => r.id === catId);
  const subs = cat?.subitems || [];
  $('#expSubitem').innerHTML = `<option value="">General</option>${subs.map((s) => `<option value="${esc(s.name)}">${esc(s.name)}</option>`).join('')}`;
}

function renderExpensesTab() {
  const bucket = getBucket();
  $('#expDate').value = $('#expDate').value || todayISO();

  $('#expCategory').innerHTML = bucket.rows.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('');
  populateExpenseSubitems();

  const prevFilter = $('#expFilterCat').value || 'all';
  $('#expFilterCat').innerHTML = `<option value="all">Todas las categorías</option>${bucket.rows.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}`;
  $('#expFilterCat').value = prevFilter;

  const filter = $('#expFilterCat').value;
  const filtered = bucket.expenses.filter((e) => filter === 'all' || e.catId === filter);
  const totalFiltered = filtered.reduce((s, e) => s + (Number(e.amount) || 0), 0);

  $('#expCountText').textContent = `${filtered.length} gasto${filtered.length === 1 ? '' : 's'} · Total ${money(totalFiltered)}`;

  if (filtered.length === 0) {
    $('#expensesList').innerHTML = `<div class="empty-state">Aún no hay gastos registrados en esta vista.</div>`;
    return;
  }

  $('#expensesList').innerHTML = filtered
    .slice()
    .reverse()
    .map((e) => {
      const cat = bucket.rows.find((r) => r.id === e.catId);
      const label = cat ? cat.name : 'Categoría';
      const subLabel = e.subName ? ` · ${e.subName}` : '';
      return `
        <div class="expense-item">
          <div class="expense-info">
            <b>${esc(e.desc)}</b>
            <small>${esc(label)}${esc(subLabel)} · ${esc(e.date)}</small>
          </div>
          <div class="expense-right">
            <span class="expense-amount">-${money(e.amount)}</span>
            <button type="button" class="btn-remove" data-exp-del="${e.id}" title="Eliminar gasto">×</button>
          </div>
        </div>`;
    })
    .join('');
}


function showCheckout(planId, billing) {
  const plan = ALL_PLANS.find((item) => item.id === planId);
  if (!plan || !$('#checkoutModal')) return;
  pendingCheckout = { planId, billing };
  $('#checkoutPlanLabel').textContent = plan.name + ' · ' + money(billing === 'annual' ? plan.annual : plan.monthly) + ' / mes';
  $('#checkoutError').textContent = '';
  $('#checkoutModal').classList.remove('hidden');
  $('#cardName').focus();
}

function isFinanceRelated(text) {
  const normalize = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const normalized = normalize(text);
  return ["economía","económico","finanzas","financiero","dinero","ahorro","ahorrar","presupuesto","presupuestos","gasto","gastos","gastar","ingreso","ingresos","sueldo","salario","deuda","deudas","crédito","interés","intereses","inversión","invertir","pagos","costo","costos","precio","banca","banco","efectivo","flujo de caja","rentabilidad","negocio","utilidad","consumo","impuestos","renta","opciones","administrar","administración"].some((word) => normalized.includes(normalize(word)));
}

function appendChatMessage(role, text, pending = false) {
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble ' + role + (pending ? ' pending' : '');
  bubble.textContent = text;
  $('#chatMessages').appendChild(bubble);
  $('#chatMessages').scrollTop = $('#chatMessages').scrollHeight;
  return bubble;
}

function chatBudgetContext() {
  if (!state.loggedIn) return null;
  const bucket = getBucket();
  return {
    tipo: state.mode === 'personal' ? 'personal' : 'negocio',
    ingresoMensualMXN: Number(bucket.income) || 0,
    categorias: (bucket.rows || []).map((row) => ({ nombre: row.name, porcentaje: row.pct, presupuestoMXN: (Number(bucket.income) || 0) * (Number(row.pct) || 0) / 100 })),
    gastosRegistradosMXN: (bucket.expenses || []).reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0),
    gastosPorCategoria: (bucket.rows || []).map((row) => ({ nombre: row.name, gastadoMXN: (bucket.expenses || []).filter((expense) => expense.catId === row.id).reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0) }))
  };
}

$('#chatToggleBtn').addEventListener('click', () => {
  if (!(state.loggedIn && state.mode === 'personal' && state.subscription.planId === 'p_pro')) return;
  const open = $('#chatPanel').classList.contains('hidden');
  $('#chatPanel').classList.toggle('hidden', !open);
  $('#chatToggleBtn').setAttribute('aria-expanded', String(open));
  if (open) $('#chatInput').focus();
});
$('#chatCloseBtn').addEventListener('click', () => {
  $('#chatPanel').classList.add('hidden');
  $('#chatToggleBtn').setAttribute('aria-expanded', 'false');
});
$('#chatForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const message = $('#chatInput').value.trim();
  if (!message) return;
  appendChatMessage('user', message);
  $('#chatInput').value = '';
  if (!isFinanceRelated(message)) {
    appendChatMessage('assistant', 'Puedo ayudarte solo con economía y manejo del dinero. Prueba con una pregunta sobre ahorro, presupuesto, ingresos, gastos, deudas, costos u opciones financieras.');
    return;
  }
  chatHistory.push({ role: 'user', content: message });
  $('#chatSendBtn').disabled = true;
  const waiting = appendChatMessage('assistant', 'Estoy preparando una respuesta…', true);
  try {
    const result = await apiRequest('/chat', { message, history: chatHistory.slice(-8, -1), context: chatBudgetContext() });
    waiting.remove();
    appendChatMessage('assistant', result.answer);
    chatHistory.push({ role: 'assistant', content: result.answer });
  } catch (error) {
    waiting.remove();
    appendChatMessage('assistant', error.message);
  } finally { $('#chatSendBtn').disabled = false; $('#chatInput').focus(); }
});

$('#closeCheckoutBtn').addEventListener('click', () => { $('#checkoutForm').reset(); $('#checkoutModal').classList.add('hidden'); });
$('#checkoutModal').addEventListener('click', (event) => {
  if (event.target === $('#checkoutModal')) { $('#checkoutForm').reset(); $('#checkoutModal').classList.add('hidden'); }
});
$('#cardNumber').addEventListener('input', (event) => {
  const digits = event.target.value.replace(/\D/g, '').slice(0, 19);
  event.target.value = digits.replace(/(.{4})/g, '$1 ').trim();
});
$('#cardExpiry').addEventListener('input', (event) => {
  const digits = event.target.value.replace(/\D/g, '').slice(0, 4);
  event.target.value = digits.length > 2 ? digits.slice(0, 2) + '/' + digits.slice(2) : digits;
});
$('#cardCvc').addEventListener('input', (event) => { event.target.value = event.target.value.replace(/\D/g, '').slice(0, 4); });
$('#checkoutForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!pendingCheckout) return;
  const submit = $('#checkoutForm').querySelector('[type="submit"]');
  submit.disabled = true;
  $('#checkoutError').textContent = '';
  try {
    const result = await apiRequest('/subscription/demo-checkout', pendingCheckout);
    state.subscription = { planId: result.user.planId, billing: result.user.billing };
    state.mode = result.user.mode || state.mode;
    state.appPlanType = state.mode;
    saveState();
    $('#checkoutForm').reset();
    $('#checkoutModal').classList.add('hidden');
    pendingCheckout = null;
    showScreen('app');
    showToast('Plan actualizado en modo demostración. No se realizó ningún cargo.');
  } catch (error) {
    $('#checkoutError').textContent = error.message;
  } finally { submit.disabled = false; }
});

/* ==================== EVENTOS ==================== */
// Landing & Auth navegación
$('#goLoginBtn').addEventListener('click', () => {
  switchAuthTab('login');
  showScreen('auth');
});

$('#goRegisterBtn').addEventListener('click', () => {
  switchAuthTab('register');
  updateRegisterPlanOptions();
  showScreen('auth');
});

$('#heroStartBtn').addEventListener('click', () => {
  switchAuthTab('register');
  updateRegisterPlanOptions();
  showScreen('auth');
});

$('#backToLandingBtn').addEventListener('click', () => showScreen('landing'));

document.querySelectorAll('[data-auth-tab]').forEach((b) => {
  b.addEventListener('click', () => {
    switchAuthTab(b.dataset.authTab);
    if (b.dataset.authTab === 'register') updateRegisterPlanOptions();
  });
});

document.querySelectorAll('[data-reg-mode]').forEach((b) => {
  b.addEventListener('click', () => {
    regMode = b.dataset.regMode;
    document.querySelectorAll('[data-reg-mode]').forEach((x) => x.classList.toggle('active', x === b));
    $('#regBizFields').classList.toggle('hidden', regMode !== 'business');
    updateRegisterPlanOptions();
  });
});

$('#regBizSize').addEventListener('change', updateRegisterPlanOptions);

$('#demoFillBtn').addEventListener('click', () => switchAuthTab('register'));

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const u = $('#loginUser').value.trim();
  const p = $('#loginPass').value;
  try {
    const result = await apiRequest('/auth/login', { name: u, password: p });
    localStorage.setItem(TOKEN_KEY, result.token);
    state = loadState(STORAGE_KEY + '_' + result.user.id);
    state.loggedIn = true; state.user = { name: result.user.name, id: result.user.id };
    state.mode = result.user.mode || state.mode || 'personal'; state.appPlanType = state.mode;
    state.subscription = { planId: result.user.planId || 'p_free', billing: result.user.billing || 'monthly' };
    saveState(); showScreen('app');
  } catch (error) { $('#loginError').textContent = error.message; }
});

$('#registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('#regName').value.trim();
  const pass = $('#regPass').value;
  if (!name || pass.length < 8) {
    $('#regError').textContent = 'Ingresa un nombre y una contraseña de al menos 8 caracteres.';
    return;
  }

  const planId = $('#regPlanTier').value;
  const billing = $('#regBilling').value;
  const selectedPlanId = planId;
  const needsCheckout = (ALL_PLANS.find((item) => item.id === selectedPlanId)?.monthly || 0) > 0;
  try {
    const result = await apiRequest('/auth/register', { name, password: pass, mode: regMode, planId: needsCheckout ? 'p_free' : selectedPlanId, billing });
    localStorage.setItem(TOKEN_KEY, result.token);
    state = createInitialState();
    state.loggedIn = true; state.user = { name: result.user.name, id: result.user.id };
    state.mode = regMode; state.appPlanType = regMode; state.appBilling = billing;
    state.subscription = { planId: result.user.planId, billing: result.user.billing };
    if (regMode === 'business') { const size = $('#regBizSize').value; state.business.size = size; state.business.industry = $('#regBizIndustry').value; state.business.rows = buildDefaultCategories(size); }
    saveState(); showScreen('app');
    if (needsCheckout) showCheckout(selectedPlanId, billing); else showToast('Cuenta creada y guardada en la base de datos');
  } catch (error) { $('#regError').textContent = error.message; }
});

$('#logoutBtn').addEventListener('click', () => {
  localStorage.removeItem(TOKEN_KEY);
  state.loggedIn = false;
  saveState();
  showScreen('landing');
});

// Tema
$('#landingThemeBtn').addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));
$('#appThemeBtn').addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));

// Planes Landing
document.querySelectorAll('[data-landing-ptype]').forEach((b) => {
  b.addEventListener('click', () => {
    state.landingPlanType = b.dataset.landingPtype;
    renderLandingPlans();
  });
});

document.querySelectorAll('[data-landing-billing]').forEach((b) => {
  b.addEventListener('click', () => {
    state.landingBilling = b.dataset.landingBilling;
    renderLandingPlans();
  });
});

$('#landingPlansGrid').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-choose-plan]');
  if (!btn) return;
  regMode = btn.dataset.planType;
  switchAuthTab('register');
  document.querySelectorAll('[data-reg-mode]').forEach((x) => x.classList.toggle('active', x.dataset.regMode === regMode));
  $('#regBizFields').classList.toggle('hidden', regMode !== 'business');
  updateRegisterPlanOptions();
  $('#regPlanTier').value = btn.dataset.choosePlan;
  $('#regBilling').value = state.landingBilling;
  showScreen('auth');
});

// Tabs de la app
document.querySelectorAll('[data-app-tab]').forEach((b) => {
  b.addEventListener('click', () => switchAppTab(b.dataset.appTab));
});

$('#currentPlanBadge').addEventListener('click', () => switchAppTab('plans'));
$('#removeAdsBtn').addEventListener('click', () => switchAppTab('plans'));
$('#upgradeToProBtn').addEventListener('click', () => {
  state.appPlanType = state.mode;
  switchAppTab('plans');
});

// Planes dentro de la app
document.querySelectorAll('[data-app-ptype]').forEach((b) => {
  b.addEventListener('click', () => {
    state.appPlanType = b.dataset.appPtype;
    renderAppPlans();
  });
});

document.querySelectorAll('[data-app-billing]').forEach((b) => {
  b.addEventListener('click', () => {
    state.appBilling = b.dataset.appBilling;
    renderAppPlans();
  });
});

$('#appPlansGrid').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-choose-plan]');
  if (!btn) return;
  const planId = btn.dataset.choosePlan;
  const plan = ALL_PLANS.find((item) => item.id === planId);
  if (!plan || planId === state.subscription.planId) return;
  if ((plan.monthly || 0) > 0) { showCheckout(planId, state.appBilling); return; }
  try {
    const result = await apiRequest('/subscription/demo-checkout', { planId, billing: state.appBilling });
    state.subscription = { planId: result.user.planId, billing: result.user.billing };
    state.mode = result.user.mode || state.mode;
    state.appPlanType = state.mode;
    saveState(); renderApp(); showToast('Plan gratuito seleccionado.');
  } catch (error) { showToast(error.message); }
});

// Controles de presupuesto
document.querySelectorAll('[data-mode]').forEach((b) => {
  b.addEventListener('click', () => {
    state.mode = b.dataset.mode;
    saveState();
    renderApp();
  });
});

$('#income').addEventListener('input', (e) => {
  getBucket().income = Math.max(0, Number(e.target.value) || 0);
  saveState();
  updateSummaryAndVisuals();
});

$('#profile').addEventListener('change', (e) => {
  const prof = e.target.value;
  const bucket = getBucket();
  bucket.profile = prof;
  if (prof !== 'custom') {
    const key = state.mode === 'personal' ? 'personal' : state.business.size;
    const pcts = PROFILE_PCTS[key][prof] || [];
    bucket.rows.forEach((r, i) => {
      if (pcts[i] !== undefined) r.pct = pcts[i];
    });
    renderCategoriesList();
  }
  saveState();
  updateSummaryAndVisuals();
});

$('#size').addEventListener('change', (e) => {
  state.business.size = e.target.value;
  state.business.profile = 'balanced';
  state.business.rows = buildDefaultCategories(e.target.value);
  saveState();
  renderApp();
});

$('#industry').addEventListener('change', (e) => {
  state.business.industry = e.target.value;
  saveState();
  updateSummaryAndVisuals();
});

// Categorías y apartados
$('#allocations').addEventListener('input', (e) => {
  const bucket = getBucket();

  if (e.target.matches('[data-cat-pct]') || e.target.matches('[data-cat-slider]')) {
    const idx = Number(e.target.dataset.catPct ?? e.target.dataset.catSlider);
    bucket.rows[idx].pct = Math.max(0, Number(e.target.value) || 0);
    bucket.profile = 'custom';
    $('#profile').value = 'custom';
    saveState();
    updateSummaryAndVisuals();
    return;
  }

  if (e.target.matches('[data-cat-name]')) {
    const idx = Number(e.target.dataset.catName);
    bucket.rows[idx].name = e.target.value;
    saveState();
    updateSummaryAndVisuals();
    return;
  }

  if (e.target.matches('[data-sub-name]')) {
    const [ci, si] = e.target.dataset.subName.split(':').map(Number);
    bucket.rows[ci].subitems[si].name = e.target.value;
    saveState();
    return;
  }

  if (e.target.matches('[data-sub-amount]')) {
    const [ci, si] = e.target.dataset.subAmount.split(':').map(Number);
    const val = Math.max(0, Number(e.target.value) || 0);
    bucket.rows[ci].subitems[si].amount = val;
    saveState();
    const rowEl = e.target.closest('.subitem-row');
    if (rowEl) rowEl.querySelector('.sub-weekly').textContent = `${money(val / 4)} / sem`;
    const box = e.target.closest('.subitems-box');
    if (box) {
      const sum = bucket.rows[ci].subitems.reduce((s, x) => s + (Number(x.amount) || 0), 0);
      box.querySelector('.sub-sum-note').textContent = `Total apartados: ${money(sum)} (${money(sum / 4)}/sem)`;
    }
  }
});

$('#allocations').addEventListener('click', (e) => {
  const bucket = getBucket();

  const toggleBtn = e.target.closest('[data-toggle-sub]');
  if (toggleBtn) {
    const i = Number(toggleBtn.dataset.toggleSub);
    bucket.rows[i].expanded = !bucket.rows[i].expanded;
    saveState();
    renderCategoriesList();
    return;
  }

  const addSubBtn = e.target.closest('[data-sub-add]');
  if (addSubBtn) {
    const i = Number(addSubBtn.dataset.subAdd);
    bucket.rows[i].subitems = bucket.rows[i].subitems || [];
    bucket.rows[i].subitems.push({ name: 'Nuevo apartado', amount: 0 });
    bucket.rows[i].expanded = true;
    saveState();
    renderCategoriesList();
    return;
  }

  const delSubBtn = e.target.closest('[data-sub-del]');
  if (delSubBtn) {
    const [ci, si] = delSubBtn.dataset.subDel.split(':').map(Number);
    bucket.rows[ci].subitems.splice(si, 1);
    saveState();
    renderCategoriesList();
    return;
  }

  const delCatBtn = e.target.closest('[data-cat-del]');
  if (delCatBtn && bucket.rows.length > 1) {
    const i = Number(delCatBtn.dataset.catDel);
    bucket.rows.splice(i, 1);
    bucket.profile = 'custom';
    saveState();
    renderApp();
  }
});

$('#addCategoryBtn').addEventListener('click', () => {
  const bucket = getBucket();
  bucket.rows.push({
    id: `c_${Date.now()}`,
    name: 'Nueva categoría',
    pct: 0,
    expanded: true,
    subitems: []
  });
  bucket.profile = 'custom';
  saveState();
  renderApp();
});

$('#autoBalanceBtn').addEventListener('click', () => {
  const bucket = getBucket();
  const rows = bucket.rows;
  const total = rows.reduce((s, r) => s + Math.max(0, Number(r.pct) || 0), 0);

  if (total <= 0) {
    const even = Math.floor((100 / rows.length) * 10) / 10;
    rows.forEach((r) => (r.pct = even));
  } else {
    rows.forEach((r) => {
      r.pct = Math.round(((Math.max(0, Number(r.pct) || 0) / total) * 100) * 10) / 10;
    });
  }
  const newTotal = rows.reduce((s, r) => s + r.pct, 0);
  const res = Math.round((100 - newTotal) * 10) / 10;
  if (Math.abs(res) > 0 && rows.length > 0) {
    rows[0].pct = Math.max(0, Math.round((rows[0].pct + res) * 10) / 10);
  }
  bucket.profile = 'custom';
  saveState();
  renderApp();
  showToast('Categorías cuadradas al 100%');
});

$('#resetProfileBtn').addEventListener('click', () => {
  const bucket = getBucket();
  const key = state.mode === 'personal' ? 'personal' : state.business.size;
  bucket.profile = 'balanced';
  bucket.rows = buildDefaultCategories(key);
  saveState();
  renderApp();
});

// Copiar y PDF
$('#copySummaryBtn').addEventListener('click', async () => {
  const bucket = getBucket();
  const income = Math.max(0, Number(bucket.income) || 0);
  const lines = [
    `BALANCEA · ${state.mode === 'personal' ? 'Personal' : 'Empresa'}`,
    `Ingreso mensual: ${money(income)}`,
    '---',
    ...bucket.rows.map((r) => `• ${r.name}: ${r.pct}% (${money((income * r.pct) / 100)})`)
  ];
  try {
    await navigator.clipboard.writeText(lines.join('\n'));
    showToast('Resumen copiado');
  } catch {
    showToast('No se pudo copiar');
  }
});

$('#printBtn').addEventListener('click', () => window.print());

// Gastos realizados
$('#expCategory').addEventListener('change', populateExpenseSubitems);
$('#expFilterCat').addEventListener('change', renderExpensesTab);

$('#expenseForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const desc = $('#expDesc').value.trim();
  const amount = Number($('#expAmount').value);
  const catId = $('#expCategory').value;
  const subName = $('#expSubitem').value;
  const date = $('#expDate').value || todayISO();

  if (!desc || !amount || amount <= 0) {
    $('#expError').textContent = 'Ingresa un concepto y un monto mayor a 0.';
    return;
  }

  $('#expError').textContent = '';
  getBucket().expenses.push({
    id: `exp_${Date.now()}`,
    desc,
    amount,
    catId,
    subName,
    date
  });

  $('#expDesc').value = '';
  $('#expAmount').value = '';
  saveState();
  renderExpensesTab();
  updateSummaryAndVisuals();
  showToast('Gasto registrado y descontado del disponible');
});

$('#expensesList').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-exp-del]');
  if (!btn) return;
  const bucket = getBucket();
  bucket.expenses = bucket.expenses.filter((x) => x.id !== btn.dataset.expDel);
  saveState();
  renderExpensesTab();
  updateSummaryAndVisuals();
  showToast('Gasto eliminado');
});

// Inicialización
applyTheme(state.theme);
showScreen(state.loggedIn ? 'app' : 'landing');

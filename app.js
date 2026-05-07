/* Portal MVP (no API): localStorage + hash router */
(() => {
  const STORAGE_KEY = "uo_portal_v1";
  const DEMO_KEY = "uo_portal_v1_demo_seeded";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

  const pad2 = (n) => String(n).padStart(2, "0");
  const toISODate = (d) =>
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const addDays = (iso, days) => {
    const d = new Date(iso + "T00:00:00");
    d.setDate(d.getDate() + days);
    return toISODate(d);
  };
  const todayISO = () => toISODate(new Date());
  const daysDiff = (fromISO, toISO) => {
    const a = new Date(fromISO + "T00:00:00");
    const b = new Date(toISO + "T00:00:00");
    return Math.floor((b.getTime() - a.getTime()) / 86400000);
  };

  const escapeHtml = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");

  const REQUEST_STATUSES = [
    "draft",
    "internal_approval",
    "submitted",
    "financial_check",
    "uo_head",
    "in_execution",
    "done",
    "rejected",
    "needs_fix",
  ];

  const REQUEST_STATUS_LABEL = {
    draft: "черновик",
    internal_approval: "на согласовании (внутри учреждения)",
    submitted: "в УО (принято в работу)",
    financial_check: "финансовая проверка",
    uo_head: "на начальнике УО",
    in_execution: "на исполнении",
    done: "исполнен",
    rejected: "отклонён",
    needs_fix: "на доработке",
  };

  const REPORT_STATUSES = ["draft", "submitted", "accepted", "needs_fix", "rejected"];
  const REPORT_STATUS_LABEL = {
    draft: "черновик",
    submitted: "отправлен в УО",
    accepted: "принят",
    needs_fix: "на доработке",
    rejected: "отклонён",
  };

  // Extracted from Управление Образования.docx (Таблица 10 + иерархия законов)
  const REQUEST_TYPES = [
    {
      code: "FOT",
      docCode: "ФОТ",
      name: "Финансирование заработной платы",
      dept: "Бухгалтерско-экономический",
      basis: "ТК РФ, Закон КО №479-ОЗ, локальные акты школы",
      rules: { requires: [], hint: "Автопроверка: обслуживает ли учреждение бухгалтерия УО." },
    },
    {
      code: "UCH-RASX",
      docCode: "УЧ-РАСХ",
      name: "Учебные расходы (учебники, картриджи, мебель и др.)",
      dept: "Сопровождение образовательной деятельности",
      basis: "44-ФЗ, ФГОС, СанПиН 2.4.3648-20",
      rules: { requires: [], hint: "Если закупка — укажите ссылку на карточку закупки в ЕИС." },
    },
    {
      code: "MED-KAB",
      docCode: "МЕД-КАБ",
      name: "Оборудование медицинского кабинета",
      dept: "Бухгалтерско-экономический + Инфраструктура",
      basis: "Приказы Минздрава, СанПиН, Закон КО №479-ОЗ",
      rules: { requires: [], hint: "Приложите спецификацию/обоснование потребности." },
    },
    {
      code: "AVAR",
      docCode: "АВАР",
      name: "Аварийные работы (срочное устранение)",
      dept: "Управление инфраструктурой",
      basis: "Бюджетный кодекс, регламенты ЧС, муниципальные программы",
      rules: { requires: ["photos"], hint: "Обязательна фотофиксация дефектов." },
    },
    {
      code: "PB-KB",
      docCode: "ПБ-КБ",
      name: "Пожарная и комплексная безопасность",
      dept: "Управление инфраструктурой",
      basis: "ФЗ-123, СП 4.13130, СанПиН",
      rules: { requires: ["docs"], hint: "Приложите акт/предписание (если есть)." },
    },
    {
      code: "REM-MB",
      docCode: "РЕМ-МБ",
      name: "Ремонт за счёт местного бюджета",
      dept: "Управление инфраструктурой",
      basis: "Муниципальные программы, сметные нормативы",
      rules: { requires: ["estimate", "photos"], hint: "Обязательна смета + фото дефектов." },
    },
    {
      code: "REM-OBL",
      docCode: "РЕМ-ОБЛ",
      name: "Ремонт за счёт областного бюджета (модернизация)",
      dept: "Управление инфраструктурой",
      basis: "Законы КО №163-ОЗ, №428-ОЗ, госпрограммы",
      rules: { requires: ["estimate", "photos"], hint: "Обязательна смета + фото дефектов." },
    },
    {
      code: "PIT-LGOTA",
      docCode: "ПИТ-ЛЬГОТА",
      name: "Питание льготных категорий",
      dept: "Общее и доп. образование",
      basis: "Закон КО №479-ОЗ, СанПиН 2.4.3648-20",
      rules: { requires: ["category"], hint: "Выберите категорию льготы (многодетные, малоимущие, СВО и др.)." },
    },
    {
      code: "LAGER-PIT",
      docCode: "ЛАГЕРЬ-ПИТ",
      name: "Питание в летний период",
      dept: "Общее и доп. образование",
      basis: "Соглашения по отдыху и оздоровлению, областные программы",
      rules: { requires: [], hint: "Укажите смену/период и количество детей." },
    },
    {
      code: "RAZOVYI",
      docCode: "РАЗОВЫЙ",
      name: "Разовые запросы",
      dept: "По резолюции начальника УО",
      basis: "Уставы, локальные акты",
      rules: { requires: [], hint: "Опишите содержание, сроки и обоснование." },
    },
    {
      code: "OTCHET",
      docCode: "ОТЧЕТ",
      name: "Плановая и внеплановая отчётность",
      dept: "Все отделы (по профилю)",
      basis: "Приказы Минобрнауки, формы ОО, региональные требования",
      rules: { requires: [], hint: "Используйте модуль «Отчётность» для сдачи форм." },
    },
    {
      code: "PROVERKA",
      docCode: "ПРОВЕРКА",
      name: "Документы в рамках контрольных мероприятий",
      dept: "Бухгалтерско-экономический (координация)",
      basis: "Бюджетный кодекс, законы о КСП, регламенты проверок",
      rules: { requires: ["docs"], hint: "Приложите требуемые первичные документы." },
    },
  ];

  const NORMATIVE_TREE = [
    {
      level: "Федеральный уровень",
      items: [
        { title: "ФЗ-273 «Об образовании в РФ»", tags: ["ФЗ-273"] },
        { title: "ФЗ-44 «О контрактной системе»", tags: ["ФЗ-44"] },
        { title: "ФГОС (по уровням образования)", tags: ["ФГОС"] },
        { title: "СанПиН 2.4.3648-20", tags: ["СанПиН"] },
        { title: "Трудовой кодекс РФ", tags: ["ТК РФ"] },
      ],
    },
    {
      level: "Региональный уровень (Калужская область)",
      items: [
        { title: "Закон КО №479-ОЗ «Об образовании в Калужской области»", tags: ["479-ОЗ"] },
        { title: "Законы КО №163-ОЗ, №428-ОЗ", tags: ["163-ОЗ"] },
        { title: "Региональные госпрограммы («Модернизация школьных систем»)", tags: ["госпрограммы"] },
      ],
    },
    {
      level: "Муниципальный уровень (г. Киров)",
      items: [
        { title: "Положения Управления образования", tags: ["УО"] },
        { title: "Муниципальные программы и регламенты", tags: ["регламенты"] },
        { title: "Бюджетные ассигнования на год", tags: ["бюджет"] },
        { title: "Соглашения с Управлением финансов", tags: ["соглашения"] },
      ],
    },
    {
      level: "Локальный уровень (подведомства)",
      items: [
        { title: "Устав, Правила внутреннего распорядка", tags: ["локальные"] },
        { title: "Положение об оплате труда, учётная политика", tags: ["локальные"] },
        { title: "Образовательные программы, должностные инструкции", tags: ["локальные"] },
        { title: "Положения об органах управления (педагогический совет и др.)", tags: ["локальные"] },
      ],
    },
  ];

  const REPORT_FORMS = [
    { code: "OO-2", name: "ОО-2" },
    { code: "PITANIE", name: "Питание" },
    { code: "TARIF", name: "Тарификация" },
    { code: "KADRY", name: "Кадры" },
    { code: "BUDGET", name: "Бюджет" },
    { code: "SVOD-SMART", name: "Мониторинг (Свод-Смарт)" },
  ];

  const INTEGRATIONS = [
    { key: "budget_smart", name: "Бюджет-Смарт" },
    { key: "kamin_1c", name: "1С:КАМИН" },
    { key: "eis", name: "ЕИС" },
    { key: "svod_smart", name: "Свод-Смарт" },
  ];

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  function saveState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function seedDemo() {
    const state = loadState();
    if (state) return state;

    const now = todayISO();
    const org = {
      id: "org1",
      name: "МКОУ «Школа №1» (демо)",
      type: "Школа (городская)",
      accounting: "УО",
      director: "Иванов И.И.",
      contacts: { email: "school1@example.ru", phone: "+7 (900) 000-00-00" },
    };

    const users = [
      { id: "u1", role: "director", name: "Иванов И.И." },
      { id: "u2", role: "facilities", name: "Петров П.П." },
      { id: "u3", role: "accountant", name: "Сидорова С.С." },
      { id: "u4", role: "reports", name: "Кузнецова К.К." },
      { id: "u5", role: "sysadmin", name: "Админ А.А." },
      { id: "u6", role: "uo", name: "Сотрудник УО" },
    ];

    const requests = [
      {
        id: uid(),
        number: "REQ-0001",
        type: "REM-MB",
        docCode: "РЕМ-МБ",
        title: "Ремонт кабинета №12",
        createdAt: addDays(now, -12),
        dueAt: addDays(now, -2),
        amount: 240000,
        status: "in_execution",
        dept: "Управление инфраструктурой",
        basis: "Муниципальные программы, сметные нормативы",
        lawRef: "Муниципальная программа ремонта",
        content: "Требуется ремонт: пол/освещение. Приложена смета и фото.",
        attachments: [
          { kind: "estimate", name: "smeta.pdf" },
          { kind: "photos", name: "defects-photos.zip" },
        ],
        internalApprovals: { director: true, accountant: false },
        route: [
          { step: "Школа/сад", at: addDays(now, -12), status: "ok" },
          { step: "УО (отдел по классификатору)", at: addDays(now, -11), status: "ok" },
          { step: "финансовая проверка", at: addDays(now, -10), status: "ok" },
          { step: "начальник УО", at: addDays(now, -9), status: "ok" },
          { step: "исполнение", at: addDays(now, -8), status: "active" },
        ],
        integrations: {
          budget_smart: { status: "лимиты подтверждены", updatedAt: addDays(now, -7) },
          svod_smart: { status: "—", updatedAt: addDays(now, -7) },
          kamin_1c: { status: "—", updatedAt: addDays(now, -7) },
          eis: { status: "—", updatedAt: addDays(now, -7), link: "" },
        },
        history: [
          { at: addDays(now, -12), by: "facilities", action: "создано", to: "draft" },
          { at: addDays(now, -11), by: "director", action: "отправлено в УО", to: "submitted" },
          { at: addDays(now, -10), by: "uo", action: "финансовая проверка", to: "financial_check" },
          { at: addDays(now, -8), by: "uo", action: "в исполнение", to: "in_execution" },
        ],
      },
      {
        id: uid(),
        number: "REQ-0002",
        type: "FOT",
        docCode: "ФОТ",
        title: "Уточнение ФОТ (апрель)",
        createdAt: addDays(now, -6),
        dueAt: addDays(now, 4),
        amount: 180000,
        status: "financial_check",
        dept: "Бухгалтерско-экономический",
        basis: "ТК РФ, Закон КО №479-ОЗ, локальные акты школы",
        lawRef: "ТК РФ / Закон КО №479-ОЗ",
        content: "Просим выделить средства на доплату за замещение.",
        attachments: [{ kind: "docs", name: "tabel.xlsx" }],
        internalApprovals: { director: true, accountant: true },
        route: [
          { step: "Школа/сад", at: addDays(now, -6), status: "ok" },
          { step: "УО (отдел по классификатору)", at: addDays(now, -5), status: "ok" },
          { step: "финансовая проверка", at: addDays(now, -4), status: "active" },
          { step: "начальник УО", at: "", status: "pending" },
          { step: "исполнение", at: "", status: "pending" },
        ],
        integrations: {
          budget_smart: { status: "на рассмотрении", updatedAt: addDays(now, -4) },
          kamin_1c: { status: "справка сформирована", updatedAt: addDays(now, -5) },
          eis: { status: "—", updatedAt: addDays(now, -5), link: "" },
          svod_smart: { status: "—", updatedAt: addDays(now, -5) },
        },
        history: [{ at: addDays(now, -6), by: "accountant", action: "создано", to: "draft" }],
      },
      {
        id: uid(),
        number: "REQ-0003",
        type: "PIT-LGOTA",
        docCode: "ПИТ-ЛЬГОТА",
        title: "Питание льготных категорий (май)",
        createdAt: addDays(now, -20),
        dueAt: addDays(now, -1),
        amount: 52000,
        status: "needs_fix",
        dept: "Общее и доп. образование",
        basis: "Закон КО №479-ОЗ, СанПиН 2.4.3648-20",
        lawRef: "Закон КО №479-ОЗ / СанПиН 2.4.3648-20",
        content: "Категория: многодетные. Просьба согласовать список.",
        attachments: [{ kind: "docs", name: "spisok.pdf" }],
        internalApprovals: { director: true, accountant: true },
        category: "многодетные",
        route: [
          { step: "Школа/сад", at: addDays(now, -20), status: "ok" },
          { step: "УО (отдел по классификатору)", at: addDays(now, -19), status: "ok" },
          { step: "финансовая проверка", at: addDays(now, -18), status: "ok" },
          { step: "начальник УО", at: addDays(now, -17), status: "ok" },
          { step: "исполнение", at: addDays(now, -16), status: "active" },
        ],
        integrations: {
          budget_smart: { status: "нет средств", updatedAt: addDays(now, -16) },
          svod_smart: { status: "—", updatedAt: addDays(now, -16) },
          kamin_1c: { status: "—", updatedAt: addDays(now, -16) },
          eis: { status: "—", updatedAt: addDays(now, -16), link: "" },
        },
        history: [
          { at: addDays(now, -20), by: "accountant", action: "создано", to: "draft" },
          { at: addDays(now, -19), by: "director", action: "отправлено в УО", to: "submitted" },
          { at: addDays(now, -1), by: "uo", action: "нужна доработка", to: "needs_fix" },
        ],
        uoComment: "Нужна детализация по категориям (многодетные/малоимущие/СВО) и подтверждающие документы.",
      },
      {
        id: uid(),
        number: "REQ-0004",
        type: "PB-KB",
        docCode: "ПБ-КБ",
        title: "Пожарная сигнализация: обслуживание",
        createdAt: addDays(now, -4),
        dueAt: addDays(now, 6),
        amount: 69000,
        status: "submitted",
        dept: "Управление инфраструктурой",
        basis: "ФЗ-123, СП 4.13130, СанПиН",
        lawRef: "ФЗ-123 / СП 4.13130",
        content: "Просим согласовать обслуживание и замену датчиков (по предписанию).",
        attachments: [{ kind: "docs", name: "predpisanie.pdf" }],
        internalApprovals: { director: true, accountant: true },
        route: [
          { step: "Школа/сад", at: addDays(now, -4), status: "ok" },
          { step: "УО (отдел по классификатору)", at: addDays(now, -3), status: "active" },
          { step: "финансовая проверка", at: "", status: "pending" },
          { step: "начальник УО", at: "", status: "pending" },
          { step: "исполнение", at: "", status: "pending" },
        ],
        integrations: {
          budget_smart: { status: "на рассмотрении", updatedAt: addDays(now, -3) },
          svod_smart: { status: "—", updatedAt: addDays(now, -3) },
          kamin_1c: { status: "—", updatedAt: addDays(now, -3) },
          eis: { status: "—", updatedAt: addDays(now, -3), link: "" },
        },
        history: [{ at: addDays(now, -4), by: "facilities", action: "создано", to: "draft" }],
      },
      {
        id: uid(),
        number: "REQ-0005",
        type: "PROVERKA",
        docCode: "ПРОВЕРКА",
        title: "Подготовка документов для контрольного мероприятия",
        createdAt: addDays(now, -15),
        dueAt: addDays(now, 1),
        amount: 0,
        status: "uo_head",
        dept: "Бухгалтерско-экономический (координация)",
        basis: "Бюджетный кодекс, законы о КСП, регламенты проверок",
        lawRef: "Регламент проверки / БК РФ",
        content: "Собраны первичные документы по ремонту и питанию. Просим принять пакет.",
        attachments: [{ kind: "docs", name: "primary-docs.zip" }],
        internalApprovals: { director: true, accountant: true },
        route: [
          { step: "Школа/сад", at: addDays(now, -15), status: "ok" },
          { step: "УО (отдел по классификатору)", at: addDays(now, -14), status: "ok" },
          { step: "финансовая проверка", at: addDays(now, -13), status: "ok" },
          { step: "начальник УО", at: addDays(now, -2), status: "active" },
          { step: "исполнение", at: "", status: "pending" },
        ],
        integrations: {
          budget_smart: { status: "—", updatedAt: addDays(now, -2) },
          svod_smart: { status: "—", updatedAt: addDays(now, -2) },
          kamin_1c: { status: "—", updatedAt: addDays(now, -2) },
          eis: { status: "—", updatedAt: addDays(now, -2), link: "" },
        },
        history: [{ at: addDays(now, -15), by: "sysadmin", action: "создано", to: "draft" }],
      },
    ];

    const reports = [
      {
        id: uid(),
        number: "REP-0001",
        form: "OO-2",
        period: "2026-Q1",
        createdAt: addDays(now, -9),
        dueAt: addDays(now, -3),
        status: "accepted",
        summary: "Сдано в срок, принята без замечаний.",
        rows: [
          { indicator: "Количество обучающихся", value: "412", prev: "405" },
          { indicator: "Педагогических ставок", value: "42.5", prev: "41.0" },
        ],
        history: [
          { at: addDays(now, -9), action: "создан", by: "reports" },
          { at: addDays(now, -8), action: "отправлен", by: "director" },
          { at: addDays(now, -6), action: "принят", by: "uo" },
        ],
      },
      {
        id: uid(),
        number: "REP-0002",
        form: "SVOD-SMART",
        period: "2026-04",
        createdAt: addDays(now, -2),
        dueAt: addDays(now, 5),
        status: "submitted",
        summary: "Мониторинг отправлен, ожидает принятия.",
        rows: [{ indicator: "Заполненность", value: "98%", prev: "97%" }],
        history: [
          { at: addDays(now, -2), action: "создан", by: "reports" },
          { at: addDays(now, -1), action: "отправлен", by: "reports" },
        ],
      },
    ];

    const tasks = [
      {
        id: uid(),
        from: "УО",
        title: "Предоставить закрывающие документы по ремонту (КС-2/КС-3)",
        dueAt: addDays(now, 2),
        status: "active",
        relatedRequestId: requests[0].id,
        uploads: [],
        history: [{ at: addDays(now, -1), action: "поручение создано", by: "uo" }],
      },
      {
        id: uid(),
        from: "УО",
        title: "Уточнить список льготников по питанию (май)",
        dueAt: addDays(now, -1),
        status: "overdue",
        relatedRequestId: requests[2].id,
        uploads: [],
        history: [{ at: addDays(now, -1), action: "поручение создано", by: "uo" }],
      },
    ];

    const normativeDocs = [];
    for (const group of NORMATIVE_TREE) {
      for (const it of group.items) {
        normativeDocs.push({
          id: uid(),
          level: group.level,
          title: it.title,
          tags: it.tags,
          updatedAt: addDays(now, -(Math.floor(Math.random() * 140) + 1)),
          text:
            "Демо-текст документа. В реальном внедрении здесь будет ссылка/файл и синхронизация редакций.",
        });
      }
    }

    const notifications = [
      {
        id: uid(),
        at: addDays(now, -1),
        kind: "deadline",
        title: "Срок по поручению близко",
        body: "Предоставьте закрывающие документы по ремонту (КС-2/КС-3) до " + tasks[0].dueAt,
        read: false,
      },
      {
        id: uid(),
        at: addDays(now, -1),
        kind: "request",
        title: "Запрос отправлен на доработку",
        body: "Питание льготных категорий: требуется уточнение списка и подтверждений.",
        read: false,
      },
      {
        id: uid(),
        at: addDays(now, -30),
        kind: "law",
        title: "Новая редакция нормативного документа",
        body: "СанПиН 2.4.3648-20 — проверьте актуальность локальных регламентов.",
        read: true,
      },
    ];

    const demo = {
      org,
      users,
      currentRole: "director",
      requests,
      reports,
      tasks,
      normativeDocs,
      notifications,
      archive: [], // derived
      counters: { request: 5, report: 2 },
      settings: { emailNotifications: true, inAppNotifications: true },
    };
    saveState(demo);
    localStorage.setItem(DEMO_KEY, "1");
    return demo;
  }

  let state = seedDemo();

  function computeArchive(st) {
    const items = [];
    for (const r of st.requests) {
      items.push({
        id: r.id,
        kind: "request",
        number: r.number,
        title: r.title,
        date: r.createdAt,
        status: r.status,
        dept: r.dept,
        type: r.docCode,
      });
    }
    for (const r of st.reports) {
      items.push({
        id: r.id,
        kind: "report",
        number: r.number,
        title: REPORT_FORMS.find((f) => f.code === r.form)?.name ?? r.form,
        date: r.createdAt,
        status: r.status,
        dept: "УО (по профилю)",
        type: "ОТЧЕТ",
      });
    }
    items.sort((a, b) => (a.date < b.date ? 1 : -1));
    return items;
  }

  function setTitle(title, subtitle = "") {
    $("#pageTitle").textContent = title;
    $("#pageSubtitle").textContent = subtitle;
  }

  function updateOrgSubtitle() {
    $("#orgSubtitle").textContent = `${state.org.name} · ${state.org.type}`;
  }

  function updateNavActive(route) {
    $$(".nav__item").forEach((a) => {
      a.classList.toggle("is-active", a.dataset.route === route);
    });
  }

  function updateNotifBadge() {
    const unread = state.notifications.filter((n) => !n.read).length;
    $("#notifBadge").textContent = unread ? String(unread) : "";
  }

  function roleLabel(role) {
    return (
      {
        director: "Директор",
        facilities: "Завхоз",
        accountant: "Бухгалтер",
        reports: "Ответственный за отчёты",
        sysadmin: "Системный администратор",
        uo: "Сотрудник УО",
      }[role] ?? role
    );
  }

  function canAccessAdmin() {
    return state.currentRole === "uo";
  }

  function statusTag(status, map) {
    const label = map[status] ?? status;
    let cls = "tag";
    if (status === "rejected") cls += " tag--danger";
    else if (status === "needs_fix") cls += " tag--warn";
    else if (status === "done" || status === "accepted") cls += " tag--ok";
    else cls += " tag--accent";
    return `<span class="${cls}">${escapeHtml(label)}</span>`;
  }

  function requestTypeByCode(code) {
    return REQUEST_TYPES.find((t) => t.code === code) || REQUEST_TYPES[0];
  }

  function renderDashboard() {
    setTitle("Главная", `Роль: ${roleLabel(state.currentRole)} · Сегодня: ${todayISO()}`);
    updateNavActive("dashboard");

    const overdueReq = state.requests.filter(
      (r) => r.dueAt && r.dueAt < todayISO() && !["done", "rejected"].includes(r.status),
    );
    const myDrafts = state.requests.filter((r) => r.status === "draft");
    const myActive = state.requests.filter((r) => !["done", "rejected"].includes(r.status));
    const tasks = state.tasks;
    const overdueTasks = tasks.filter((t) => t.dueAt < todayISO() && t.status !== "done");

    const upcomingReports = state.reports
      .filter((r) => r.dueAt >= todayISO() && !["accepted", "rejected"].includes(r.status))
      .sort((a, b) => (a.dueAt > b.dueAt ? 1 : -1))
      .slice(0, 5);

    const notif = state.notifications
      .slice()
      .sort((a, b) => (a.at < b.at ? 1 : -1))
      .slice(0, 5);

    const app = $("#app");
    app.innerHTML = `
      <div class="grid grid--4">
        <div class="card kpi">
          <div>
            <div class="kpi__value">${myActive.length}</div>
            <div class="kpi__label">Мои заявки (в работе)</div>
          </div>
          <span class="tag tag--accent">Статусы</span>
        </div>
        <div class="card kpi">
          <div>
            <div class="kpi__value">${myDrafts.length}</div>
            <div class="kpi__label">Черновики</div>
          </div>
          <span class="tag">Черновик</span>
        </div>
        <div class="card kpi">
          <div>
            <div class="kpi__value">${overdueReq.length + overdueTasks.length}</div>
            <div class="kpi__label">Просрочено (красная зона)</div>
          </div>
          <span class="tag tag--danger">Важно</span>
        </div>
        <div class="card kpi">
          <div>
            <div class="kpi__value">${upcomingReports.length}</div>
            <div class="kpi__label">Ближайшая отчётность</div>
          </div>
          <span class="tag tag--warn">Сроки</span>
        </div>
      </div>

      <div style="height:12px"></div>

      <div class="grid grid--2">
        <div class="card">
          <div class="row">
            <div class="card__title">Новые поручения / запросы от УО</div>
            <div class="spacer"></div>
            <a class="button button--ghost" href="#/control">Открыть</a>
          </div>
          <div class="hr"></div>
          ${
            tasks.length
              ? tasks
                  .slice()
                  .sort((a, b) => (a.dueAt > b.dueAt ? 1 : -1))
                  .slice(0, 6)
                  .map((t) => {
                    const overdue = t.dueAt < todayISO();
                    return `
                      <div class="notice">
                        <div class="notice__icon">${overdue ? "⛔" : "⏳"}</div>
                        <div>
                          <div class="notice__title">${escapeHtml(t.title)}</div>
                          <div class="notice__sub">Срок: <span class="mono">${t.dueAt}</span> · ${
                            overdue ? "Просрочено" : "Осталось " + daysDiff(todayISO(), t.dueAt) + " дн."
                          }</div>
                        </div>
                      </div>
                    `;
                  })
                  .join("")
              : `<div class="empty">Поручений нет.</div>`
          }
        </div>

        <div class="card">
          <div class="row">
            <div class="card__title">Уведомления</div>
            <div class="spacer"></div>
            <button class="button button--ghost" data-action="open-notifs" type="button">Открыть</button>
          </div>
          <div class="hr"></div>
          ${
            notif.length
              ? notif
                  .map(
                    (n) => `
                      <div class="notice">
                        <div class="notice__icon">${n.kind === "law" ? "📘" : n.kind === "deadline" ? "⏱" : "✉"}</div>
                        <div>
                          <div class="notice__title">${escapeHtml(n.title)} ${
                            n.read ? "" : `<span class="tag tag--warn">новое</span>`
                          }</div>
                          <div class="notice__sub">${escapeHtml(n.body)}</div>
                        </div>
                      </div>
                    `,
                  )
                  .join("")
              : `<div class="empty">Уведомлений нет.</div>`
          }
        </div>
      </div>

      <div style="height:12px"></div>

      <div class="grid grid--3">
        <div class="card">
          <div class="row">
            <div class="card__title">Мои заявки</div>
            <div class="spacer"></div>
            <a class="button button--ghost" href="#/requests">Открыть</a>
          </div>
          <div class="hr"></div>
          ${renderRequestMiniList(state.requests.slice(0, 6))}
        </div>

        <div class="card">
          <div class="row">
            <div class="card__title">Просроченные запросы / отчёты</div>
            <div class="spacer"></div>
            <span class="tag tag--danger">красная зона</span>
          </div>
          <div class="hr"></div>
          ${
            overdueReq.length || overdueTasks.length
              ? `
                ${overdueReq
                  .slice(0, 4)
                  .map(
                    (r) => `
                    <div class="notice">
                      <div class="notice__icon">⛔</div>
                      <div>
                        <div class="notice__title">
                          <a href="#/requests/${r.id}">${escapeHtml(r.number)} · ${escapeHtml(r.title)}</a>
                        </div>
                        <div class="notice__sub">Срок: <span class="mono">${r.dueAt}</span> · ${statusTag(
                          r.status,
                          REQUEST_STATUS_LABEL,
                        )}</div>
                      </div>
                    </div>`,
                  )
                  .join("")}
                ${overdueTasks
                  .slice(0, 2)
                  .map(
                    (t) => `
                    <div class="notice">
                      <div class="notice__icon">⛔</div>
                      <div>
                        <div class="notice__title">${escapeHtml(t.title)}</div>
                        <div class="notice__sub">Срок: <span class="mono">${t.dueAt}</span></div>
                      </div>
                    </div>`,
                  )
                  .join("")}
              `
              : `<div class="empty">Нет просрочек.</div>`
          }
        </div>

        <div class="card">
          <div class="row">
            <div class="card__title">Календарь отчётности</div>
            <div class="spacer"></div>
            <a class="button button--ghost" href="#/reports">Открыть</a>
          </div>
          <div class="hr"></div>
          ${
            upcomingReports.length
              ? upcomingReports
                  .map((r) => {
                    const form = REPORT_FORMS.find((f) => f.code === r.form)?.name ?? r.form;
                    return `
                    <div class="notice">
                      <div class="notice__icon">📅</div>
                      <div>
                        <div class="notice__title"><a href="#/reports/${r.id}">${escapeHtml(
                          r.number,
                        )} · ${escapeHtml(form)}</a></div>
                        <div class="notice__sub">Плановая дата: <span class="mono">${r.dueAt}</span> · ${statusTag(
                          r.status,
                          REPORT_STATUS_LABEL,
                        )}</div>
                      </div>
                    </div>
                  `;
                  })
                  .join("")
              : `<div class="empty">Нет ближайших отчётов.</div>`
          }
        </div>
      </div>
    `;
  }

  function renderRequestMiniList(list) {
    if (!list.length) return `<div class="empty">Заявок пока нет.</div>`;
    return list
      .slice()
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .map((r) => {
        const overdue = r.dueAt && r.dueAt < todayISO() && !["done", "rejected"].includes(r.status);
        return `
          <div class="notice">
            <div class="notice__icon">${overdue ? "⛔" : "📄"}</div>
            <div>
              <div class="notice__title">
                <a href="#/requests/${r.id}">${escapeHtml(r.number)} · ${escapeHtml(r.docCode)}</a>
              </div>
              <div class="notice__sub">${escapeHtml(r.title)} · ${statusTag(r.status, REQUEST_STATUS_LABEL)}</div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderRequestsList() {
    setTitle("Заявки / запросы", "Создание, отслеживание статусов, вложения, маршрут.");
    updateNavActive("requests");

    const app = $("#app");
    app.innerHTML = `
      <div class="card">
        <div class="row">
          <div class="card__title">Мои заявки</div>
          <div class="spacer"></div>
          <button class="button button--primary" data-action="new-request" type="button">+ Новая заявка</button>
        </div>
        <div class="hr"></div>
        <div class="grid grid--4">
          <div class="field">
            <label class="label" for="fType">Тип</label>
            <select class="select" id="fType">
              <option value="">Все</option>
              ${REQUEST_TYPES.map((t) => `<option value="${t.code}">${escapeHtml(t.docCode)} · ${escapeHtml(t.name)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label class="label" for="fStatus">Статус</label>
            <select class="select" id="fStatus">
              <option value="">Все</option>
              ${REQUEST_STATUSES.map((s) => `<option value="${s}">${escapeHtml(REQUEST_STATUS_LABEL[s] ?? s)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label class="label" for="fDept">Отдел УО</label>
            <input class="input" id="fDept" placeholder="например: инфраструктурой" />
          </div>
          <div class="field">
            <label class="label" for="fQ">Поиск</label>
            <input class="input" id="fQ" placeholder="номер, содержание, основание…" />
          </div>
        </div>
      </div>

      <div style="height:12px"></div>

      <div class="card">
        <div class="row">
          <div class="card__title">Список</div>
          <div class="spacer"></div>
          <button class="button button--ghost" data-action="export-requests" type="button">Выгрузка CSV</button>
        </div>
        <div class="hr"></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Номер</th>
                <th>Тип</th>
                <th>Тема</th>
                <th>Отдел УО</th>
                <th>Создано</th>
                <th>Срок</th>
                <th>Статус</th>
              </tr>
            </thead>
            <tbody id="reqRows"></tbody>
          </table>
        </div>
      </div>
    `;

    const renderRows = () => {
      const type = $("#fType").value;
      const status = $("#fStatus").value;
      const dept = $("#fDept").value.trim().toLowerCase();
      const q = $("#fQ").value.trim().toLowerCase();

      const rows = state.requests.filter((r) => {
        if (type && r.type !== type) return false;
        if (status && r.status !== status) return false;
        if (dept && !String(r.dept ?? "").toLowerCase().includes(dept)) return false;
        if (q) {
          const hay = `${r.number} ${r.title} ${r.content} ${r.basis} ${r.lawRef}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const tbody = $("#reqRows");
      tbody.innerHTML = rows
        .slice()
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .map((r) => {
          const overdue = r.dueAt && r.dueAt < todayISO() && !["done", "rejected"].includes(r.status);
          const dueCell = overdue
            ? `<span class="tag tag--danger">${r.dueAt}</span>`
            : `<span class="mono">${r.dueAt ?? "—"}</span>`;
          return `
            <tr>
              <td class="mono"><a href="#/requests/${r.id}">${escapeHtml(r.number)}</a></td>
              <td>${escapeHtml(r.docCode)}</td>
              <td>${escapeHtml(r.title)}</td>
              <td>${escapeHtml(r.dept ?? "—")}</td>
              <td class="mono">${escapeHtml(r.createdAt ?? "—")}</td>
              <td>${dueCell}</td>
              <td>${statusTag(r.status, REQUEST_STATUS_LABEL)}</td>
            </tr>
          `;
        })
        .join("");

      if (!rows.length) {
        tbody.innerHTML = `<tr><td colspan="7"><div class="empty">По выбранным фильтрам ничего не найдено.</div></td></tr>`;
      }
    };

    ["input", "change"].forEach((ev) => {
      $("#fType").addEventListener(ev, renderRows);
      $("#fStatus").addEventListener(ev, renderRows);
      $("#fDept").addEventListener(ev, renderRows);
      $("#fQ").addEventListener(ev, renderRows);
    });
    renderRows();
  }

  function nextRequestNumber() {
    state.counters.request += 1;
    const n = String(state.counters.request).padStart(4, "0");
    return `REQ-${n}`;
  }
  function nextReportNumber() {
    state.counters.report += 1;
    const n = String(state.counters.report).padStart(4, "0");
    return `REP-${n}`;
  }

  function renderRequestCreate(prefType = "") {
    setTitle("Новая заявка", "Формирование запроса по классификатору (таблица 10).");
    updateNavActive("requests");

    const app = $("#app");
    app.innerHTML = `
      <div class="two-col">
        <div class="card">
          <div class="row">
            <div class="card__title">Форма запроса</div>
            <div class="spacer"></div>
            <a class="button button--ghost" href="#/requests">К списку</a>
          </div>
          <div class="hr"></div>

          <div class="grid grid--2">
            <div class="field">
              <label class="label" for="rType">Тип запроса</label>
              <select class="select" id="rType">
                ${REQUEST_TYPES.map((t) => `<option value="${t.code}" ${t.code === prefType ? "selected" : ""}>${escapeHtml(t.docCode)} · ${escapeHtml(t.name)}</option>`).join("")}
              </select>
              <div class="help">Курирующий отдел определяется автоматически по классификатору.</div>
            </div>
            <div class="field">
              <label class="label" for="rDue">Плановый срок</label>
              <input class="input" id="rDue" type="date" />
              <div class="help">Используется для контроля просрочки и уведомлений.</div>
            </div>
            <div class="field">
              <label class="label" for="rTitle">Тема</label>
              <input class="input" id="rTitle" placeholder="Коротко: что требуется" />
            </div>
            <div class="field">
              <label class="label" for="rAmount">Сумма (если применимо)</label>
              <input class="input" id="rAmount" type="number" min="0" step="1" placeholder="0" />
            </div>
          </div>

          <div style="height:8px"></div>
          <div class="field">
            <label class="label" for="rLawRef">Основание (ссылка на пункт закона / приказа)</label>
            <input class="input" id="rLawRef" placeholder="например: СанПиН 2.4.3648-20, пункт …" />
          </div>

          <div style="height:8px"></div>
          <div class="field">
            <label class="label" for="rContent">Содержание (текст, сроки, детали)</label>
            <textarea class="textarea" id="rContent" placeholder="Опишите запрос: что нужно, почему, сроки, дополнительные условия"></textarea>
          </div>

          <div style="height:8px"></div>
          <div class="grid grid--2">
            <div class="field">
              <label class="label" for="rFiles">Прикрепление файлов</label>
              <input class="input" id="rFiles" type="file" multiple />
              <div class="help">В MVP сохраняем имена файлов (без загрузки на сервер).</div>
            </div>
            <div class="field">
              <label class="label" for="rEis">Ссылка на ЕИС (если закупка)</label>
              <input class="input" id="rEis" placeholder="https://zakupki.gov.ru/..." />
              <div class="help">Актуально для закупок по 44‑ФЗ.</div>
            </div>
          </div>

          <div style="height:8px"></div>
          <div class="grid grid--2">
            <div class="field">
              <label class="label" for="rCategory">Категория льготы (для питания)</label>
              <select class="select" id="rCategory">
                <option value="">—</option>
                <option value="многодетные">многодетные</option>
                <option value="малоимущие">малоимущие</option>
                <option value="СВО">СВО</option>
                <option value="ОВЗ">ОВЗ</option>
                <option value="иное">иное</option>
              </select>
            </div>
            <div class="field">
              <label class="label">Внутреннее согласование</label>
              <div class="row">
                <label class="tag"><input type="checkbox" id="apprDirector" checked /> Подпись директора</label>
                <label class="tag"><input type="checkbox" id="apprAccountant" /> Подпись главбуха</label>
              </div>
              <div class="help">Для отправки в УО рекомендуется собрать подписи.</div>
            </div>
          </div>

          <div class="hr"></div>
          <div class="row">
            <button class="button button--primary" data-action="save-request" type="button">Сохранить</button>
            <button class="button" data-action="submit-request" type="button">Отправить в УО</button>
            <div class="spacer"></div>
            <button class="button button--ghost" data-action="cancel" type="button">Отмена</button>
          </div>
        </div>

        <div class="card">
          <div class="card__title">Маршрут запроса</div>
          <div class="card__sub">Школа/сад → УО (по классификатору) → финпроверка → начальник УО → исполнение</div>
          <div class="hr"></div>
          <div id="routePreview"></div>

          <div class="hr"></div>
          <div class="card__title">Проверки и требования</div>
          <div class="card__sub" id="rulesHint"></div>
          <div style="height:8px"></div>
          <div id="rulesList"></div>

          <div class="hr"></div>
          <div class="card__title">Автозаполнение</div>
          <div class="notice">
            <div class="notice__icon">ℹ</div>
            <div>
              <div class="notice__title">Нормативное основание</div>
              <div class="notice__sub" id="basisPreview"></div>
            </div>
          </div>
          <div style="height:8px"></div>
          <div class="notice">
            <div class="notice__icon">🏛</div>
            <div>
              <div class="notice__title">Курирующий отдел УО</div>
              <div class="notice__sub" id="deptPreview"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    const route = [
      { step: "Школа/сад", status: "active" },
      { step: "УО (отдел по классификатору)", status: "pending" },
      { step: "финансовая проверка", status: "pending" },
      { step: "начальник УО", status: "pending" },
      { step: "исполнение", status: "pending" },
    ];

    const renderSide = () => {
      const t = requestTypeByCode($("#rType").value);
      $("#basisPreview").textContent = t.basis;
      $("#deptPreview").textContent = t.dept;
      $("#rulesHint").textContent = t.rules?.hint ?? "—";

      const reqs = t.rules?.requires ?? [];
      const li = [];
      if (reqs.includes("estimate")) li.push("Смета обязательна");
      if (reqs.includes("photos")) li.push("Фотофиксация дефектов обязательна");
      if (reqs.includes("docs")) li.push("Закрывающие/подтверждающие документы обязательны");
      if (reqs.includes("category")) li.push("Категория льготы обязательна");
      $("#rulesList").innerHTML = li.length
        ? li.map((x) => `<div class="tag tag--warn">⚑ ${escapeHtml(x)}</div>`).join(" ")
        : `<div class="tag tag--ok">Ограничений нет</div>`;

      $("#routePreview").innerHTML = route
        .map((s) => {
          const icon = s.status === "active" ? "🟦" : "⬜";
          return `<div class="notice"><div class="notice__icon">${icon}</div><div><div class="notice__title">${escapeHtml(
            s.step,
          )}</div><div class="notice__sub">${s.status === "active" ? "текущий этап" : "ожидается"}</div></div></div>`;
        })
        .join("");

      // show/hide extra fields
      const needsCat = (t.rules?.requires ?? []).includes("category");
      $("#rCategory").closest(".field").style.display = needsCat ? "" : "none";
    };

    $("#rType").addEventListener("change", renderSide);
    $("#rDue").value = addDays(todayISO(), 7);
    $("#rLawRef").value = requestTypeByCode($("#rType").value).basis;
    renderSide();
  }

  function validateRequestDraft(draft) {
    const errors = [];
    if (!draft.type) errors.push("Тип запроса не выбран.");
    if (!draft.title?.trim()) errors.push("Тема не заполнена.");
    if (!draft.dueAt) errors.push("Плановый срок не указан.");

    const type = requestTypeByCode(draft.type);
    const reqs = type.rules?.requires ?? [];
    const kinds = new Set((draft.attachments ?? []).map((a) => a.kind));

    if (reqs.includes("estimate") && !kinds.has("estimate")) errors.push("Для этого типа требуется смета (вложения).");
    if (reqs.includes("photos") && !kinds.has("photos")) errors.push("Для этого типа требуется фотофиксация (вложения).");
    if (reqs.includes("category") && !draft.category) errors.push("Выберите категорию льготы.");
    return errors;
  }

  function renderRequestDetails(id) {
    const r = state.requests.find((x) => x.id === id);
    if (!r) {
      $("#app").innerHTML = `<div class="card"><div class="empty">Заявка не найдена.</div></div>`;
      return;
    }
    const type = requestTypeByCode(r.type);
    setTitle(`Заявка ${r.number}`, `${type.docCode} · ${type.name}`);
    updateNavActive("requests");

    const overdue = r.dueAt && r.dueAt < todayISO() && !["done", "rejected"].includes(r.status);
    const app = $("#app");
    app.innerHTML = `
      <div class="two-col">
        <div class="card">
          <div class="row">
            <div class="card__title">${escapeHtml(r.title)}</div>
            <div class="spacer"></div>
            <a class="button button--ghost" href="#/requests">К списку</a>
          </div>
          <div class="hr"></div>

          <div class="grid grid--3">
            <div>
              <div class="muted">Тип</div>
              <div><span class="tag">${escapeHtml(type.docCode)}</span></div>
            </div>
            <div>
              <div class="muted">Отдел УО</div>
              <div>${escapeHtml(r.dept ?? type.dept)}</div>
            </div>
            <div>
              <div class="muted">Статус</div>
              <div>${statusTag(r.status, REQUEST_STATUS_LABEL)}</div>
            </div>
          </div>

          <div style="height:8px"></div>
          <div class="grid grid--3">
            <div>
              <div class="muted">Создано</div>
              <div class="mono">${escapeHtml(r.createdAt)}</div>
            </div>
            <div>
              <div class="muted">Срок</div>
              <div>${overdue ? `<span class="tag tag--danger">${r.dueAt}</span>` : `<span class="mono">${r.dueAt}</span>`}</div>
            </div>
            <div>
              <div class="muted">Сумма</div>
              <div>${r.amount ? `${escapeHtml(r.amount)} ₽` : "—"}</div>
            </div>
          </div>

          <div style="height:8px"></div>
          <div class="muted">Основание</div>
          <div>${escapeHtml(r.lawRef ?? type.basis)}</div>

          <div style="height:8px"></div>
          <div class="muted">Содержание</div>
          <div>${escapeHtml(r.content ?? "—")}</div>

          ${
            r.uoComment
              ? `<div style="height:10px"></div>
                 <div class="notice">
                   <div class="notice__icon">📝</div>
                   <div>
                     <div class="notice__title">Комментарий УО</div>
                     <div class="notice__sub">${escapeHtml(r.uoComment)}</div>
                   </div>
                 </div>`
              : ""
          }

          <div class="hr"></div>
          <div class="row">
            <button class="button" data-action="advance-request" data-id="${r.id}" type="button">Сдвинуть статус →</button>
            <button class="button button--ghost" data-action="needs-fix" data-id="${r.id}" type="button">На доработку</button>
            <button class="button button--ghost" data-action="mark-done" data-id="${r.id}" type="button">Исполнен</button>
            <div class="spacer"></div>
            <button class="button button--danger" data-action="delete-request" data-id="${r.id}" type="button">Удалить</button>
          </div>
          <div class="help">В MVP смена статусов выполняется вручную (имитирует интеграцию с центральной ИС).</div>
        </div>

        <div class="card">
          <div class="card__title">Единая карточка (интеграции)</div>
          <div class="card__sub">Пока без API: статусы отображаются как демо.</div>
          <div class="hr"></div>
          <div class="grid grid--2">
            ${INTEGRATIONS.map((it) => {
              const v = r.integrations?.[it.key] ?? { status: "—", updatedAt: "" };
              const link = it.key === "eis" && v.link ? `<div class="help"><a href="${escapeHtml(v.link)}" target="_blank" rel="noreferrer">Открыть карточку</a></div>` : "";
              return `
                <div class="notice">
                  <div class="notice__icon">↔</div>
                  <div>
                    <div class="notice__title">${escapeHtml(it.name)}</div>
                    <div class="notice__sub">${escapeHtml(v.status ?? "—")} ${v.updatedAt ? `· <span class="mono">${escapeHtml(v.updatedAt)}</span>` : ""}</div>
                    ${link}
                  </div>
                </div>
              `;
            }).join("")}
          </div>

          <div class="hr"></div>
          <div class="card__title">Вложения</div>
          <div class="card__sub">Список прикреплённых файлов (имена).</div>
          <div style="height:8px"></div>
          ${
            r.attachments?.length
              ? r.attachments.map((a) => `<div class="tag">${escapeHtml(a.kind)} · ${escapeHtml(a.name)}</div>`).join(" ")
              : `<div class="empty">Вложений нет.</div>`
          }

          <div class="hr"></div>
          <div class="card__title">Маршрут запроса</div>
          <div class="card__sub">Школа/сад → УО → финпроверка → начальник УО → исполнение</div>
          <div style="height:8px"></div>
          ${(r.route ?? []).map((s) => {
            const icon = s.status === "ok" ? "✅" : s.status === "active" ? "🟦" : "⬜";
            const when = s.at ? `· <span class="mono">${escapeHtml(s.at)}</span>` : "";
            return `<div class="notice"><div class="notice__icon">${icon}</div><div><div class="notice__title">${escapeHtml(s.step)}</div><div class="notice__sub">${escapeHtml(s.status)} ${when}</div></div></div>`;
          }).join("")}

          <div class="hr"></div>
          <div class="card__title">История изменений</div>
          <div style="height:8px"></div>
          ${
            r.history?.length
              ? r.history
                  .slice()
                  .sort((a, b) => (a.at < b.at ? 1 : -1))
                  .map((h) => `<div class="notice"><div class="notice__icon">🕘</div><div><div class="notice__title">${escapeHtml(h.action)}</div><div class="notice__sub"><span class="mono">${escapeHtml(h.at)}</span> · ${escapeHtml(h.by)} → ${escapeHtml(h.to ?? "")}</div></div></div>`)
                  .join("")
              : `<div class="empty">История пуста.</div>`
          }
        </div>
      </div>
    `;
  }

  function renderReportsList() {
    setTitle("Отчётность", "Плановые и внеплановые формы. Онлайн-таблица или «загрузка Excel» (демо).");
    updateNavActive("reports");

    const app = $("#app");
    app.innerHTML = `
      <div class="card">
        <div class="row">
          <div class="card__title">Сдача отчётов</div>
          <div class="spacer"></div>
          <button class="button button--primary" data-action="new-report" type="button">+ Новый отчёт</button>
        </div>
        <div class="hr"></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Номер</th>
                <th>Форма</th>
                <th>Период</th>
                <th>Создано</th>
                <th>Плановая дата</th>
                <th>Статус</th>
              </tr>
            </thead>
            <tbody>
              ${
                state.reports
                  .slice()
                  .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
                  .map((r) => {
                    const form = REPORT_FORMS.find((f) => f.code === r.form)?.name ?? r.form;
                    const overdue = r.dueAt && r.dueAt < todayISO() && !["accepted", "rejected"].includes(r.status);
                    return `
                      <tr>
                        <td class="mono"><a href="#/reports/${r.id}">${escapeHtml(r.number)}</a></td>
                        <td>${escapeHtml(form)}</td>
                        <td class="mono">${escapeHtml(r.period)}</td>
                        <td class="mono">${escapeHtml(r.createdAt)}</td>
                        <td>${overdue ? `<span class="tag tag--danger">${escapeHtml(r.dueAt)}</span>` : `<span class="mono">${escapeHtml(r.dueAt)}</span>`}</td>
                        <td>${statusTag(r.status, REPORT_STATUS_LABEL)}</td>
                      </tr>
                    `;
                  })
                  .join("") || `<tr><td colspan="6"><div class="empty">Отчётов пока нет.</div></td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderReportCreate() {
    setTitle("Новый отчёт", "Выбор формы и заполнение данных (демо-таблица).");
    updateNavActive("reports");

    const app = $("#app");
    app.innerHTML = `
      <div class="two-col">
        <div class="card">
          <div class="row">
            <div class="card__title">Форма отчёта</div>
            <div class="spacer"></div>
            <a class="button button--ghost" href="#/reports">К списку</a>
          </div>
          <div class="hr"></div>

          <div class="grid grid--2">
            <div class="field">
              <label class="label" for="repForm">Форма</label>
              <select class="select" id="repForm">
                ${REPORT_FORMS.map((f) => `<option value="${f.code}">${escapeHtml(f.name)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label class="label" for="repPeriod">Период</label>
              <input class="input" id="repPeriod" placeholder="например: 2026-Q2 или 2026-05" />
            </div>
            <div class="field">
              <label class="label" for="repDue">Плановая дата</label>
              <input class="input" id="repDue" type="date" />
            </div>
            <div class="field">
              <label class="label" for="repExcel">Загрузка Excel (демо)</label>
              <input class="input" id="repExcel" type="file" />
              <div class="help">В MVP сохраняем имя файла и показываем «валидацию».</div>
            </div>
          </div>

          <div class="hr"></div>
          <div class="card__title">Онлайн-таблица</div>
          <div class="card__sub">Автосверка с прошлым периодом (демо).</div>
          <div style="height:10px"></div>
          <div class="table-wrap">
            <table style="min-width: 720px">
              <thead>
                <tr>
                  <th>Показатель</th>
                  <th>Текущее</th>
                  <th>Прошлый период</th>
                  <th>Отклонение</th>
                </tr>
              </thead>
              <tbody id="repRows"></tbody>
            </table>
          </div>

          <div class="hr"></div>
          <div class="row">
            <button class="button button--primary" data-action="save-report" type="button">Сохранить</button>
            <button class="button" data-action="submit-report" type="button">Отправить в УО</button>
            <div class="spacer"></div>
            <button class="button button--ghost" data-action="cancel" type="button">Отмена</button>
          </div>
        </div>

        <div class="card">
          <div class="card__title">Подсказки</div>
          <div class="hr"></div>
          <div class="notice">
            <div class="notice__icon">✅</div>
            <div>
              <div class="notice__title">Проверка значений</div>
              <div class="notice__sub">Если отклонение > 20% — подсветим и попросим пояснение (в MVP: визуально).</div>
            </div>
          </div>
          <div style="height:8px"></div>
          <div class="notice">
            <div class="notice__icon">↔</div>
            <div>
              <div class="notice__title">Свод-Смарт / Бюджет-Смарт</div>
              <div class="notice__sub">Сейчас без API: после отправки меняем статус вручную/демо.</div>
            </div>
          </div>
        </div>
      </div>
    `;

    $("#repPeriod").value = `${new Date().getFullYear()}-${pad2(new Date().getMonth() + 1)}`;
    $("#repDue").value = addDays(todayISO(), 10);

    const baseRows = [
      { indicator: "Показатель 1", value: "0", prev: "0" },
      { indicator: "Показатель 2", value: "0", prev: "0" },
      { indicator: "Показатель 3", value: "0", prev: "0" },
    ];

    const renderRows = () => {
      const tbody = $("#repRows");
      tbody.innerHTML = baseRows
        .map((row, idx) => {
          const v = Number(row.value || 0);
          const p = Number(row.prev || 0);
          const diff = p === 0 ? (v === 0 ? 0 : 100) : Math.round(((v - p) / p) * 100);
          const warn = Math.abs(diff) >= 20 && !(p === 0 && v === 0);
          return `
            <tr>
              <td>${escapeHtml(row.indicator)}</td>
              <td><input class="input" data-rep-idx="${idx}" data-rep-field="value" value="${escapeHtml(row.value)}" /></td>
              <td><input class="input" data-rep-idx="${idx}" data-rep-field="prev" value="${escapeHtml(row.prev)}" /></td>
              <td>${warn ? `<span class="tag tag--warn">${diff}%</span>` : `<span class="tag tag--ok">${diff}%</span>`}</td>
            </tr>
          `;
        })
        .join("");
    };

    $("#app").addEventListener("input", (e) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement)) return;
      const idx = el.dataset.repIdx;
      const field = el.dataset.repField;
      if (idx == null || !field) return;
      baseRows[Number(idx)][field] = el.value;
      renderRows();
    });
    renderRows();
  }

  function renderReportDetails(id) {
    const r = state.reports.find((x) => x.id === id);
    if (!r) {
      $("#app").innerHTML = `<div class="card"><div class="empty">Отчёт не найден.</div></div>`;
      return;
    }
    const form = REPORT_FORMS.find((f) => f.code === r.form)?.name ?? r.form;
    setTitle(`Отчёт ${r.number}`, `${form} · период ${r.period}`);
    updateNavActive("reports");

    const overdue = r.dueAt && r.dueAt < todayISO() && !["accepted", "rejected"].includes(r.status);

    $("#app").innerHTML = `
      <div class="two-col">
        <div class="card">
          <div class="row">
            <div class="card__title">${escapeHtml(form)}</div>
            <div class="spacer"></div>
            <a class="button button--ghost" href="#/reports">К списку</a>
          </div>
          <div class="hr"></div>
          <div class="grid grid--3">
            <div><div class="muted">Статус</div><div>${statusTag(r.status, REPORT_STATUS_LABEL)}</div></div>
            <div><div class="muted">Создано</div><div class="mono">${escapeHtml(r.createdAt)}</div></div>
            <div><div class="muted">Плановая дата</div><div>${overdue ? `<span class="tag tag--danger">${escapeHtml(r.dueAt)}</span>` : `<span class="mono">${escapeHtml(r.dueAt)}</span>`}</div></div>
          </div>
          <div style="height:10px"></div>
          <div class="muted">Сводка</div>
          <div>${escapeHtml(r.summary ?? "—")}</div>
          <div class="hr"></div>
          <div class="row">
            <button class="button" data-action="advance-report" data-id="${r.id}" type="button">Сдвинуть статус →</button>
            <button class="button button--ghost" data-action="report-needs-fix" data-id="${r.id}" type="button">На доработку</button>
            <div class="spacer"></div>
            <button class="button button--danger" data-action="delete-report" data-id="${r.id}" type="button">Удалить</button>
          </div>
        </div>
        <div class="card">
          <div class="card__title">Таблица</div>
          <div class="hr"></div>
          <div class="table-wrap">
            <table style="min-width: 720px">
              <thead><tr><th>Показатель</th><th>Текущее</th><th>Прошлый период</th></tr></thead>
              <tbody>
                ${(r.rows ?? [])
                  .map((x) => `<tr><td>${escapeHtml(x.indicator)}</td><td>${escapeHtml(x.value)}</td><td>${escapeHtml(x.prev)}</td></tr>`)
                  .join("")}
              </tbody>
            </table>
          </div>
          <div class="hr"></div>
          <div class="card__title">История</div>
          <div style="height:8px"></div>
          ${
            r.history?.length
              ? r.history
                  .slice()
                  .sort((a, b) => (a.at < b.at ? 1 : -1))
                  .map((h) => `<div class="notice"><div class="notice__icon">🕘</div><div><div class="notice__title">${escapeHtml(h.action)}</div><div class="notice__sub"><span class="mono">${escapeHtml(h.at)}</span> · ${escapeHtml(h.by)}</div></div></div>`)
                  .join("")
              : `<div class="empty">История пуста.</div>`
          }
        </div>
      </div>
    `;
  }

  function renderNormative() {
    setTitle("Нормативная база", "Поиск, иерархия и привязка к запросам (демо).");
    updateNavActive("normative");

    const app = $("#app");
    app.innerHTML = `
      <div class="card">
        <div class="row">
          <div class="card__title">Поиск</div>
          <div class="spacer"></div>
          <button class="button button--ghost" data-action="notify-law" type="button">Смоделировать новую редакцию</button>
        </div>
        <div class="hr"></div>
        <div class="grid grid--3">
          <div class="field">
            <label class="label" for="lawLevel">Уровень</label>
            <select class="select" id="lawLevel">
              <option value="">Все</option>
              ${Array.from(new Set(state.normativeDocs.map((d) => d.level)))
                .map((x) => `<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`)
                .join("")}
            </select>
          </div>
          <div class="field">
            <label class="label" for="lawTag">Тег</label>
            <input class="input" id="lawTag" placeholder="например: ФЗ-44, СанПиН, 479-ОЗ" />
          </div>
          <div class="field">
            <label class="label" for="lawQ">Текст</label>
            <input class="input" id="lawQ" placeholder="поиск по названию/тексту" />
          </div>
        </div>
      </div>

      <div style="height:12px"></div>

      <div class="card">
        <div class="row">
          <div class="card__title">Документы</div>
          <div class="spacer"></div>
          <span class="tag">5–10 обновлений/год (демо)</span>
        </div>
        <div class="hr"></div>
        <div id="lawList"></div>
      </div>
    `;

    const renderList = () => {
      const level = $("#lawLevel").value;
      const tag = $("#lawTag").value.trim().toLowerCase();
      const q = $("#lawQ").value.trim().toLowerCase();
      const list = state.normativeDocs.filter((d) => {
        if (level && d.level !== level) return false;
        if (tag) {
          const tags = (d.tags ?? []).join(" ").toLowerCase();
          if (!tags.includes(tag)) return false;
        }
        if (q) {
          const hay = `${d.title} ${d.text}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      $("#lawList").innerHTML = list.length
        ? list
            .slice()
            .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
            .map(
              (d) => `
              <div class="notice">
                <div class="notice__icon">📘</div>
                <div>
                  <div class="notice__title">${escapeHtml(d.title)}</div>
                  <div class="notice__sub">${escapeHtml(d.level)} · обновлено: <span class="mono">${escapeHtml(
                d.updatedAt,
              )}</span></div>
                  <div style="height:6px"></div>
                  ${(d.tags ?? []).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join(" ")}
                </div>
              </div>
            `,
            )
            .join("")
        : `<div class="empty">Ничего не найдено.</div>`;
    };
    ["input", "change"].forEach((ev) => {
      $("#lawLevel").addEventListener(ev, renderList);
      $("#lawTag").addEventListener(ev, renderList);
      $("#lawQ").addEventListener(ev, renderList);
    });
    renderList();
  }

  function renderControl() {
    setTitle("Контроль исполнения и сроков", "Поручения от УО, загрузка закрывающих документов, просрочка.");
    updateNavActive("control");

    const app = $("#app");
    app.innerHTML = `
      <div class="card">
        <div class="row">
          <div class="card__title">Поручения</div>
          <div class="spacer"></div>
          <span class="tag">Авторасчёт просрочки</span>
        </div>
        <div class="hr"></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Поручение</th>
                <th>Связано с</th>
                <th>Срок</th>
                <th>Просрочка</th>
                <th>Закрывающие документы</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${
                state.tasks
                  .slice()
                  .sort((a, b) => (a.dueAt > b.dueAt ? 1 : -1))
                  .map((t) => {
                    const rel = state.requests.find((r) => r.id === t.relatedRequestId);
                    const overdue = t.dueAt < todayISO();
                    const lateDays = overdue ? -daysDiff(todayISO(), t.dueAt) : 0;
                    return `
                      <tr>
                        <td>${escapeHtml(t.title)}</td>
                        <td>${rel ? `<a href="#/requests/${rel.id}">${escapeHtml(rel.number)}</a>` : "—"}</td>
                        <td class="mono">${escapeHtml(t.dueAt)}</td>
                        <td>${overdue ? `<span class="tag tag--danger">${lateDays} дн.</span>` : `<span class="tag tag--ok">—</span>`}</td>
                        <td>${(t.uploads ?? []).length ? t.uploads.map((u) => `<span class="tag">${escapeHtml(u.name)}</span>`).join(" ") : `<span class="muted">нет</span>`}</td>
                        <td>
                          <button class="button button--ghost" data-action="upload-task-doc" data-id="${t.id}" type="button">Загрузить</button>
                          <button class="button button--ghost" data-action="close-task" data-id="${t.id}" type="button">Закрыть</button>
                        </td>
                      </tr>
                    `;
                  })
                  .join("") || `<tr><td colspan="6"><div class="empty">Поручений нет.</div></td></tr>`
              }
            </tbody>
          </table>
        </div>
        <div class="help">Типы закрывающих: акт, УПД, платёжка, КС‑2 и др. (в MVP сохраняем имена файлов).</div>
      </div>
    `;
  }

  function renderArchive() {
    setTitle("Архив документов", "Все поданные запросы, отчёты, ответы УО. Поиск и выгрузка.");
    updateNavActive("archive");

    const items = computeArchive(state);

    const app = $("#app");
    app.innerHTML = `
      <div class="card">
        <div class="row">
          <div class="card__title">Фильтры</div>
          <div class="spacer"></div>
          <button class="button button--ghost" data-action="export-archive" type="button">Выгрузка CSV</button>
          <button class="button button--ghost" data-action="print-archive" type="button">Печать / PDF</button>
        </div>
        <div class="hr"></div>
        <div class="grid grid--4">
          <div class="field">
            <label class="label" for="aKind">Вид</label>
            <select class="select" id="aKind">
              <option value="">Все</option>
              <option value="request">Заявки</option>
              <option value="report">Отчёты</option>
            </select>
          </div>
          <div class="field">
            <label class="label" for="aType">Тип</label>
            <input class="input" id="aType" placeholder="например: ФОТ, РЕМ" />
          </div>
          <div class="field">
            <label class="label" for="aStatus">Статус</label>
            <input class="input" id="aStatus" placeholder="например: принят, исполнен" />
          </div>
          <div class="field">
            <label class="label" for="aQ">Поиск</label>
            <input class="input" id="aQ" placeholder="номер/содержание" />
          </div>
        </div>
      </div>

      <div style="height:12px"></div>

      <div class="card" id="archiveCard">
        <div class="row">
          <div class="card__title">Записи</div>
          <div class="spacer"></div>
          <span class="tag">${items.length} шт.</span>
        </div>
        <div class="hr"></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Дата</th>
                <th>Вид</th>
                <th>Номер</th>
                <th>Тип</th>
                <th>Отдел УО</th>
                <th>Статус</th>
              </tr>
            </thead>
            <tbody id="aRows"></tbody>
          </table>
        </div>
      </div>
    `;

    const renderRows = () => {
      const kind = $("#aKind").value;
      const type = $("#aType").value.trim().toLowerCase();
      const status = $("#aStatus").value.trim().toLowerCase();
      const q = $("#aQ").value.trim().toLowerCase();
      const filtered = items.filter((x) => {
        if (kind && x.kind !== kind) return false;
        if (type && !String(x.type ?? "").toLowerCase().includes(type)) return false;
        if (status && !String(x.status ?? "").toLowerCase().includes(status)) return false;
        if (q) {
          const hay = `${x.number} ${x.title}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      $("#aRows").innerHTML = filtered.length
        ? filtered
            .map((x) => {
              const isReq = x.kind === "request";
              const statusHtml = isReq
                ? statusTag(x.status, REQUEST_STATUS_LABEL)
                : statusTag(x.status, REPORT_STATUS_LABEL);
              const link = isReq ? `#/requests/${x.id}` : `#/reports/${x.id}`;
              return `
                <tr>
                  <td class="mono">${escapeHtml(x.date)}</td>
                  <td>${x.kind === "request" ? "заявка" : "отчёт"}</td>
                  <td class="mono"><a href="${link}">${escapeHtml(x.number)}</a></td>
                  <td>${escapeHtml(x.type)}</td>
                  <td>${escapeHtml(x.dept)}</td>
                  <td>${statusHtml}</td>
                </tr>
              `;
            })
            .join("")
        : `<tr><td colspan="6"><div class="empty">Ничего не найдено.</div></td></tr>`;
    };

    ["input", "change"].forEach((ev) => {
      $("#aKind").addEventListener(ev, renderRows);
      $("#aType").addEventListener(ev, renderRows);
      $("#aStatus").addEventListener(ev, renderRows);
      $("#aQ").addEventListener(ev, renderRows);
    });
    renderRows();
  }

  function renderOrgCabinet() {
    setTitle("Личный кабинет учреждения", "Профиль учреждения, пользователи и роли (демо).");
    updateNavActive("org");

    const app = $("#app");
    app.innerHTML = `
      <div class="two-col">
        <div class="card">
          <div class="card__title">Данные об учреждении</div>
          <div class="hr"></div>
          <div class="grid grid--2">
            <div class="field">
              <label class="label" for="orgName">Наименование</label>
              <input class="input" id="orgName" value="${escapeHtml(state.org.name)}" />
            </div>
            <div class="field">
              <label class="label" for="orgType">Тип</label>
              <select class="select" id="orgType">
                ${["Школа (городская)", "Школа (сельская)", "Сад", "ДДТ", "«Лидер»", "ЦПП"].map((x) => `<option value="${escapeHtml(x)}" ${state.org.type === x ? "selected" : ""}>${escapeHtml(x)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label class="label" for="orgAcc">Обслуживаемая бухгалтерия</label>
              <select class="select" id="orgAcc">
                ${["УО", "своя"].map((x) => `<option value="${escapeHtml(x)}" ${state.org.accounting === x ? "selected" : ""}>${escapeHtml(x)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label class="label" for="orgDirector">Руководитель</label>
              <input class="input" id="orgDirector" value="${escapeHtml(state.org.director)}" />
            </div>
            <div class="field">
              <label class="label" for="orgEmail">Email</label>
              <input class="input" id="orgEmail" value="${escapeHtml(state.org.contacts.email)}" />
            </div>
            <div class="field">
              <label class="label" for="orgPhone">Телефон</label>
              <input class="input" id="orgPhone" value="${escapeHtml(state.org.contacts.phone)}" />
            </div>
          </div>
          <div class="hr"></div>
          <div class="row">
            <button class="button button--primary" data-action="save-org" type="button">Сохранить</button>
            <div class="spacer"></div>
            <span class="tag">Уведомления: email + в системе (демо)</span>
          </div>
        </div>

        <div class="card">
          <div class="card__title">Пользователи и роли</div>
          <div class="card__sub">Доступы зависят от роли. В MVP переключатель роли — слева в меню.</div>
          <div class="hr"></div>
          ${state.users
            .map(
              (u) => `
              <div class="notice">
                <div class="notice__icon">👤</div>
                <div>
                  <div class="notice__title">${escapeHtml(u.name)}</div>
                  <div class="notice__sub">${escapeHtml(roleLabel(u.role))}</div>
                </div>
              </div>
            `,
            )
            .join("")}
        </div>
      </div>
    `;
  }

  function renderAdmin() {
    setTitle("Административная часть (УО)", "Просмотр всех заявок учреждения, история, сводки (демо).");
    updateNavActive("admin");

    if (!canAccessAdmin()) {
      $("#app").innerHTML = `
        <div class="card">
          <div class="notice">
            <div class="notice__icon">⛔</div>
            <div>
              <div class="notice__title">Доступ ограничен</div>
              <div class="notice__sub">Этот раздел доступен только роли «Сотрудник УО».</div>
            </div>
          </div>
        </div>
      `;
      return;
    }

    const overdue = state.requests.filter(
      (r) => r.dueAt && r.dueAt < todayISO() && !["done", "rejected"].includes(r.status),
    );
    const byType = {};
    for (const r of state.requests) {
      byType[r.docCode] = (byType[r.docCode] ?? 0) + 1;
    }

    $("#app").innerHTML = `
      <div class="grid grid--3">
        <div class="card kpi">
          <div>
            <div class="kpi__value">${state.requests.length}</div>
            <div class="kpi__label">Всего заявок учреждения</div>
          </div>
          <span class="tag">УО</span>
        </div>
        <div class="card kpi">
          <div>
            <div class="kpi__value">${overdue.length}</div>
            <div class="kpi__label">Просрочек</div>
          </div>
          <span class="tag tag--danger">контроль</span>
        </div>
        <div class="card kpi">
          <div>
            <div class="kpi__value">${Object.keys(byType).length}</div>
            <div class="kpi__label">Типов запросов</div>
          </div>
          <span class="tag tag--accent">сводка</span>
        </div>
      </div>

      <div style="height:12px"></div>

      <div class="card">
        <div class="row">
          <div class="card__title">Сводка по типам</div>
          <div class="spacer"></div>
          <button class="button button--ghost" data-action="export-requests" type="button">Выгрузка CSV</button>
        </div>
        <div class="hr"></div>
        <div class="row">
          ${Object.entries(byType)
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => `<span class="tag">${escapeHtml(k)} · ${v}</span>`)
            .join(" ")}
        </div>
      </div>

      <div style="height:12px"></div>

      <div class="card">
        <div class="card__title">Все заявки</div>
        <div class="hr"></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Номер</th>
                <th>Тип</th>
                <th>Тема</th>
                <th>Отдел</th>
                <th>Срок</th>
                <th>Статус</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${state.requests
                .slice()
                .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
                .map((r) => {
                  const overdue2 = r.dueAt && r.dueAt < todayISO() && !["done", "rejected"].includes(r.status);
                  return `
                    <tr>
                      <td class="mono"><a href="#/requests/${r.id}">${escapeHtml(r.number)}</a></td>
                      <td>${escapeHtml(r.docCode)}</td>
                      <td>${escapeHtml(r.title)}</td>
                      <td>${escapeHtml(r.dept)}</td>
                      <td>${overdue2 ? `<span class="tag tag--danger">${escapeHtml(r.dueAt)}</span>` : `<span class="mono">${escapeHtml(r.dueAt)}</span>`}</td>
                      <td>${statusTag(r.status, REQUEST_STATUS_LABEL)}</td>
                      <td>
                        <button class="button button--ghost" data-action="uo-needs-fix" data-id="${r.id}" type="button">На доработку</button>
                      </td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function routeFromHash() {
    const h = (location.hash || "#/dashboard").replace(/^#/, "");
    const parts = h.split("/").filter(Boolean);
    const route = parts[0] || "dashboard";
    const id = parts[1] || "";
    return { route, id, raw: h };
  }

  function renderRoute() {
    state.archive = computeArchive(state);
    saveState(state);
    updateOrgSubtitle();
    updateNotifBadge();

    const { route, id } = routeFromHash();
    if (route === "dashboard") return renderDashboard();
    if (route === "requests") {
      if (id === "new") return renderRequestCreate();
      if (id) return renderRequestDetails(id);
      return renderRequestsList();
    }
    if (route === "reports") {
      if (id === "new") return renderReportCreate();
      if (id) return renderReportDetails(id);
      return renderReportsList();
    }
    if (route === "normative") return renderNormative();
    if (route === "control") return renderControl();
    if (route === "archive") return renderArchive();
    if (route === "org") return renderOrgCabinet();
    if (route === "admin") return renderAdmin();

    location.hash = "#/dashboard";
  }

  function openDialog(id) {
    const d = document.getElementById(id);
    if (d && typeof d.showModal === "function") d.showModal();
  }
  function closeDialog(id) {
    const d = document.getElementById(id);
    if (d && typeof d.close === "function") d.close();
  }

  function renderNotificationsDialog() {
    const list = state.notifications
      .slice()
      .sort((a, b) => (a.at < b.at ? 1 : -1))
      .map(
        (n) => `
          <div class="notice">
            <div class="notice__icon">${n.kind === "law" ? "📘" : n.kind === "deadline" ? "⏱" : "✉"}</div>
            <div>
              <div class="notice__title">${escapeHtml(n.title)} ${n.read ? "" : `<span class="tag tag--warn">новое</span>`}</div>
              <div class="notice__sub">${escapeHtml(n.body)}</div>
              <div class="help"><span class="mono">${escapeHtml(n.at)}</span></div>
            </div>
            <div class="spacer"></div>
            <button class="button button--ghost" data-action="mark-read" data-id="${n.id}" type="button">Прочитано</button>
          </div>
        `,
      )
      .join("");
    $("#notificationsList").innerHTML = list || `<div class="empty">Уведомлений нет.</div>`;
    updateNotifBadge();
  }

  function exportCsv(filename, headers, rows) {
    const esc = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
    const csv = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function ensureDemoNotice(msg, kind = "info") {
    state.notifications.unshift({
      id: uid(),
      at: todayISO(),
      kind: kind === "law" ? "law" : kind === "deadline" ? "deadline" : "request",
      title: kind === "law" ? "Новая редакция нормативного документа" : "Уведомление",
      body: msg,
      read: false,
    });
    updateNotifBadge();
    saveState(state);
  }

  // Global UI wiring
  function init() {
    updateOrgSubtitle();
    $("#roleSelect").value = state.currentRole;

    $("#sidebarToggle").addEventListener("click", () => {
      document.body.classList.toggle("is-sidebar-open");
    });

    $$(".nav__item").forEach((a) => {
      a.addEventListener("click", () => {
        document.body.classList.remove("is-sidebar-open");
      });
    });

    $("#roleSelect").addEventListener("change", (e) => {
      state.currentRole = e.target.value;
      saveState(state);
      renderRoute();
    });

    $("#resetDemoBtn").addEventListener("click", () => {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(DEMO_KEY);
      state = seedDemo();
      $("#roleSelect").value = state.currentRole;
      renderRoute();
      ensureDemoNotice("Демо-данные сброшены.", "info");
    });

    $("#createRequestBtn").addEventListener("click", () => {
      openDialog("quickCreateDialog");
    });

    $("#openNotificationsBtn").addEventListener("click", () => {
      renderNotificationsDialog();
      openDialog("notificationsDialog");
    });

    $("#markAllReadBtn").addEventListener("click", () => {
      state.notifications.forEach((n) => (n.read = true));
      saveState(state);
      renderNotificationsDialog();
      renderRoute();
    });

    $("#quickCreateDialog").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-quick-type]");
      if (!btn) return;
      const quick = btn.dataset.quickType;
      const map = { FOT: "FOT", "UCH-RASX": "UCH-RASX", "PIT-LGOTA": "PIT-LGOTA", REMONT: "REM-MB" };
      closeDialog("quickCreateDialog");
      location.hash = `#/requests/new?type=${encodeURIComponent(map[quick] || "FOT")}`;
    });

    window.addEventListener("hashchange", () => {
      renderRoute();
      $("#app").focus();
    });

    // Event delegation inside main content
    $("#app").addEventListener("click", (e) => {
      const el = e.target.closest("[data-action]");
      if (!el) return;
      const action = el.dataset.action;

      if (action === "open-notifs") {
        renderNotificationsDialog();
        openDialog("notificationsDialog");
        return;
      }

      if (action === "new-request") {
        location.hash = "#/requests/new";
        return;
      }

      if (action === "cancel") {
        history.back();
        return;
      }

      if (action === "save-request" || action === "submit-request") {
        const typeCode = $("#rType").value;
        const t = requestTypeByCode(typeCode);
        const files = $("#rFiles").files ? Array.from($("#rFiles").files) : [];
        const guessKind = (name) => {
          const n = name.toLowerCase();
          if (n.includes("smeta") || n.includes("смет")) return "estimate";
          if (n.includes("photo") || n.includes("фото") || n.includes("jpg") || n.includes("png")) return "photos";
          return "docs";
        };
        const draft = {
          id: uid(),
          number: nextRequestNumber(),
          type: typeCode,
          docCode: t.docCode,
          title: $("#rTitle").value.trim(),
          createdAt: todayISO(),
          dueAt: $("#rDue").value,
          amount: Number($("#rAmount").value || 0) || 0,
          status: action === "submit-request" ? "submitted" : "draft",
          dept: t.dept,
          basis: t.basis,
          lawRef: $("#rLawRef").value.trim() || t.basis,
          content: $("#rContent").value.trim(),
          attachments: files.map((f) => ({ kind: guessKind(f.name), name: f.name })),
          category: $("#rCategory")?.value || "",
          internalApprovals: {
            director: $("#apprDirector").checked,
            accountant: $("#apprAccountant").checked,
          },
          route: [
            { step: "Школа/сад", at: todayISO(), status: "ok" },
            { step: "УО (отдел по классификатору)", at: action === "submit-request" ? todayISO() : "", status: action === "submit-request" ? "active" : "pending" },
            { step: "финансовая проверка", at: "", status: "pending" },
            { step: "начальник УО", at: "", status: "pending" },
            { step: "исполнение", at: "", status: "pending" },
          ],
          integrations: {
            budget_smart: { status: "—", updatedAt: todayISO() },
            kamin_1c: { status: "—", updatedAt: todayISO() },
            eis: { status: "—", updatedAt: todayISO(), link: $("#rEis").value.trim() },
            svod_smart: { status: "—", updatedAt: todayISO() },
          },
          history: [],
        };

        // fix history.to after we have status
        draft.history = [{ at: todayISO(), by: state.currentRole, action: "создано", to: draft.status }];

        const errors = validateRequestDraft(draft);
        if (errors.length) {
          alert("Проверьте форму:\n\n- " + errors.join("\n- "));
          return;
        }

        // Special: FOT accounting check (doc requirement)
        if (draft.type === "FOT") {
          const ok = state.org.accounting === "УО";
          draft.fotAutoCheck = ok ? "УО бухгалтерия: обслуживается" : "Своя бухгалтерия: требуется иной маршрут";
          if (!ok) {
            draft.route[1].step = "УО (отдел по классификатору) — консультация";
          }
        }

        state.requests.unshift(draft);
        saveState(state);

        ensureDemoNotice(
          action === "submit-request"
            ? `Заявка ${draft.number} отправлена в УО (демо).`
            : `Заявка ${draft.number} сохранена как черновик (демо).`,
          "request",
        );

        location.hash = `#/requests/${draft.id}`;
        return;
      }

      if (action === "export-requests") {
        exportCsv(
          "requests.csv",
          ["number", "type", "title", "dept", "createdAt", "dueAt", "status", "amount"],
          state.requests.map((r) => [r.number, r.docCode, r.title, r.dept, r.createdAt, r.dueAt, REQUEST_STATUS_LABEL[r.status] ?? r.status, r.amount]),
        );
        return;
      }

      if (action === "export-archive") {
        const items = computeArchive(state);
        exportCsv(
          "archive.csv",
          ["date", "kind", "number", "type", "dept", "status"],
          items.map((x) => [x.date, x.kind, x.number, x.type, x.dept, x.status]),
        );
        return;
      }

      if (action === "print-archive") {
        window.print();
        return;
      }

      if (action === "advance-request" || action === "needs-fix" || action === "mark-done") {
        const id = el.dataset.id;
        const r = state.requests.find((x) => x.id === id);
        if (!r) return;
        if (action === "needs-fix") {
          r.status = "needs_fix";
          r.uoComment = r.uoComment || "Демо: уточните данные и приложите подтверждающие документы.";
          ensureDemoNotice(`Заявка ${r.number} отправлена на доработку (демо).`, "request");
        } else if (action === "mark-done") {
          r.status = "done";
          ensureDemoNotice(`Заявка ${r.number} отмечена как исполненная (демо).`, "request");
        } else {
          const idx = REQUEST_STATUSES.indexOf(r.status);
          const next = REQUEST_STATUSES[Math.min(idx + 1, REQUEST_STATUSES.length - 1)];
          r.status = next;
          ensureDemoNotice(`Статус заявки ${r.number}: ${REQUEST_STATUS_LABEL[next] ?? next} (демо).`, "request");
        }
        r.history = r.history || [];
        r.history.push({ at: todayISO(), by: state.currentRole, action: "смена статуса", to: r.status });
        saveState(state);
        renderRoute();
        return;
      }

      if (action === "delete-request") {
        const id = el.dataset.id;
        if (!confirm("Удалить заявку?")) return;
        state.requests = state.requests.filter((x) => x.id !== id);
        saveState(state);
        location.hash = "#/requests";
        return;
      }

      if (action === "uo-needs-fix") {
        const id = el.dataset.id;
        const r = state.requests.find((x) => x.id === id);
        if (!r) return;
        r.status = "needs_fix";
        r.uoComment = "Демо (УО): требуется уточнение и дополнительные документы.";
        r.history = r.history || [];
        r.history.push({ at: todayISO(), by: "uo", action: "на доработку", to: r.status });
        saveState(state);
        ensureDemoNotice(`УО: заявка ${r.number} отправлена на доработку (демо).`, "request");
        renderRoute();
        return;
      }

      if (action === "new-report") {
        location.hash = "#/reports/new";
        return;
      }

      if (action === "save-report" || action === "submit-report") {
        const form = $("#repForm").value;
        const period = $("#repPeriod").value.trim();
        const dueAt = $("#repDue").value;
        if (!period || !dueAt) {
          alert("Заполните период и плановую дату.");
          return;
        }
        const excelName = $("#repExcel").files?.[0]?.name || "";
        const rows = [];
        $$("#repRows tr").forEach((tr) => {
          const tds = tr.querySelectorAll("td");
          if (tds.length < 3) return;
          const ind = tds[0].textContent || "";
          const v = tr.querySelector('[data-rep-field=\"value\"]')?.value ?? "";
          const p = tr.querySelector('[data-rep-field=\"prev\"]')?.value ?? "";
          rows.push({ indicator: ind, value: v, prev: p });
        });

        const rep = {
          id: uid(),
          number: nextReportNumber(),
          form,
          period,
          createdAt: todayISO(),
          dueAt,
          status: action === "submit-report" ? "submitted" : "draft",
          summary: excelName ? `Загружен файл: ${excelName} (демо).` : "Заполнено онлайн (демо).",
          rows,
          history: [{ at: todayISO(), action: "создан", by: state.currentRole }],
        };
        if (action === "submit-report") rep.history.push({ at: todayISO(), action: "отправлен", by: state.currentRole });

        state.reports.unshift(rep);
        saveState(state);
        ensureDemoNotice(
          action === "submit-report" ? `Отчёт ${rep.number} отправлен в УО (демо).` : `Отчёт ${rep.number} сохранён (демо).`,
          "request",
        );
        location.hash = `#/reports/${rep.id}`;
        return;
      }

      if (action === "advance-report" || action === "report-needs-fix") {
        const id = el.dataset.id;
        const r = state.reports.find((x) => x.id === id);
        if (!r) return;
        if (action === "report-needs-fix") r.status = "needs_fix";
        else {
          const idx = REPORT_STATUSES.indexOf(r.status);
          r.status = REPORT_STATUSES[Math.min(idx + 1, REPORT_STATUSES.length - 1)];
        }
        r.history = r.history || [];
        r.history.push({ at: todayISO(), action: "смена статуса", by: state.currentRole });
        saveState(state);
        renderRoute();
        return;
      }

      if (action === "delete-report") {
        const id = el.dataset.id;
        if (!confirm("Удалить отчёт?")) return;
        state.reports = state.reports.filter((x) => x.id !== id);
        saveState(state);
        location.hash = "#/reports";
        return;
      }

      if (action === "notify-law") {
        const doc = state.normativeDocs[Math.floor(Math.random() * state.normativeDocs.length)];
        doc.updatedAt = todayISO();
        ensureDemoNotice(`${doc.title} — обновление редакции (демо).`, "law");
        saveState(state);
        renderRoute();
        return;
      }

      if (action === "upload-task-doc") {
        const id = el.dataset.id;
        const t = state.tasks.find((x) => x.id === id);
        if (!t) return;
        const name = prompt("Введите имя файла (демо), например: KS-2.pdf");
        if (!name) return;
        t.uploads = t.uploads || [];
        t.uploads.push({ name, at: todayISO() });
        saveState(state);
        ensureDemoNotice(`Загружен закрывающий документ: ${name} (демо).`, "info");
        renderRoute();
        return;
      }

      if (action === "close-task") {
        const id = el.dataset.id;
        const t = state.tasks.find((x) => x.id === id);
        if (!t) return;
        t.status = "done";
        t.history = t.history || [];
        t.history.push({ at: todayISO(), action: "закрыто", by: state.currentRole });
        saveState(state);
        ensureDemoNotice("Поручение закрыто (демо).", "info");
        renderRoute();
        return;
      }

      if (action === "save-org") {
        state.org.name = $("#orgName").value.trim() || state.org.name;
        state.org.type = $("#orgType").value;
        state.org.accounting = $("#orgAcc").value;
        state.org.director = $("#orgDirector").value.trim() || state.org.director;
        state.org.contacts.email = $("#orgEmail").value.trim();
        state.org.contacts.phone = $("#orgPhone").value.trim();
        saveState(state);
        updateOrgSubtitle();
        ensureDemoNotice("Профиль учреждения сохранён (демо).", "info");
        renderRoute();
        return;
      }

      if (action === "mark-read") {
        const id = el.dataset.id;
        const n = state.notifications.find((x) => x.id === id);
        if (!n) return;
        n.read = true;
        saveState(state);
        renderNotificationsDialog();
        renderRoute();
        return;
      }
    });

    // initial route & quick-create query
    if (!location.hash) location.hash = "#/dashboard";

    // handle quick-create param (?type=...)
    const handleTypeQuery = () => {
      const h = location.hash;
      const m = h.match(/#\/requests\/new\\?type=([^&]+)/);
      if (!m) return;
      const type = decodeURIComponent(m[1]);
      location.hash = "#/requests/new";
      setTimeout(() => renderRequestCreate(type), 0);
    };

    window.addEventListener("hashchange", handleTypeQuery);
    handleTypeQuery();
    renderRoute();
  }

  document.addEventListener("DOMContentLoaded", init);
})();


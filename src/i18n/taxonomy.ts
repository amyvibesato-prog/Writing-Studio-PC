import {
  LOCATION_SUBTYPES,
  SYSTEM_RELATION_TYPES,
  SYSTEM_WORLD_CATEGORIES,
  type AiFactType,
  type AiImportSession,
  type AiOperationType,
  type AiProposalStatus,
  type ChangelogActor,
  type ChangelogEntry,
  type ChapterStatus,
  type InterfaceLanguage,
  type KnowledgePerspective,
  type ProvenanceStatus,
  type RelationDirection,
  type RelationTypeDef,
  type WorldCategoryDef,
  type WorldFieldScope,
  type WorldFieldType,
  type WorldRelation,
  type WorldSchema,
  type WorldSubtypeDef,
} from '../types/models';

const SYSTEM_CATEGORY_EN_LABELS: Record<string, string> = {
  LORE: 'Lore & History',
  CHARACTER: 'Characters',
  LOCATION: 'Locations',
  ITEM: 'Items',
  ORGANIZATION: 'Organizations',
  EVENT: 'Events',
  CREATURE: 'Creatures',
  MAGIC: 'Magic',
  RELIGION: 'Religion',
  PLOT_THEME: 'Plot & Themes',
  WORLD_CONCEPT: 'World Concepts',
};

const SYSTEM_SUBTYPE_EN_LABELS: Record<string, string> = {
  COUNTRY: 'Country / State',
  REGION: 'Region / Province',
  SETTLEMENT: 'City / Settlement',
  NATURAL_AREA: 'Natural Area',
  DUNGEON_CAVE: 'Cave / Dungeon',
  BUILDING: 'Building / Structure',
};

const SYSTEM_RELATION_TYPE_EN_LABELS: Record<
  string,
  { en: string; reverseEn?: string }
> = {
  ALLY: { en: 'Ally' },
  ENEMY: { en: 'Enemy' },
  FAMILY: { en: 'Family / Kinship' },
  MEMBER_OF: {
    en: 'Member of Organization',
    reverseEn: 'Has Member',
  },
  LOCATED_IN: {
    en: 'Located in',
    reverseEn: 'Contains',
  },
  OWNS: {
    en: 'Owns',
    reverseEn: 'Owned by',
  },
  INVOLVED_IN: {
    en: 'Involved in Event',
    reverseEn: 'Involves',
  },
  MENTOR_OF: {
    en: 'Mentor of',
    reverseEn: 'Apprentice',
  },
};

// Built directly from models.ts constants so default Ukrainian labels are never duplicated or out of sync
export const SYSTEM_CATEGORY_LABELS: Record<
  string,
  { uk: string; en: string }
> = Object.fromEntries(
  SYSTEM_WORLD_CATEGORIES.map((cat) => [
    cat.code,
    {
      uk: cat.label.trim(),
      en: SYSTEM_CATEGORY_EN_LABELS[cat.code] ?? cat.label.trim(),
    },
  ])
);

export const SYSTEM_SUBTYPE_LABELS: Record<
  string,
  { uk: string; en: string }
> = Object.fromEntries(
  LOCATION_SUBTYPES.map((sub) => [
    sub.code,
    {
      uk: sub.label.trim(),
      en: SYSTEM_SUBTYPE_EN_LABELS[sub.code] ?? sub.label.trim(),
    },
  ])
);

export const SYSTEM_RELATION_TYPE_LABELS: Record<
  string,
  { uk: string; en: string; reverseUk?: string; reverseEn?: string }
> = Object.fromEntries(
  SYSTEM_RELATION_TYPES.map((rt) => {
    const enDef = SYSTEM_RELATION_TYPE_EN_LABELS[rt.code];
    return [
      rt.code,
      {
        uk: rt.label.trim(),
        en: enDef?.en ?? rt.label.trim(),
        reverseUk: rt.reverseLabel?.trim(),
        reverseEn: enDef?.reverseEn ?? rt.reverseLabel?.trim(),
      },
    ];
  })
);

export function getLocalizedCategoryDefLabel(
  cat: Pick<WorldCategoryDef, 'code' | 'label' | 'isSystem'>,
  lang: InterfaceLanguage = 'uk'
): string {
  const sys = SYSTEM_CATEGORY_LABELS[cat.code];
  if (!sys || cat.isSystem === false) return cat.label;
  // Preserve custom author rename if the author explicitly changed the label away from default uk/en
  const trimmed = cat.label?.trim() ?? '';
  if (trimmed && trimmed !== sys.uk && trimmed !== sys.en) {
    return cat.label;
  }
  return lang === 'en' ? sys.en : sys.uk;
}

export function getLocalizedCategoryLabel(
  categoryCode: string,
  schema?: WorldSchema,
  lang: InterfaceLanguage = 'uk'
): string {
  const found = schema?.categories.find((c) => c.code === categoryCode);
  if (found) {
    return getLocalizedCategoryDefLabel(found, lang);
  }
  const sys = SYSTEM_CATEGORY_LABELS[categoryCode];
  if (sys) {
    return lang === 'en' ? sys.en : sys.uk;
  }
  return categoryCode;
}

export function getLocalizedSubtypeDefLabel(
  sub: Pick<WorldSubtypeDef, 'code' | 'label' | 'isSystem'>,
  lang: InterfaceLanguage = 'uk'
): string {
  const sys = SYSTEM_SUBTYPE_LABELS[sub.code];
  if (!sys || sub.isSystem === false) return sub.label;
  const trimmed = sub.label?.trim() ?? '';
  if (trimmed && trimmed !== sys.uk && trimmed !== sys.en) {
    return sub.label;
  }
  return lang === 'en' ? sys.en : sys.uk;
}

export function getLocalizedSubtypeLabel(
  subtypeCode: string | null | undefined,
  schema?: WorldSchema,
  categoryCode?: string,
  lang: InterfaceLanguage = 'uk'
): string | null {
  if (!subtypeCode) return null;
  const list = schema?.subtypes ?? [];
  const found = list.find(
    (s) =>
      s.code === subtypeCode &&
      (!categoryCode || s.categoryCode === categoryCode)
  );
  if (found) {
    return getLocalizedSubtypeDefLabel(found, lang);
  }
  const sys = SYSTEM_SUBTYPE_LABELS[subtypeCode];
  if (sys) {
    return lang === 'en' ? sys.en : sys.uk;
  }
  return subtypeCode;
}

export function getLocalizedRelationTypeLabel(
  rt: Pick<RelationTypeDef, 'code' | 'label' | 'isSystem'>,
  lang: InterfaceLanguage = 'uk'
): string {
  const sys = SYSTEM_RELATION_TYPE_LABELS[rt.code];
  if (!sys || rt.isSystem === false) return rt.label;
  const trimmed = rt.label?.trim() ?? '';
  if (trimmed && trimmed !== sys.uk && trimmed !== sys.en) {
    return rt.label;
  }
  return lang === 'en' ? sys.en : sys.uk;
}

export const getLocalizedRelationTypeDefLabel = getLocalizedRelationTypeLabel;

export function getLocalizedRelationTypeReverseLabel(
  rt: Pick<RelationTypeDef, 'code' | 'reverseLabel' | 'isSystem'>,
  lang: InterfaceLanguage = 'uk'
): string | undefined {
  const sys = SYSTEM_RELATION_TYPE_LABELS[rt.code];
  if (!sys || rt.isSystem === false) return rt.reverseLabel;
  const trimmed = rt.reverseLabel?.trim() ?? '';
  if (
    trimmed &&
    trimmed !== (sys.reverseUk ?? '') &&
    trimmed !== (sys.reverseEn ?? '')
  ) {
    return rt.reverseLabel;
  }
  return lang === 'en' ? sys.reverseEn : sys.reverseUk;
}

export function getLocalizedRelationDisplayLabel(
  relation: Pick<
    WorldRelation,
    | 'relationTypeCode'
    | 'labelOverride'
    | 'direction'
    | 'sourceEntityId'
    | 'targetEntityId'
  >,
  schema?: WorldSchema,
  perspectiveEntityId?: string,
  lang: InterfaceLanguage = 'uk'
): string {
  const override = relation.labelOverride?.trim();
  const list = schema?.relationTypes ?? [];
  const def = list.find((r) => r.code === relation.relationTypeCode);
  const sys = SYSTEM_RELATION_TYPE_LABELS[relation.relationTypeCode];

  if (
    perspectiveEntityId &&
    relation.direction === 'directed' &&
    relation.targetEntityId === perspectiveEntityId &&
    relation.sourceEntityId !== perspectiveEntityId
  ) {
    if (override) {
      return `${override} (←)`;
    }
    const rev = def
      ? getLocalizedRelationTypeReverseLabel(def, lang)
      : lang === 'en'
      ? sys?.reverseEn
      : sys?.reverseUk;
    if (rev?.trim()) {
      return rev.trim();
    }
    const baseLabel = def
      ? getLocalizedRelationTypeLabel(def, lang)
      : lang === 'en'
      ? sys?.en
      : sys?.uk;
    return `${baseLabel ?? relation.relationTypeCode} (←)`;
  }

  if (override) return override;
  if (def) return getLocalizedRelationTypeLabel(def, lang);
  if (sys) return lang === 'en' ? sys.en : sys.uk;
  return relation.relationTypeCode;
}

export function getChapterStatusLabel(
  status: ChapterStatus,
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<ChapterStatus, { uk: string; en: string }> = {
    draft: { uk: 'Чернетка', en: 'Draft' },
    in_progress: { uk: 'У роботі', en: 'In Progress' },
    editing: { uk: 'Редактура', en: 'Editing' },
    done: { uk: 'Готово', en: 'Ready' },
  };
  return map[status]?.[lang] ?? status;
}

export function getLocalizedProvenanceLabel(
  status?: ProvenanceStatus | null,
  lang: InterfaceLanguage = 'uk'
): string {
  const resolved: ProvenanceStatus = status ?? 'USER';
  const map: Record<ProvenanceStatus, { uk: string; en: string }> = {
    USER: { uk: 'Автор', en: 'Author' },
    AI_IMPORTED: { uk: 'Імпортовано ШІ', en: 'AI Imported' },
    SYSTEM: { uk: 'Система', en: 'System' },
    PENDING: { uk: 'На розгляді', en: 'Pending Review' },
    UNVERIFIED: { uk: 'Не перевірено', en: 'Unverified' },
  };
  return map[resolved]?.[lang] ?? resolved;
}

export function getLocalizedProvenanceTooltip(
  status?: ProvenanceStatus | null,
  lang: InterfaceLanguage = 'uk'
): string {
  const resolved: ProvenanceStatus = status ?? 'USER';
  const map: Record<ProvenanceStatus, { uk: string; en: string }> = {
    USER: {
      uk: 'Підтверджено автором (USER) — натисніть, щоб змінити статус походження',
      en: 'Confirmed by author (USER) — click to toggle provenance status',
    },
    AI_IMPORTED: {
      uk: 'Імпортовано з аналізу ШІ (AI_IMPORTED) — натисніть, щоб змінити статус',
      en: 'Imported from AI analysis (AI_IMPORTED) — click to toggle status',
    },
    SYSTEM: {
      uk: 'Системне значення за замовчуванням (SYSTEM) — натисніть, щоб змінити статус',
      en: 'System default value (SYSTEM) — click to toggle status',
    },
    PENDING: {
      uk: 'Пропозиція очікує розгляду автора (PENDING) — натисніть, щоб змінити статус',
      en: 'Proposal awaiting author review (PENDING) — click to toggle status',
    },
    UNVERIFIED: {
      uk: 'Потребує перевірки за текстом рукопису (UNVERIFIED) — натисніть, щоб змінити статус',
      en: 'Needs verification against manuscript text (UNVERIFIED) — click to toggle status',
    },
  };
  return map[resolved]?.[lang] ?? '';
}

export function getKnowledgePerspectiveLabel(
  kp: KnowledgePerspective,
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<KnowledgePerspective, { uk: string; en: string }> = {
    author: { uk: 'Знає автор', en: 'Author Knows' },
    reader: { uk: 'Знає читач', en: 'Reader Knows' },
    character: { uk: 'Знають персонажі', en: 'Characters Know' },
  };
  return map[kp]?.[lang] ?? kp;
}

export function getKnowledgePerspectiveShortLabel(
  kp: KnowledgePerspective,
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<KnowledgePerspective, { uk: string; en: string }> = {
    author: { uk: 'Автор', en: 'Author' },
    reader: { uk: 'Читач', en: 'Reader' },
    character: { uk: 'Персонажі', en: 'Characters' },
  };
  return map[kp]?.[lang] ?? kp;
}

export function getKnowledgePerspectiveHint(
  kp: KnowledgePerspective,
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<KnowledgePerspective, { uk: string; en: string }> = {
    author: {
      uk: 'Прихований канон або задум автора',
      en: 'Hidden canon or author’s behind-the-scenes intent',
    },
    reader: {
      uk: 'Вже розкрито читачеві в тексті',
      en: 'Already revealed to the reader in the text',
    },
    character: {
      uk: 'Відомо дійовим особам світу',
      en: 'Known to in-world characters',
    },
  };
  return map[kp]?.[lang] ?? '';
}

export function getFieldTypeLabel(
  type: WorldFieldType,
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<WorldFieldType, { uk: string; en: string }> = {
    text: { uk: 'Короткий текст', en: 'Short Text' },
    textarea: { uk: 'Багаторядковий текст', en: 'Multiline Text' },
    number: { uk: 'Число', en: 'Number' },
    boolean: { uk: 'Так / Ні', en: 'Yes / No' },
    select: { uk: 'Список (один вибір)', en: 'Select (Single)' },
    multiselect: { uk: 'Мультивибір', en: 'Multi-select' },
    date_text: { uk: 'Дата / епоха', en: 'Date / Era' },
  };
  return map[type]?.[lang] ?? type;
}

export const getWorldFieldTypeLabel = getFieldTypeLabel;

export function getFieldScopeLabel(
  scope: WorldFieldScope,
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<WorldFieldScope, { uk: string; en: string }> = {
    shared: { uk: 'Для всіх категорій', en: 'All Categories (Shared)' },
    category: { uk: 'Для однієї категорії', en: 'Specific Category' },
    subtype: { uk: 'Для підтипу категорії', en: 'Category Subtype' },
  };
  return map[scope]?.[lang] ?? scope;
}

export const getWorldFieldScopeLabel = getFieldScopeLabel;

export function getRelationDirectionLabel(
  direction: RelationDirection,
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<RelationDirection, { uk: string; en: string }> = {
    directed: {
      uk: 'Спрямований (A → B)',
      en: 'Directed (A → B)',
    },
    bidirectional: {
      uk: 'Двосторонній (A ↔ B)',
      en: 'Bidirectional (A ↔ B)',
    },
  };
  return map[direction]?.[lang] ?? direction;
}

export function getChangelogActorLabel(
  actor: ChangelogActor,
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<ChangelogActor, { uk: string; en: string }> = {
    USER: { uk: 'Автор', en: 'Author' },
    ROLLBACK: { uk: 'Відкат', en: 'Rollback' },
    AI_IMPORT: { uk: 'Імпорт ШІ', en: 'AI Import' },
    SYSTEM: { uk: 'Система', en: 'System' },
  };
  return map[actor]?.[lang] ?? actor;
}

export function getChangelogTargetTypeLabel(
  targetType: ChangelogEntry['targetType'],
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<ChangelogEntry['targetType'], { uk: string; en: string }> = {
    entity: { uk: 'Сутність світу', en: 'World Entity' },
    relation: { uk: "Зв'язок", en: 'Relation' },
    schema: { uk: 'Схема світу', en: 'World Schema' },
  };
  return map[targetType]?.[lang] ?? targetType;
}

export function getAiOperationTypeLabel(
  type: AiOperationType,
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<AiOperationType, { uk: string; en: string }> = {
    CREATE_ENTITY: { uk: 'Нова сутність', en: 'New Entity' },
    UPDATE_ENTITY_FIELD: {
      uk: 'Оновлення поля сутності',
      en: 'Update Entity Field',
    },
    CREATE_RELATION: { uk: 'Новий зв’язок', en: 'New Relation' },
    UPDATE_RELATION: { uk: 'Оновлення зв’язку', en: 'Update Relation' },
  };
  return map[type]?.[lang] ?? type;
}

export function getAiFactTypeLabel(
  type: AiFactType,
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<AiFactType, { uk: string; en: string }> = {
    DIRECT_FACT: { uk: 'Прямий факт із тексту', en: 'Direct Text Fact' },
    INFERENCE: { uk: 'Логічний висновок', en: 'Inference' },
    SUPPLEMENT: { uk: 'Авторське доповнення ШІ', en: 'AI Supplement' },
  };
  return map[type]?.[lang] ?? type;
}

export function getAiFactTypeHint(
  type: AiFactType,
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<AiFactType, { uk: string; en: string }> = {
    DIRECT_FACT: {
      uk: 'Підтверджено прямою цитатою з розділу',
      en: 'Supported by a direct quote from the chapter',
    },
    INFERENCE: {
      uk: 'Висновок на основі контексту сцени',
      en: 'Logical conclusion inferred from scene context',
    },
    SUPPLEMENT: {
      uk: 'Творча пропозиція для розширення світу',
      en: 'Creative suggestion to expand worldbuilding',
    },
  };
  return map[type]?.[lang] ?? '';
}

export function getAiProposalStatusLabel(
  status: AiProposalStatus,
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<AiProposalStatus, { uk: string; en: string }> = {
    PENDING: { uk: 'На розгляді', en: 'Pending' },
    ACCEPTED: { uk: 'Прийнято', en: 'Accepted' },
    EDITED_ACCEPTED: { uk: 'Змінено й прийнято', en: 'Edited & Accepted' },
    REJECTED: { uk: 'Відхилено', en: 'Rejected' },
    POSTPONED: { uk: 'Відкладено', en: 'Postponed' },
  };
  return map[status]?.[lang] ?? status;
}

export function getAiSessionStatusLabel(
  status: AiImportSession['status'],
  lang: InterfaceLanguage = 'uk'
): string {
  const map: Record<AiImportSession['status'], { uk: string; en: string }> = {
    VALIDATED: { uk: 'Перевірено', en: 'Validated' },
    ROLLED_BACK: { uk: 'Відкочено', en: 'Rolled Back' },
    REJECTED_PACKAGE: { uk: 'Пакет відхилено', en: 'Package Rejected' },
  };
  return map[status]?.[lang] ?? status;
}

export function getLocalizedFieldLabel(
  fieldKey: string,
  fallbackLabel?: string,
  lang: InterfaceLanguage = 'uk'
): string {
  const cleanKey = fieldKey.startsWith('relation:')
    ? fieldKey
    : fieldKey;

  const builtInMap: Record<string, { uk: string; en: string }> = {
    name: { uk: 'Назва сутності', en: 'Entity Name' },
    categoryCode: { uk: 'Категорія', en: 'Category' },
    subtypeCode: { uk: 'Підтип', en: 'Subtype' },
    parentId: { uk: 'Батьківська сутність', en: 'Parent Entity' },
    raceId: { uk: 'Раса / народ', en: 'Race / People' },
    speciesId: { uk: 'Вид / порода', en: 'Species / Breed' },
    aliases: { uk: 'Псевдоніми / інші назви', en: 'Aliases / Other Names' },
    summary: { uk: 'Короткий опис', en: 'Short Summary' },
    description: { uk: 'Детальний опис та історія', en: 'Detailed Description & Lore' },
    tags: { uk: 'Теги', en: 'Tags' },
    knowledgePerspectives: { uk: 'Перспектива знань', en: 'Knowledge Perspective' },
    imageDataUrl: { uk: 'Зображення / портрет', en: 'Image / Portrait' },
    'relation:sourceEntityId': { uk: 'Від сутності (A)', en: 'From Entity (A)' },
    'relation:targetEntityId': { uk: 'До сутності (B)', en: 'To Entity (B)' },
    'relation:relationTypeCode': { uk: "Тип зв'язку", en: 'Relation Type' },
    'relation:direction': { uk: "Напрямок зв'язку", en: 'Relation Direction' },
    'relation:labelOverride': { uk: 'Уточнення ролі / підпис', en: 'Role Override / Custom Label' },
    'relation:description': { uk: "Опис та контекст зв'язку", en: 'Relation Description & Context' },
    'relation:sourceChapterId': { uk: 'Розділ-джерело', en: 'Source Chapter' },
    'relation:sourceQuote': { uk: 'Цитата з тексту', en: 'Source Quote' },
    'relation:knowledgePerspectives': { uk: 'Перспектива знань', en: 'Knowledge Perspective' },
    'relation:history': { uk: 'Динаміка змін у часі', en: 'Timeline / History of Changes' },
    sourceEntityId: { uk: 'Від сутності (A)', en: 'From Entity (A)' },
    targetEntityId: { uk: 'До сутності (B)', en: 'To Entity (B)' },
    relationTypeCode: { uk: "Тип зв'язку", en: 'Relation Type' },
    direction: { uk: "Напрямок зв'язку", en: 'Relation Direction' },
    labelOverride: { uk: 'Уточнення ролі / підпис', en: 'Role Override / Custom Label' },
    sourceChapterId: { uk: 'Розділ-джерело', en: 'Source Chapter' },
    sourceQuote: { uk: 'Цитата з тексту', en: 'Source Quote' },
    history: { uk: 'Динаміка змін у часі', en: 'Timeline / History of Changes' },
    ai_permissions: { uk: 'Дозволи ШІ', en: 'AI Permissions' },
    categories: { uk: 'Категорії світу', en: 'World Categories' },
    subtypes: { uk: 'Підтипи категорій', en: 'Category Subtypes' },
    fieldDefs: { uk: 'Кастомні поля карток', en: 'Custom Entity Fields' },
    relationTypes: { uk: "Типи зв'язків", en: 'Relation Types' },
    races: { uk: 'Довідник рас і народів', en: 'Races & Peoples Registry' },
    species: { uk: 'Довідник видів і порід', en: 'Species & Breeds Registry' },
  };

  const entry = builtInMap[cleanKey];
  if (entry) {
    return entry[lang];
  }
  return fallbackLabel || fieldKey;
}

/**
 * Localizes store & component toast notifications at display/push time when lang === 'en'.
 */
export function localizeToastMessage(
  message: string,
  lang: InterfaceLanguage = 'uk'
): string {
  if (lang === 'uk' || !message) return message;

  const exactMap: Record<string, string> = {
    'Не вдалося ініціалізувати локальне сховище IndexedDB.':
      'Failed to initialize local IndexedDB storage.',
    'Не вдалося ініціалізувати локальне сховище браузера.':
      'Failed to initialize local browser storage.',
    'Не вдалося зберегти зміни розділу.':
      'Failed to save chapter changes.',
    'Не вдалося зберегти локальні нотатки.':
      'Failed to save local notes.',
    'Не вдалося зберегти зміни сутності світу.':
      'Failed to save world entity changes.',
    'Помилка підключення локальної папки. Залишаємося на IndexedDB.':
      'Failed to connect local folder. Staying on browser storage.',
    'Помилка створення книги.': 'Failed to create book.',
    'Книгу видалено.': 'Book deleted.',
    'Не вдалося імпортувати файл .md.': 'Failed to import .md file.',
    'Цей браузер не підтримує прямий доступ до локальних папок (File System Access API). Використовується IndexedDB.':
      'This browser does not support direct local folder access (File System Access API). Using IndexedDB.',
    'Прямий доступ до папки недоступний у вбудованому вікні перегляду. Відкрийте застосунок в окремій вкладці браузера або продовжуйте роботу в IndexedDB (дані вже зберігаються локально).':
      'Direct folder access is unavailable inside an embedded preview window. Open the app in a separate browser tab or continue using local device storage.',
    'Перемкнуто на сховище браузера (IndexedDB).':
      'Switched to browser storage (IndexedDB).',
    'Не вдалося перемкнутися на IndexedDB.':
      'Failed to switch to IndexedDB.',
    'Параметри книги збережено.': 'Book settings saved.',
    'Не вдалося оновити параметри книги.': 'Failed to update book settings.',
    'Не вдалося видалити книгу.': 'Failed to delete book.',
    'Не вдалося завантажити текст розділу.': 'Failed to load chapter text.',
    'Не вдалося створити частину.': 'Failed to create part.',
    'Не вдалося перейменувати частину.': 'Failed to rename part.',
    'Не вдалося змінити порядок частин.': 'Failed to reorder parts.',
    'Не вдалося видалити частину.': 'Failed to delete part.',
    'Не вдалося створити розділ.': 'Failed to create chapter.',
    'Не вдалося перейменувати розділ.': 'Failed to rename chapter.',
    'Не вдалося оновити статус розділу.': 'Failed to update chapter status.',
    'Не вдалося змінити порядок розділів.': 'Failed to reorder chapters.',
    'Не вдалося перемістити розділ до іншої частини.':
      'Failed to move chapter to another part.',
    'Не вдалося видалити розділ.': 'Failed to delete chapter.',
    'Резервну копію JSON збережено.': 'JSON backup saved.',
    'Не вдалося створити резервну копію JSON.': 'Failed to create JSON backup.',
    'Обраний файл не є коректним JSON. Наявні дані не змінено.':
      'Selected file is not valid JSON. Existing data was not modified.',
    'Не вдалося відновити резервну копію.': 'Failed to restore backup.',
    'Цей браузер не підтримує прямий вибір папки. ZIP-бекапи зберігатимуться через стандартне завантаження браузера.':
      'This browser does not support direct folder selection. ZIP backups will be saved via standard browser download.',
    'Вибір локальної папки заблоковано пісочницею браузера. ZIP-бекапи зберігатимуться через стандартне завантаження браузера.':
      'Local folder selection is restricted by the browser sandbox. ZIP backups will be saved via standard browser download.',
    'Папку для бекапів скинуто — використовується стандартне завантаження браузера.':
      'Backup folder reset — using standard browser download.',
    'Не вдалося створити ZIP-бекап проєкту.':
      'Failed to create project ZIP backup.',
    'Не вдалося відновити проєкт із ZIP-архіву.':
      'Failed to restore project from ZIP archive.',
    'Немає розділів зі статусом «Готово» для експорту книги.':
      'No chapters marked as “Ready” to export.',
    'У книзі немає розділів для експорту.':
      'No chapters in the book to export.',
    'Відкрито системне вікно друку. Оберіть «Зберегти як PDF» для експорту у PDF.':
      'System print dialog opened. Choose “Save as PDF” to export as PDF.',
    'Не вдалося експортувати рукопис книги.':
      'Failed to export book manuscript.',
    'Не вдалося створити сутність світу.': 'Failed to create world entity.',
    'Не вдалося видалити сутність світу.': 'Failed to delete world entity.',
    'Не вдалося зберегти зміни схеми світу.':
      'Failed to save world schema changes.',
    'Не вдалося видалити запис із довідника.':
      'Failed to delete registry entry.',
    'Неможливо створити зв’язок сутності самої із собою.':
      'Cannot create a relation between an entity and itself.',
    "Зв'язок збережено.": 'Relation saved.',
    "Не вдалося створити зв'язок.": 'Failed to create relation.',
    'Неможливо пов’язати сутність саму із собою.':
      'Cannot link an entity to itself.',
    "Зміни зв'язку збережено.": 'Relation changes saved.',
    "Не вдалося оновити зв'язок.": 'Failed to update relation.',
    "Зв'язок видалено.": 'Relation deleted.',
    "Не вдалося видалити зв'язок.": 'Failed to delete relation.',
    'Запис історії змін не знайдено.': 'Changelog entry not found.',
    'Структурні записи схеми світу є інформаційними та не підлягають точковому відкату.':
      'World schema structural entries are informational and cannot be rolled back individually.',
    'Неможливо відкотити поле: цільову сутність уже видалено.':
      'Cannot roll back field: target entity has already been deleted.',
    'Не вдалося виконати відкат поля сутності.':
      'Failed to roll back entity field.',
    'Неможливо відкотити поле: цільовий зв’язок уже видалено.':
      'Cannot roll back field: target relation has already been deleted.',
    'Не вдалося виконати відкат поля зв’язку.':
      'Failed to roll back relation field.',
    'Виділіть непорожній фрагмент тексту та введіть текст нотатки.':
      'Select a non-empty text fragment and enter note text.',
    'Фрагментну нотатку збережено.': 'Fragment note saved.',
    'Не вдалося зберегти фрагментну нотатку.': 'Failed to save fragment note.',
    'Текст нотатки не може бути порожнім.': 'Note text cannot be empty.',
    'Не вдалося оновити фрагментну нотатку.': 'Failed to update fragment note.',
    'Спочатку виділіть фрагмент тексту в редакторі для переприв’язки.':
      'First select a text fragment in the editor to re-anchor the note.',
    'Нотатку переприв’язано до виділеного фрагмента.':
      'Note re-anchored to the selected fragment.',
    'Не вдалося переприв’язати нотатку.': 'Failed to re-anchor note.',
    'Фрагментну нотатку видалено.': 'Fragment note deleted.',
    'Не вдалося видалити фрагментну нотатку.': 'Failed to delete fragment note.',
    'Не вдалося сформувати пакет протоколу AI v2.0.':
      'Failed to build AI v2.0 protocol package.',
    'Не вдалося зберегти дозволи ШІ.': 'Failed to save AI permissions.',
    'Пакет відповіді ШІ відхилено валідатором.':
      'AI response package rejected by validator.',
    'Не вдалося перевірити відповідь ШІ.': 'Failed to validate AI response.',
    'Цей сеанс імпорту вже відкочено.':
      'This import session has already been rolled back.',
    'Цільову сутність не знайдено — можливо, її було видалено.':
      'Target entity not found — it may have been deleted.',
    'Не вдалося створити зв’язок: одну зі сторін не знайдено.':
      'Could not create relation: one of the endpoints was not found.',
    'Цільовий зв’язок не знайдено — можливо, його було видалено.':
      'Target relation not found — it may have been deleted.',
    'Не вдалося застосувати пропозицію ШІ.': 'Failed to apply AI proposal.',
    'Не вдалося зберегти відхилення пропозиції.':
      'Failed to save proposal rejection.',
    'Пропозицію відкладено.': 'Proposal postponed.',
    'Не вдалося відкласти пропозицію.': 'Failed to postpone proposal.',
    'Не вдалося виконати відкат сеансу імпорту.':
      'Failed to roll back import session.',
    'Не вдалося прочитати обраний документ.':
      'Failed to read selected document.',
    'Не вдалося прочитати пов’язаний документ.':
      'Failed to read linked document.',
    'У документі не знайдено тексту для синхронізації.':
      'No text found in document to synchronize.',
    'Не вдалося оновити розділи з пов’язаного документа.':
      'Failed to update chapters from linked document.',
    'У книзі ще немає розділів для запису у файл.':
      'No chapters in the book to write to file yet.',
    'Не вдалося записати рукопис у пов’язаний документ.':
      'Failed to write manuscript to linked document.',
    'Пов’язаний документ відв’язано. Розділи книги залишилися без змін.':
      'Linked document unlinked. Book chapters remain unchanged.',
  };

  if (exactMap[message]) {
    return exactMap[message];
  }

  // Pattern-based dynamic toast translations
  let m: RegExpMatchArray | null = null;

  if ((m = message.match(/^Книгу «(.+)» створено\.$/))) {
    return `Book “${m[1]}” created.`;
  }
  if ((m = message.match(/^Книгу «(.+)» видалено\.$/))) {
    return `Book “${m[1]}” deleted.`;
  }
  if ((m = message.match(/^Локальну папку «(.+)» підключено\.$/))) {
    return `Local folder “${m[1]}” connected.`;
  }
  if (
    (m = message.match(
      /^У папці «(.+)» створено перший проєкт\.$/
    ))
  ) {
    return `Initial project created in folder “${m[1]}”.`;
  }
  if (
    (m = message.match(
      /^Імпортовано (\d+) .+ із файлу «(.+)»\.$/
    ))
  ) {
    const count = Number(m[1]);
    return `Imported ${count} ${count === 1 ? 'chapter' : 'chapters'} from “${m[2]}”.`;
  }
  if (
    (m = message.match(
      /^Проєкт «(.+)» відновлено з резервної копії JSON\.$/
    ))
  ) {
    return `Project “${m[1]}” restored from JSON backup.`;
  }
  if ((m = message.match(/^Папку для бекапів «(.+)» обрано\.$/))) {
    return `Backup folder “${m[1]}” selected.`;
  }
  if ((m = message.match(/^Папку для бекапів «(.+)» підключено\.$/))) {
    return `Backup folder “${m[1]}” connected.`;
  }
  if (
    (m = message.match(
      /^ZIP-бекап збережено в папку «(.+)» \((.+)\)\.$/
    ))
  ) {
    return `ZIP backup saved to folder “${m[1]}” (${m[2]}).`;
  }
  if ((m = message.match(/^ZIP-бекап «(.+)» успішно збережено\.$/))) {
    return `ZIP backup “${m[1]}” saved.`;
  }
  if (
    (m = message.match(
      /^Проєкт «(.+)» успішно відновлено з перевіреного ZIP-архіву\.$/
    ))
  ) {
    return `Project “${m[1]}” restored from verified ZIP archive.`;
  }
  if ((m = message.match(/^Рукопис книги збережено у файл «(.+)»\.$/))) {
    return `Book manuscript saved to “${m[1]}”.`;
  }
  if (
    (m = message.match(
      /^Друковану версію книги збережено у файл «(.+)»\.$/
    ))
  ) {
    return `Printable book version saved to “${m[1]}”.`;
  }
  if ((m = message.match(/^Сутність «(.+)» та (\d+) .+ видалено\.$/))) {
    const count = Number(m[2]);
    return `Entity “${m[1]}” and ${count} linked ${
      count === 1 ? 'relation' : 'relations'
    } deleted.`;
  }
  if ((m = message.match(/^Сутність «(.+)» видалено\.$/))) {
    return `Entity “${m[1]}” deleted.`;
  }
  if ((m = message.match(/^Запис «(.+)» видалено з довідника\.$/))) {
    return `Entry “${m[1]}” deleted from registry.`;
  }
  if ((m = message.match(/^Поле «(.+)» відновлено\.$/))) {
    return `Field “${m[1]}” restored.`;
  }
  if (
    (m = message.match(
      /^Пакет (.+) зафіксовано в локальному реєстрі\.$/
    ))
  ) {
    return `Package ${m[1]} recorded in local registry.`;
  }
  if (
    (m = message.match(
      /^Перевірено (.+): створено (\d+) карток пропозицій\.$/
    ))
  ) {
    return `Validated ${m[1]}: created ${m[2]} proposal cards.`;
  }
  if (
    (m = message.match(
      /^Перевірено (.+): нових пропозицій не додано \(дублікати: (\d+), помилки: (\d+)\)\.$/
    ))
  ) {
    return `Validated ${m[1]}: no new proposals added (duplicates: ${m[2]}, errors: ${m[3]}).`;
  }
  if (
    (m = message.match(
      /^Спочатку прийміть створення нової сутності \((.+)\)\.$/
    ))
  ) {
    return `First accept the creation of the referenced new entity (${m[1]}).`;
  }
  if (
    (m = message.match(
      /^Пропозицію відредаговано та застосовано: «(.+)»\.$/
    ))
  ) {
    return `Proposal edited and applied: “${m[1]}”.`;
  }
  if ((m = message.match(/^Пропозицію прийнято: «(.+)»\.$/))) {
    return `Proposal accepted: “${m[1]}”.`;
  }
  if ((m = message.match(/^Пропозицію відхилено: «(.+)»\.$/))) {
    return `Proposal rejected: “${m[1]}”.`;
  }
  if (
    (m = message.match(
      /^Сеанс (.+) безпечно відкочено \(повернено (\d+) змін\)\.$/
    ))
  ) {
    return `Session ${m[1]} safely rolled back (${m[2]} changes reverted).`;
  }
  if (
    (m = message.match(
      /^Сеанс (.+) відкочено \((\d+) змін\)\. Збережено авторські правки: (.+)\.$/
    ))
  ) {
    return `Session ${m[1]} rolled back (${m[2]} changes). Preserved author edits: ${m[3]}.`;
  }
  if ((m = message.match(/^Документ «(.+)» прив’язано до книги\.$/))) {
    return `Document “${m[1]}” linked to the book.`;
  }
  if (
    (m = message.match(
      /^Підтягнуто з «(.+)»: оновлено (\d+), нових розділів — (\d+)\.$/
    ))
  ) {
    return `Pulled from “${m[1]}”: ${m[2]} updated, ${m[3]} new chapters.`;
  }
  if (
    (m = message.match(
      /^Рукопис успішно записано у файл «(.+)» \(без приватних нотаток\)\.$/
    ))
  ) {
    return `Manuscript written to “${m[1]}” (excluding private notes).`;
  }
  if (
    (m = message.match(
      /^Прямий запис недоступний у пісочниці браузера — оновлений файл «(.+)» завантажено\.$/
    ))
  ) {
    return `Direct file write unavailable in browser sandbox — downloaded updated “${m[1]}”.`;
  }

  if ((m = message.match(/^Підключено локальну папку «(.+)»\.$/))) {
    return `Connected local folder “${m[1]}”.`;
  }
  if (
    (m = message.match(
      /^Збережено «(.+)» — відкрийте файл у браузері та натисніть Ctrl\+P для збереження у PDF\.$/
    ))
  ) {
    return `Saved “${m[1]}” — open the file in your browser and press Ctrl+P to save as PDF.`;
  }

  // Error prefix translations with preserved detail message
  const errorPrefixes: Array<[string, string]> = [
    ['Помилка збереження розділу: ', 'Chapter save error: '],
    ['Помилка збереження нотаток: ', 'Notes save error: '],
    ['Помилка збереження сутності: ', 'Entity save error: '],
    ['Не вдалося відкрити локальну папку: ', 'Failed to open local folder: '],
    ['Не вдалося створити книгу: ', 'Failed to create book: '],
    ['Помилка імпорту .md: ', 'Markdown import error: '],
    ['Помилка експорту JSON: ', 'JSON export error: '],
    ['Помилка відновлення з JSON: ', 'JSON restore error: '],
    ['Помилка створення ZIP-бекапу: ', 'ZIP backup creation error: '],
    ['Помилка відновлення з ZIP: ', 'ZIP restore error: '],
    ['Помилка експорту книги: ', 'Book export error: '],
    ['Не вдалося створити сутність: ', 'Failed to create entity: '],
    ['Помилка збереження схеми світу: ', 'World schema save error: '],
    ["Не вдалося створити зв'язок: ", 'Failed to create relation: '],
    ["Не вдалося оновити зв'язок: ", 'Failed to update relation: '],
    ['Помилка формування AI-пакета: ', 'AI package build error: '],
    ['Помилка збереження дозволів ШІ: ', 'AI permissions save error: '],
    ['Помилка застосування пропозиції: ', 'Proposal apply error: '],
    ['Помилка відкату сеансу: ', 'Session rollback error: '],
    ['Не вдалося прочитати файл: ', 'Failed to read file: '],
    ['Помилка читання пов’язаного документа: ', 'Linked document read error: '],
    ['Помилка синхронізації з файлом: ', 'File sync error: '],
    ['Помилка запису у файл: ', 'File write error: '],
  ];
  for (const [ukPrefix, enPrefix] of errorPrefixes) {
    if (message.startsWith(ukPrefix)) {
      return `${enPrefix}${message.slice(ukPrefix.length)}`;
    }
  }
  if (message.endsWith(' Наявні дані не змінено.')) {
    return `${message.slice(0, -' Наявні дані не змінено.'.length)} Existing data was not modified.`;
  }

  return message;
}

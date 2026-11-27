import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Edit3,
  ExternalLink,
  Maximize2,
  Plus,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ChapterMeta,
  EditorTheme,
  WorldEntity,
  WorldRelation,
  WorldSchema,
} from '../types/models';
import { WorldCategoryIcon } from './Icons';
import { useI18n } from '../i18n/I18nContext';
import {
  getCategoryLabel,
  getRelationDisplayLabel,
} from '../utils/worldUtils';
import { pluralizeUk } from '../utils/textMetrics';

interface RelationsGraphProps {
  relations: WorldRelation[];
  entities: WorldEntity[];
  schema: WorldSchema;
  chaptersById: Map<string, ChapterMeta>;
  theme: EditorTheme;
  onOpenEntityInWorld: (entityId: string) => void;
  onOpenChapter: (chapterId: string) => void;
  onCreateRelationForEntity: (entityId: string) => void;
  onEditRelation: (relation: WorldRelation) => void;
  onDeleteRelation: (relation: WorldRelation) => void;
}

interface NodePos {
  id: string;
  x: number;
  y: number;
  degree: number;
}

const CATEGORY_ACCENT_COLORS: Record<string, string> = {
  CHARACTER: '#D4A85F',
  LOCATION: '#6FA489',
  ORGANIZATION: '#8D82C4',
  ITEM: '#C98A5B',
  EVENT: '#D1746D',
  CREATURE: '#95A96A',
  MAGIC: '#6FA3C7',
  RELIGION: '#C99E6B',
  LORE: '#B89B6A',
  PLOT_THEME: '#B97FA4',
  WORLD_CONCEPT: '#75A8A3',
};

function getCategoryAccent(categoryCode: string): string {
  return CATEGORY_ACCENT_COLORS[categoryCode] ?? '#C9A66B';
}

function truncateLabel(text: string, max = 18): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

/**
 * Deterministic, fast pure-TS layout for connected entities:
 * places nodes on a spacious initial ring sorted by degree, then runs gentle
 * repulsion + spring relaxation so edges remain legible without overlap.
 */
function computeGraphLayout(
  nodeIds: string[],
  relations: WorldRelation[]
): Map<string, NodePos> {
  const count = nodeIds.length;
  const positions = new Map<string, NodePos>();
  if (count === 0) return positions;

  const degreeMap = new Map<string, number>();
  for (const id of nodeIds) degreeMap.set(id, 0);
  for (const rel of relations) {
    if (degreeMap.has(rel.sourceEntityId)) {
      degreeMap.set(rel.sourceEntityId, (degreeMap.get(rel.sourceEntityId) ?? 0) + 1);
    }
    if (degreeMap.has(rel.targetEntityId)) {
      degreeMap.set(rel.targetEntityId, (degreeMap.get(rel.targetEntityId) ?? 0) + 1);
    }
  }

  const ordered = [...nodeIds].sort(
    (a, b) => (degreeMap.get(b) ?? 0) - (degreeMap.get(a) ?? 0) || a.localeCompare(b)
  );

  const radius = Math.max(155, Math.min(340, 110 + count * 24));
  const nodes: NodePos[] = ordered.map((id, i) => {
    const angle = (i / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
    return {
      id,
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      degree: degreeMap.get(id) ?? 0,
    };
  });

  if (count > 2) {
    const idxById = new Map(nodes.map((n, idx) => [n.id, idx]));
    const idealDist = Math.max(165, Math.min(250, 145 + count * 6));
    const iterations = 75;

    for (let iter = 0; iter < iterations; iter++) {
      const fx = new Array<number>(count).fill(0);
      const fy = new Array<number>(count).fill(0);

      // Pairwise repulsion
      for (let i = 0; i < count; i++) {
        for (let j = i + 1; j < count; j++) {
          const dx = nodes[i].x - nodes[j].x;
          const dy = nodes[i].y - nodes[j].y;
          const distSq = dx * dx + dy * dy + 1;
          const dist = Math.sqrt(distSq);
          const repulse = (idealDist * idealDist) / distSq;
          const ux = dx / dist;
          const uy = dy / dist;
          fx[i] += ux * repulse * 0.85;
          fy[i] += uy * repulse * 0.85;
          fx[j] -= ux * repulse * 0.85;
          fy[j] -= uy * repulse * 0.85;
        }
      }

      // Edge spring attraction
      for (const rel of relations) {
        const si = idxById.get(rel.sourceEntityId);
        const ti = idxById.get(rel.targetEntityId);
        if (si === undefined || ti === undefined || si === ti) continue;
        const dx = nodes[ti].x - nodes[si].x;
        const dy = nodes[ti].y - nodes[si].y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const diff = dist - idealDist;
        const force = diff * 0.045;
        const ux = dx / dist;
        const uy = dy / dist;
        fx[si] += ux * force;
        fy[si] += uy * force;
        fx[ti] -= ux * force;
        fy[ti] -= uy * force;
      }

      // Gentle centering gravity
      const stepScale = 1 - iter / (iterations * 1.15);
      for (let i = 0; i < count; i++) {
        fx[i] -= nodes[i].x * 0.015;
        fy[i] -= nodes[i].y * 0.015;
        const maxMove = 24 * stepScale;
        const mag = Math.sqrt(fx[i] * fx[i] + fy[i] * fy[i]) || 1;
        const clamped = Math.min(maxMove, mag);
        nodes[i].x += (fx[i] / mag) * clamped;
        nodes[i].y += (fy[i] / mag) * clamped;
      }
    }

    // Re-center layout around (0, 0)
    const cx = nodes.reduce((s, n) => s + n.x, 0) / count;
    const cy = nodes.reduce((s, n) => s + n.y, 0) / count;
    for (const n of nodes) {
      n.x -= cx;
      n.y -= cy;
    }
  }

  for (const n of nodes) {
    positions.set(n.id, n);
  }
  return positions;
}

export function RelationsGraph({
  relations,
  entities,
  schema,
  chaptersById,
  theme,
  onOpenEntityInWorld,
  onOpenChapter,
  onCreateRelationForEntity,
  onEditRelation,
  onDeleteRelation,
}: RelationsGraphProps) {
  const { lang, isEn } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 900, height: 560 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(
    null
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedRelationId, setSelectedRelationId] = useState<string | null>(
    null
  );

  // Track container dimensions for crisp SVG centering
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const entitiesById = useMemo(
    () => new Map(entities.map((e) => [e.id, e])),
    [entities]
  );

  const connectedEntityIds = useMemo(() => {
    const ids = new Set<string>();
    for (const rel of relations) {
      if (entitiesById.has(rel.sourceEntityId)) ids.add(rel.sourceEntityId);
      if (entitiesById.has(rel.targetEntityId)) ids.add(rel.targetEntityId);
    }
    return Array.from(ids);
  }, [relations, entitiesById]);

  const layout = useMemo(
    () => computeGraphLayout(connectedEntityIds, relations),
    [connectedEntityIds, relations]
  );

  // Clear selection if entity/relation disappears due to filter or deletion
  useEffect(() => {
    if (selectedNodeId && !connectedEntityIds.includes(selectedNodeId)) {
      setSelectedNodeId(null);
    }
  }, [selectedNodeId, connectedEntityIds]);

  useEffect(() => {
    if (
      selectedRelationId &&
      !relations.some((r) => r.id === selectedRelationId)
    ) {
      setSelectedRelationId(null);
    }
  }, [selectedRelationId, relations]);

  // Group parallel edges between the same unordered pair so each edge curves cleanly
  const edgeGeometry = useMemo(() => {
    const pairBuckets = new Map<string, WorldRelation[]>();
    for (const rel of relations) {
      const key =
        rel.sourceEntityId < rel.targetEntityId
          ? `${rel.sourceEntityId}::${rel.targetEntityId}`
          : `${rel.targetEntityId}::${rel.sourceEntityId}`;
      const list = pairBuckets.get(key) ?? [];
      list.push(rel);
      pairBuckets.set(key, list);
    }

    return relations
      .map((rel) => {
        const src = layout.get(rel.sourceEntityId);
        const tgt = layout.get(rel.targetEntityId);
        if (!src || !tgt) return null;

        const pairKey =
          rel.sourceEntityId < rel.targetEntityId
            ? `${rel.sourceEntityId}::${rel.targetEntityId}`
            : `${rel.targetEntityId}::${rel.sourceEntityId}`;
        const siblings = pairBuckets.get(pairKey) ?? [rel];
        const idxInPair = siblings.findIndex((s) => s.id === rel.id);
        const centeredIdx = idxInPair - (siblings.length - 1) / 2;

        const dx = tgt.x - src.x;
        const dy = tgt.y - src.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;

        // Shorten start/end so arrows stop cleanly at node border
        const nodeRadius = 31;
        const sx = src.x + ux * nodeRadius;
        const sy = src.y + uy * nodeRadius;
        const tx = tgt.x - ux * (nodeRadius + (rel.direction === 'directed' ? 6 : 2));
        const ty = tgt.y - uy * (nodeRadius + (rel.direction === 'directed' ? 6 : 2));

        // Canonical perpendicular normal so parallel opposite edges separate instead of colliding
        const sign = rel.sourceEntityId < rel.targetEntityId ? 1 : -1;
        const nx = -uy * sign;
        const ny = ux * sign;
        const curveOffset = centeredIdx * 42;

        const midX = (sx + tx) / 2 + nx * curveOffset;
        const midY = (sy + ty) / 2 + ny * curveOffset;

        // Quadratic Bezier point at t=0.5 for label placement
        const labelX = 0.25 * sx + 0.5 * midX + 0.25 * tx;
        const labelY = 0.25 * sy + 0.5 * midY + 0.25 * ty;

        const pathD =
          Math.abs(curveOffset) < 1
            ? `M ${sx} ${sy} L ${tx} ${ty}`
            : `M ${sx} ${sy} Q ${midX} ${midY} ${tx} ${ty}`;

        return {
          relation: rel,
          pathD,
          labelX,
          labelY,
          label: getRelationDisplayLabel(rel, schema, undefined, lang),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [relations, layout, schema, lang]);

  const highlightedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (selectedNodeId) {
      set.add(selectedNodeId);
      for (const rel of relations) {
        if (rel.sourceEntityId === selectedNodeId) set.add(rel.targetEntityId);
        if (rel.targetEntityId === selectedNodeId) set.add(rel.sourceEntityId);
      }
    } else if (selectedRelationId) {
      const rel = relations.find((r) => r.id === selectedRelationId);
      if (rel) {
        set.add(rel.sourceEntityId);
        set.add(rel.targetEntityId);
      }
    }
    return set;
  }, [selectedNodeId, selectedRelationId, relations]);

  const selectedEntity = selectedNodeId
    ? entitiesById.get(selectedNodeId) ?? null
    : null;
  const selectedEntityRelations = useMemo(() => {
    if (!selectedNodeId) return [];
    return relations.filter(
      (r) =>
        r.sourceEntityId === selectedNodeId ||
        r.targetEntityId === selectedNodeId
    );
  }, [selectedNodeId, relations]);

  const selectedRelation = selectedRelationId
    ? relations.find((r) => r.id === selectedRelationId) ?? null
    : null;

  const handleResetView = () => {
    setPan({ x: 0, y: 0 });
    setZoom(1);
  };

  const handleZoomBy = (delta: number) => {
    setZoom((prev) => Math.max(0.4, Math.min(2.4, Number((prev + delta).toFixed(2)))));
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? -0.1 : 0.1;
    handleZoomBy(factor);
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const target = e.target as Element;
    if (target.closest('[data-graph-interactive="true"]')) return;
    setIsPanning(true);
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isPanning || !panStartRef.current) return;
    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    setPan({
      x: panStartRef.current.panX + dx,
      y: panStartRef.current.panY + dy,
    });
  };

  const stopPanning = () => {
    setIsPanning(false);
    panStartRef.current = null;
  };

  const isDark = theme === 'dark';
  const strokeDefault = isDark ? 'rgba(201, 166, 107, 0.45)' : 'rgba(140, 111, 65, 0.48)';
  const strokeHighlight = isDark ? '#DFBE82' : '#8C6F41';
  const nodeFill = isDark ? '#1C1712' : '#FBF7F0';
  const labelBg = isDark ? '#15110D' : '#F5EFE4';
  const textMain = isDark ? '#F0E6D6' : '#1F1914';
  const textMuted = isDark ? '#C6B9A5' : '#5C4F40';

  const hasSelection = Boolean(selectedNodeId || selectedRelationId);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[460px] rounded-xl border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] overflow-hidden select-none"
    >
      {/* Subtle architectural dot grid background */}
      <svg
        className={`w-full h-full block ${
          isPanning ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={stopPanning}
        onMouseLeave={stopPanning}
        onClick={(e) => {
          const target = e.target as Element;
          if (!target.closest('[data-graph-interactive="true"]')) {
            setSelectedNodeId(null);
            setSelectedRelationId(null);
          }
        }}
        role="img"
        aria-label={
          isEn
            ? 'Interactive world relationships graph'
            : "Інтерактивна карта зв'язків світу"
        }
      >
        <defs>
          <pattern
            id="relations-grid-dots"
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <circle
              cx="1.5"
              cy="1.5"
              r="1"
              fill={isDark ? 'rgba(201,166,107,0.12)' : 'rgba(140,111,65,0.16)'}
            />
          </pattern>

          <marker
            id="rel-arrow-default"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="6.5"
            markerHeight="6.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={strokeDefault} />
          </marker>

          <marker
            id="rel-arrow-highlight"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={strokeHighlight} />
          </marker>
        </defs>

        <rect width="100%" height="100%" fill="url(#relations-grid-dots)" />

        <g
          transform={`translate(${viewport.width / 2 + pan.x}, ${
            viewport.height / 2 + pan.y
          }) scale(${zoom})`}
        >
          {/* Edges */}
          {edgeGeometry.map(({ relation, pathD, labelX, labelY, label }) => {
            const isSelectedEdge = selectedRelationId === relation.id;
            const isConnectedToSelectedNode =
              selectedNodeId !== null &&
              (relation.sourceEntityId === selectedNodeId ||
                relation.targetEntityId === selectedNodeId);
            const isActive = isSelectedEdge || isConnectedToSelectedNode;
            const isDimmed = hasSelection && !isActive;

            const shortLabel = truncateLabel(label, 20);
            const pillWidth = Math.max(54, shortLabel.length * 6.8 + 18);

            return (
              <g
                key={relation.id}
                data-graph-interactive="true"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedNodeId(null);
                  setSelectedRelationId(relation.id);
                }}
                className="cursor-pointer"
                style={{ opacity: isDimmed ? 0.2 : 1, transition: 'opacity 160ms ease' }}
              >
                {/* Wider invisible hit target */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                />
                <path
                  d={pathD}
                  fill="none"
                  stroke={isActive ? strokeHighlight : strokeDefault}
                  strokeWidth={isActive ? 2.4 : 1.6}
                  strokeDasharray={
                    relation.direction === 'bidirectional' ? undefined : undefined
                  }
                  markerEnd={
                    relation.direction === 'directed'
                      ? isActive
                        ? 'url(#rel-arrow-highlight)'
                        : 'url(#rel-arrow-default)'
                      : undefined
                  }
                />

                {/* Edge Label Pill */}
                <g transform={`translate(${labelX}, ${labelY})`}>
                  <rect
                    x={-pillWidth / 2}
                    y={-11}
                    width={pillWidth}
                    height={22}
                    rx={6}
                    fill={labelBg}
                    stroke={isActive ? strokeHighlight : strokeDefault}
                    strokeWidth={isActive ? 1.3 : 1}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={10.5}
                    fontWeight={isActive ? 600 : 400}
                    fill={isActive ? strokeHighlight : textMuted}
                  >
                    {shortLabel}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Nodes */}
          {connectedEntityIds.map((entityId) => {
            const entity = entitiesById.get(entityId);
            const pos = layout.get(entityId);
            if (!entity || !pos) return null;

            const isSelected = selectedNodeId === entityId;
            const isHighlighted = highlightedNodeIds.has(entityId);
            const isDimmed = hasSelection && !isHighlighted;
            const accent = getCategoryAccent(entity.categoryCode);
            const initials = entity.name.trim().slice(0, 2).toUpperCase();

            return (
              <g
                key={entityId}
                data-graph-interactive="true"
                transform={`translate(${pos.x}, ${pos.y})`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedRelationId(null);
                  setSelectedNodeId((prev) =>
                    prev === entityId ? null : entityId
                  );
                }}
                className="cursor-pointer"
                style={{ opacity: isDimmed ? 0.25 : 1, transition: 'opacity 160ms ease' }}
              >
                {/* Outer focus ring */}
                {isSelected && (
                  <circle
                    r={36}
                    fill="none"
                    stroke={strokeHighlight}
                    strokeWidth={1.6}
                    strokeDasharray="4 3"
                  />
                )}

                {/* Main node circle */}
                <circle
                  r={28}
                  fill={nodeFill}
                  stroke={isSelected ? strokeHighlight : accent}
                  strokeWidth={isSelected ? 2.6 : 2}
                />

                {/* Inner antique ring */}
                <circle
                  r={23}
                  fill="none"
                  stroke={accent}
                  strokeOpacity={0.28}
                  strokeWidth={1}
                />

                {/* Entity initials */}
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={12.5}
                  fontWeight={600}
                  fill={isSelected ? strokeHighlight : textMain}
                >
                  {initials}
                </text>

                {/* Name label beneath node */}
                <g transform="translate(0, 42)">
                  <text
                    textAnchor="middle"
                    fontSize={12}
                    fontWeight={isSelected ? 600 : 500}
                    fill={textMain}
                  >
                    {truncateLabel(entity.name, 22)}
                  </text>
                  <text
                    y={14}
                    textAnchor="middle"
                    fontSize={10}
                    fill={textMuted}
                  >
                    {truncateLabel(
                      getCategoryLabel(entity.categoryCode, schema, lang),
                      20
                    )}
                  </text>
                </g>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Top-Left Zoom Controls & Legend */}
      <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10">
        <div className="inline-flex items-center rounded-lg bg-[var(--bg-surface)]/95 border border-[var(--gold-border-soft)] shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => handleZoomBy(0.2)}
            title={isEn ? 'Zoom in' : 'Збільшити'}
            aria-label={
              isEn ? 'Zoom in on graph' : 'Збільшити масштаб карти'
            }
            className="p-2 text-[var(--text-secondary)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <span className="px-2 text-xs text-[var(--text-muted)] tabular-nums border-x border-[var(--gold-divider)]/60">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => handleZoomBy(-0.2)}
            title={isEn ? 'Zoom out' : 'Зменшити'}
            aria-label={
              isEn ? 'Zoom out on graph' : 'Зменшити масштаб карти'
            }
            className="p-2 text-[var(--text-secondary)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleResetView}
            title={isEn ? 'Reset view' : 'Скинути вигляд'}
            aria-label={
              isEn
                ? 'Reset zoom and pan position'
                : 'Скинути масштаб та позицію'
            }
            className="px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] border-l border-[var(--gold-divider)]/60 transition-colors inline-flex items-center gap-1"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>{isEn ? 'Reset' : 'Скинути'}</span>
          </button>
        </div>
      </div>

      {/* Bottom-Left Hint */}
      <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)]/90 border border-[var(--gold-border-soft)] text-[11px] text-[var(--text-muted)] pointer-events-none">
        {isEn
          ? 'Drag background to pan · Scroll wheel to zoom · Click a node or edge for details'
          : 'Перетягуйте фон для панорамування · Коліщатко для масштабу · Клікніть вузол або лінію для деталей'}
      </div>

      {/* Side Detail Card: Focused Entity Node */}
      {selectedEntity && (
        <aside
          aria-label={
            isEn
              ? 'Selected entity details on graph'
              : 'Деталі обраної сутності на карті'
          }
          className="absolute top-3 right-3 bottom-3 w-[300px] max-w-[85%] rounded-lg bg-[var(--bg-surface)]/95 border border-[var(--gold-border)] shadow-xl flex flex-col overflow-hidden z-20"
        >
          <div className="px-4 py-3 border-b border-[var(--gold-divider)] flex items-start justify-between gap-2 bg-[var(--bg-sidebar)]/70">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center justify-center text-[var(--gold-primary)] shrink-0 mt-0.5">
                <WorldCategoryIcon
                  code={selectedEntity.categoryCode}
                  className="w-4 h-4"
                />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-lg font-semibold text-[var(--text-primary)] leading-snug truncate">
                  {selectedEntity.name}
                </h3>
                <div className="text-xs text-[var(--gold-primary)] truncate">
                  {getCategoryLabel(selectedEntity.categoryCode, schema, lang)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedNodeId(null)}
              aria-label={isEn ? 'Close node panel' : 'Закрити панель вузла'}
              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
            {selectedEntity.summary.trim() && (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {selectedEntity.summary}
              </p>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenEntityInWorld(selectedEntity.id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:border-[var(--gold-primary)] text-xs text-[var(--text-primary)] transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                <span>{isEn ? 'Open in World' : 'Відкрити в Світі'}</span>
              </button>
              <button
                type="button"
                onClick={() => onCreateRelationForEntity(selectedEntity.id)}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-xs font-medium hover:brightness-105 transition-all whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Link' : "Зв'язок"}</span>
              </button>
            </div>

            <div className="pt-2 border-t border-[var(--gold-divider)]/70">
              <div className="text-[11px] font-medium text-[var(--text-muted)] mb-2 tabular-nums">
                {isEn
                  ? `Linked (${selectedEntityRelations.length} ${
                      selectedEntityRelations.length === 1
                        ? 'relationship'
                        : 'relationships'
                    })`
                  : `Пов'язані (${selectedEntityRelations.length} ${pluralizeUk(
                      selectedEntityRelations.length,
                      "зв'язок",
                      "зв'язки",
                      "зв'язків"
                    )})`}
              </div>
              <ul className="space-y-1.5">
                {selectedEntityRelations.map((rel) => {
                  const isSource = rel.sourceEntityId === selectedEntity.id;
                  const otherId = isSource
                    ? rel.targetEntityId
                    : rel.sourceEntityId;
                  const other = entitiesById.get(otherId);
                  if (!other) return null;
                  const relLabel = getRelationDisplayLabel(
                    rel,
                    schema,
                    selectedEntity.id,
                    lang
                  );
                  return (
                    <li
                      key={rel.id}
                      className="p-2 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-border)] transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedNodeId(other.id)}
                          className="text-xs font-medium text-[var(--text-primary)] hover:text-[var(--gold-primary)] truncate text-left"
                        >
                          {other.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditRelation(rel)}
                          title={
                            isEn ? 'Edit relationship' : "Редагувати зв'язок"
                          }
                          aria-label={
                            isEn ? 'Edit relationship' : "Редагувати зв'язок"
                          }
                          className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] shrink-0"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="text-[11px] text-[var(--gold-primary)] mt-0.5 truncate">
                        {relLabel}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </aside>
      )}

      {/* Side Detail Card: Focused Relation Edge */}
      {selectedRelation && (
        <aside
          aria-label={
            isEn
              ? 'Selected relationship details on graph'
              : "Деталі обраного зв'язку на карті"
          }
          className="absolute top-3 right-3 w-[310px] max-w-[85%] rounded-lg bg-[var(--bg-surface)]/95 border border-[var(--gold-border)] shadow-xl flex flex-col overflow-hidden z-20"
        >
          <div className="px-4 py-3 border-b border-[var(--gold-divider)] flex items-center justify-between gap-2 bg-[var(--bg-sidebar)]/70">
            <span className="text-xs font-medium text-[var(--gold-primary)] inline-flex items-center gap-1.5 truncate">
              {selectedRelation.direction === 'bidirectional' ? (
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">
                {getRelationDisplayLabel(
                  selectedRelation,
                  schema,
                  undefined,
                  lang
                )}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setSelectedRelationId(null)}
              aria-label={
                isEn
                  ? 'Close relationship details'
                  : "Закрити деталі зв'язку"
              }
              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-4 py-3.5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <button
                type="button"
                onClick={() =>
                  onOpenEntityInWorld(selectedRelation.sourceEntityId)
                }
                className="font-display font-semibold text-[var(--text-primary)] hover:text-[var(--gold-primary)] hover:underline"
              >
                {entitiesById.get(selectedRelation.sourceEntityId)?.name ??
                  (isEn ? 'Entity' : 'Сутність')}
              </button>
              <span className="text-[var(--gold-primary)]" aria-hidden="true">
                {selectedRelation.direction === 'bidirectional' ? '↔' : '→'}
              </span>
              <button
                type="button"
                onClick={() =>
                  onOpenEntityInWorld(selectedRelation.targetEntityId)
                }
                className="font-display font-semibold text-[var(--text-primary)] hover:text-[var(--gold-primary)] hover:underline"
              >
                {entitiesById.get(selectedRelation.targetEntityId)?.name ??
                  (isEn ? 'Entity' : 'Сутність')}
              </button>
            </div>

            {selectedRelation.description && (
              <p className="text-[var(--text-secondary)] leading-relaxed">
                {selectedRelation.description}
              </p>
            )}

            {selectedRelation.sourceChapterId &&
              chaptersById.has(selectedRelation.sourceChapterId) && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenChapter(selectedRelation.sourceChapterId!)
                  }
                  className="inline-flex items-center gap-1.5 text-[11px] text-[var(--gold-primary)] hover:underline"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {chaptersById.get(selectedRelation.sourceChapterId)!.title}
                  </span>
                </button>
              )}

            {selectedRelation.sourceQuote && (
              <blockquote className="px-2.5 py-1.5 rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[11px] italic text-[var(--text-secondary)]">
                «{selectedRelation.sourceQuote}»
              </blockquote>
            )}

            <div className="pt-2 border-t border-[var(--gold-divider)]/70 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => onEditRelation(selectedRelation)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:border-[var(--gold-primary)] text-[var(--text-primary)] transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                <span>{isEn ? 'Edit' : 'Редагувати'}</span>
              </button>
              <button
                type="button"
                onClick={() => onDeleteRelation(selectedRelation)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)] hover:brightness-105 transition-all"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Delete' : 'Видалити'}</span>
              </button>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}

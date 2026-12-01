<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { RelationshipGraph, GraphNode } from '../utils/relationships';
import { GROUP_COLORS } from '../data/relationshipTypes';
import { getCategoryColor } from '../utils/colors';

const props = defineProps<{
  graph: RelationshipGraph;
  centerId: string;
}>();

const emit = defineEmits<{ (e: 'focus', id: string): void }>();

const NODE_R = { 0: 22, 1: 14, 2: 10 } as const;
const MARGIN = 80;

const nodeById = computed(() => new Map(props.graph.nodes.map(n => [n.id, n])));

// Hover/tap highlights a node's links; defaults to the centre.
const hoverId = ref<string | null>(null);
const activeId = computed(() => hoverId.value ?? props.centerId);

const activeNeighbours = computed(() => {
  const set = new Set<string>([activeId.value]);
  for (const l of props.graph.links) {
    if (l.source === activeId.value) set.add(l.target);
    if (l.target === activeId.value) set.add(l.source);
  }
  return set;
});

const links = computed(() =>
  props.graph.links.map(l => {
    const s = nodeById.value.get(l.source)!;
    const t = nodeById.value.get(l.target)!;
    const active = l.source === activeId.value || l.target === activeId.value;
    return {
      ...l,
      x1: s.x, y1: s.y, x2: t.x, y2: t.y,
      // Label sits 60% of the way toward the described node
      lx: s.x + (t.x - s.x) * 0.6,
      ly: s.y + (t.y - s.y) * 0.6,
      text: l.labels.join(' · '),
      active,
    };
  }).sort((a, b) => Number(a.active) - Number(b.active)),
);

// ---- Pan & zoom (viewBox based) -------------------------------------------
const baseSize = computed(() => 2 * (props.graph.radius + MARGIN));
const view = ref({ x: 0, y: 0, w: 0, h: 0 });

function resetView() {
  const s = baseSize.value;
  view.value = { x: -s / 2, y: -s / 2, w: s, h: s };
}
watch(() => [props.graph, props.centerId], () => { hoverId.value = null; resetView(); }, { immediate: true });

const viewBox = computed(() => `${view.value.x} ${view.value.y} ${view.value.w} ${view.value.h}`);
const svgRef = ref<SVGSVGElement | null>(null);

function zoomAt(factor: number, clientX: number, clientY: number) {
  const svg = svgRef.value;
  if (!svg) return;
  const rect = svg.getBoundingClientRect();
  const v = view.value;
  const w = Math.min(baseSize.value * 2, Math.max(baseSize.value / 6, v.w * factor));
  const f = w / v.w;
  // Keep the point under the cursor fixed (viewBox is square; account for letterboxing)
  const scale = Math.min(rect.width, rect.height) / v.w;
  const ox = (rect.width - v.w * scale) / 2;
  const oy = (rect.height - v.h * scale) / 2;
  const px = v.x + (clientX - rect.left - ox) / scale;
  const py = v.y + (clientY - rect.top - oy) / scale;
  view.value = { x: px - (px - v.x) * f, y: py - (py - v.y) * f, w, h: w };
}

function onWheel(e: WheelEvent) {
  zoomAt(Math.exp(e.deltaY * 0.0015), e.clientX, e.clientY);
}

const pointers = new Map<number, { x: number; y: number }>();
let pinchDist = 0;
let moved = false;

function onPointerDown(e: PointerEvent) {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  moved = false;
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
  }
}

function onPointerMove(e: PointerEvent) {
  const prev = pointers.get(e.pointerId);
  if (!prev || !svgRef.value) return;
  const cur = { x: e.clientX, y: e.clientY };
  pointers.set(e.pointerId, cur);
  if (pointers.size === 1) {
    const dx = cur.x - prev.x, dy = cur.y - prev.y;
    if (!moved && Math.hypot(dx, dy) > 2) {
      moved = true;
      // Capture only once dragging starts, so plain taps still reach nodes.
      svgRef.value.setPointerCapture(e.pointerId);
    }
    const rect = svgRef.value.getBoundingClientRect();
    const scale = Math.min(rect.width, rect.height) / view.value.w;
    view.value = { ...view.value, x: view.value.x - dx / scale, y: view.value.y - dy / scale };
  } else if (pointers.size === 2) {
    moved = true;
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    if (pinchDist > 0) zoomAt(pinchDist / dist, (a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
    pinchDist = dist;
  }
}

function onPointerUp(e: PointerEvent) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
}

function onNodeClick(n: GraphNode) {
  if (moved) return;
  if (n.id === props.centerId) return;
  emit('focus', n.id);
}

function nodeFill(n: GraphNode) {
  return n.person ? getCategoryColor(n.person) : 'transparent';
}

function zoomButton(factor: number) {
  const rect = svgRef.value?.getBoundingClientRect();
  if (rect) zoomAt(factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
}

defineExpose({ resetView });
</script>

<template>
  <div class="graph-wrap">
    <svg
      ref="svgRef"
      class="graph"
      :viewBox="viewBox"
      preserveAspectRatio="xMidYMid meet"
      @wheel.prevent="onWheel"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @pointerleave="hoverId = null"
    >
      <g class="links">
        <g v-for="l in links" :key="l.id" :class="{ dim: !l.active }">
          <line
            :x1="l.x1" :y1="l.y1" :x2="l.x2" :y2="l.y2"
            :stroke="GROUP_COLORS[l.group]"
            :stroke-width="l.active ? 2 : 1.2"
          >
            <title>{{ l.sentences.join('\n') }}</title>
          </line>
        </g>
      </g>

      <g class="nodes">
        <g
          v-for="n in graph.nodes"
          :key="n.id"
          class="node"
          :class="{ center: n.id === centerId, external: !n.person, dim: !activeNeighbours.has(n.id) }"
          :transform="`translate(${n.x},${n.y})`"
          @pointerenter="hoverId = n.id"
          @click="onNodeClick(n)"
        >
          <circle :r="NODE_R[n.depth]" :fill="nodeFill(n)" />
          <text :y="NODE_R[n.depth] + 13" class="node-label" :class="'d' + n.depth">{{ n.name }}</text>
          <title>{{ n.name }}{{ n.person ? '' : ' (not in timeline)' }}</title>
        </g>
      </g>

      <!-- Edge labels drawn last so they sit above nodes -->
      <g class="edge-labels">
        <template v-for="l in links" :key="'lbl-' + l.id">
          <g v-if="l.active" :transform="`translate(${l.lx},${l.ly})`">
            <rect
              :x="-(l.text.length * 3.1 + 6)" y="-8"
              :width="l.text.length * 6.2 + 12" height="16" rx="8"
              :stroke="GROUP_COLORS[l.group]"
              class="pill"
            />
            <text class="pill-text" y="3.5">{{ l.text }}</text>
          </g>
        </template>
      </g>
    </svg>

    <div class="zoom-controls">
      <button class="zoom-btn" title="Zoom in" @click="zoomButton(0.8)"><Plus /></button>
      <button class="zoom-btn" title="Zoom out" @click="zoomButton(1.25)"><Minus /></button>
      <button class="zoom-btn" title="Reset view" @click="resetView"><Maximize /></button>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/variables' as *;

.graph-wrap {
  position: relative;
  width: 100%;
  height: 100%;
}

.graph {
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
  user-select: none;
  cursor: grab;
  &:active { cursor: grabbing; }
}

.links .dim { opacity: 0.25; }
.links line { transition: opacity 0.15s; }

.node {
  cursor: pointer;
  transition: opacity 0.15s;

  circle {
    stroke: $color-fg-secondary;
    stroke-width: 1.5;
  }
  &.center circle {
    stroke: $color-border-highlight;
    stroke-width: 3;
  }
  &.external circle {
    stroke-dasharray: 3 3;
    fill: rgba($color-bg-secondary, 0.6);
  }
  &.dim { opacity: 0.35; }
  &:hover circle { stroke: $color-fg-accent; }
}

.node-label {
  fill: $color-fg-primary;
  font-size: 11px;
  text-anchor: middle;
  paint-order: stroke;
  stroke: $color-bg-primary;
  stroke-width: 3px;
  stroke-linejoin: round;
  pointer-events: none;

  &.d0 { font-size: 14px; font-weight: bold; }
  &.d2 { font-size: 10px; fill: $color-fg-secondary; }
}

.node.external .node-label { font-style: italic; }

.pill {
  fill: $color-bg-primary;
  stroke-width: 1;
}

.pill-text {
  fill: $color-fg-primary;
  font-size: 10px;
  text-anchor: middle;
  pointer-events: none;
}

.zoom-controls {
  position: absolute;
  right: 0.5rem;
  bottom: 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.zoom-btn {
  @include flex-center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 0.375rem;
  border: 1px solid $color-border-main;
  background: rgba($color-bg-secondary, 0.85);
  color: $color-fg-primary;
  cursor: pointer;

  svg { width: 0.9rem; height: 0.9rem; }
  &:hover { color: $color-fg-accent; }
}
</style>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useTimelineStore } from '../stores/timeline';
import type { Person } from '../types';
import { edgeLabel, getRelationshipGraph } from '../utils/relationships';
import { GROUP_COLORS, relationshipGroups, type RelationshipGroup } from '../data/relationshipTypes';
import RelationshipGraph from './RelationshipGraph.vue';

const props = defineProps<{ person: Person }>();

const store = useTimelineStore();
const { relationshipIndex } = storeToRefs(store);

// The graph can be re-centred on a related person without changing the panel's selection.
const focusId = ref(props.person.id);
watch(() => props.person.id, id => { focusId.value = id; });

const depth = ref<1 | 2>(1);
const groups = ref(new Set<RelationshipGroup>(relationshipGroups.map(g => g.key)));
const fullscreen = ref(false);

function toggleGroup(g: RelationshipGroup) {
  const next = new Set(groups.value);
  if (next.has(g)) {
    if (next.size > 1) next.delete(g);
  } else next.add(g);
  groups.value = next;
}

const focusNode = computed(() => relationshipIndex.value.nodes.get(focusId.value));

const graph = computed(() =>
  getRelationshipGraph(relationshipIndex.value, focusId.value, depth.value, groups.value));

/** Groups present on the focused person, so empty filter chips are hidden. */
const availableGroups = computed(() => {
  const present = new Set((relationshipIndex.value.edges.get(focusId.value) ?? []).map(e => e.group));
  return relationshipGroups.filter(g => present.has(g.key));
});

const list = computed(() => {
  const index = relationshipIndex.value;
  const edges = index.edges.get(focusId.value) ?? [];
  return relationshipGroups
    .map(g => ({
      ...g,
      items: edges
        .filter(e => e.group === g.key)
        .map(e => ({ edge: e, label: edgeLabel(index, e), node: index.nodes.get(e.to)! })),
    }))
    .filter(g => g.items.length);
});

function openPerson(id: string) {
  store.jumpToEntity(id);
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') fullscreen.value = false;
}
watch(fullscreen, on => {
  if (on) window.addEventListener('keydown', onKey);
  else window.removeEventListener('keydown', onKey);
});
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="relationships">
    <div class="toolbar">
      <div class="segmented" role="group" aria-label="Relationship depth">
        <button :class="{ on: depth === 1 }" @click="depth = 1">Immediate</button>
        <button :class="{ on: depth === 2 }" @click="depth = 2">Expanded</button>
      </div>
      <div class="chips" v-if="availableGroups.length > 1">
        <button
          v-for="g in availableGroups"
          :key="g.key"
          class="chip"
          :class="{ off: !groups.has(g.key) }"
          :style="{ '--c': GROUP_COLORS[g.key] }"
          @click="toggleGroup(g.key)"
        >{{ g.label }}</button>
      </div>
    </div>

    <div v-if="focusId !== person.id && focusNode" class="refocus">
      <span>Centred on <strong>{{ focusNode.name }}</strong></span>
      <button v-if="focusNode.person" class="link-btn" @click="openPerson(focusId)">Open</button>
      <button class="link-btn" @click="focusId = person.id">Back to {{ person.name }}</button>
    </div>

    <!-- Teleported when full screen so a transformed ancestor can't trap position: fixed -->
    <Teleport to="body" :disabled="!fullscreen">
    <div class="graph-box" :class="{ fullscreen }">
      <div v-if="fullscreen" class="fullscreen-header">
        <span>{{ focusNode?.name }} — Relationships</span>
        <div class="segmented">
          <button :class="{ on: depth === 1 }" @click="depth = 1">Immediate</button>
          <button :class="{ on: depth === 2 }" @click="depth = 2">Expanded</button>
        </div>
      </div>
      <RelationshipGraph :graph="graph" :center-id="focusId" @focus="id => focusId = id" />
      <button class="fs-btn" :title="fullscreen ? 'Exit full screen' : 'Full screen'" @click="fullscreen = !fullscreen">
        <Minimize2 v-if="fullscreen" />
        <Maximize2 v-else />
      </button>
    </div>
    </Teleport>
    <p class="hint">Tap a person to centre the graph on them. Dashed circles are people not yet on the timeline.</p>

    <div v-for="g in list" :key="g.key" class="rel-group">
      <h3 class="section-title" :style="{ borderColor: GROUP_COLORS[g.key] }">{{ g.label }}</h3>
      <ul class="rel-list">
        <li v-for="item in g.items" :key="item.edge.to + item.edge.type" class="rel-item">
          <div class="rel-line">
            <span class="rel-label">{{ item.label }}</span>
            <button v-if="item.node.person" class="rel-name linked" @click="openPerson(item.node.id)">{{ item.node.name }}</button>
            <span v-else class="rel-name">{{ item.node.name }}</span>
            <a v-if="item.edge.url" :href="item.edge.url" target="_blank" class="ref-link" title="Read Reference">
              <Link class="ref-icon" />
            </a>
          </div>
          <p v-if="item.edge.note" class="rel-note">{{ item.edge.note }}</p>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/variables' as *;

.relationships > * + * { margin-top: 1rem; }

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  justify-content: space-between;
}

.segmented {
  display: inline-flex;
  border: 1px solid $color-border-main;
  border-radius: 0.375rem;
  overflow: hidden;

  button {
    padding: 0.25rem 0.625rem;
    font-size: $font-size-xs;
    background: transparent;
    color: $color-fg-secondary;
    border: 0;
    cursor: pointer;
    &.on { background: $color-bg-secondary; color: $color-fg-primary; }
  }
}

.chips { display: flex; flex-wrap: wrap; gap: 0.25rem; }

.chip {
  font-size: $font-size-xxs;
  padding: 0.125rem 0.5rem;
  border-radius: 9999px;
  border: 1px solid var(--c);
  background: color-mix(in srgb, var(--c) 25%, transparent);
  color: $color-fg-primary;
  cursor: pointer;
  &.off { background: transparent; color: $color-fg-secondary; opacity: 0.6; }
}

.refocus {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: center;
  font-size: $font-size-xs;
  color: $color-fg-secondary;
  strong { color: $color-fg-primary; }
}

.link-btn {
  background: none;
  border: 0;
  padding: 0;
  color: $color-fg-accent;
  font-size: $font-size-xs;
  cursor: pointer;
  &:hover { text-decoration: underline; }
}

.graph-box {
  position: relative;
  height: 22rem;
  border: 1px solid $color-border-main;
  border-radius: 0.5rem;
  background: rgba($color-black, 0.15);
  overflow: hidden;

  &.fullscreen {
    position: fixed;
    inset: 0;
    z-index: 100;
    height: auto;
    border-radius: 0;
    background: $color-bg-primary;
    display: flex;
    flex-direction: column;
    > :nth-child(2) { flex: 1; min-height: 0; }
  }
}

.fullscreen-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.75rem 3.5rem 0.75rem 1rem;
  border-bottom: 1px solid $color-border-main;
  color: $color-fg-primary;
  font-weight: 600;
}

.fs-btn {
  @include flex-center;
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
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

.hint {
  font-size: $font-size-xxs;
  color: $color-fg-secondary;
  margin-top: 0.375rem;
}

.section-title {
  font-size: $font-size-xs;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: $color-fg-secondary;
  font-weight: bold;
  margin-bottom: 0.5rem;
  border-bottom: 2px solid $color-border-main;
  padding-bottom: 0.375rem;
}

.rel-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.rel-line {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.rel-label {
  font-size: $font-size-xs;
  color: $color-fg-accent;
  min-width: 6.5rem;
}

.rel-name {
  font-size: $font-size-sm;
  color: $color-fg-primary;
  font-style: italic;

  &.linked {
    font-style: normal;
    background: none;
    border: 0;
    padding: 0;
    cursor: pointer;
    text-decoration: underline;
    text-decoration-color: rgba($color-fg-secondary, 0.4);
    text-underline-offset: 3px;
    &:hover { color: $color-fg-accent; }
  }
}

.rel-note {
  font-size: $font-size-xs;
  color: $color-fg-secondary;
  margin: 0.125rem 0 0 7rem;

  @media (max-width: 400px) { margin-left: 0; }
}

.ref-link {
  color: $color-fg-secondary;
  &:hover { color: $color-fg-accent; }
}
.ref-icon { height: $font-size-sm; }
</style>

<script setup lang="ts">
import { useTimelineStore } from '../stores/timeline';
import { storeToRefs } from 'pinia';
import { formatDateWithCertainty } from '../utils/time';
import { getCategoryColor } from '../utils/colors';
import type { Person, TimelineEvent } from '../types';
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { hasRelationships } from '../utils/relationships';
import RelationshipsTab from './RelationshipsTab.vue';


const store = useTimelineStore();
const { selectedEntity, relationshipIndex } = storeToRefs(store);

// Tabs (people only)
type Tab = 'events' | 'relationships';
const activeTab = ref<Tab>('events');
const showRelationships = computed(() =>
  !!selectedEntity.value && isPerson(selectedEntity.value) &&
  hasRelationships(relationshipIndex.value, selectedEntity.value.id));
// Stay on Relationships when moving between related people; fall back otherwise.
watch(showRelationships, show => { if (!show) activeTab.value = 'events'; });

function close() {
  store.selectEntity(null);
}

function isPerson(entity: any): entity is Person {
  return 'born' in entity;
}

function isGlobalEvent(entity: any): entity is TimelineEvent {
  return 'startDate' in entity;
}

function getDotStyle(entity: any) {
    return { backgroundColor: getCategoryColor(entity) };
}

// Bottom-sheet drag behavior (mobile, < 768px)
const SNAP_PEEK = 0.30;
const SNAP_HALF = 0.55;
const SNAP_FULL = 0.90;
const FLING_VELOCITY = 0.5; // px/ms — signed speed threshold to count as a fling
const CLOSE_VELOCITY = 0.7; // px/ms — downward fling that dismisses outright
const CLOSE_THRESHOLD = 0.6; // released below 60% of peek height → close

const isMobile = ref(false);
const panelHeight = ref<number | null>(null);
const isDragging = ref(false);
const panelRef = ref<HTMLElement | null>(null);

let dragStartY = 0;
let dragStartHeight = 0;
let sampleY = 0;
let sampleTime = 0;

function checkMobile() {
  isMobile.value = window.innerWidth < 768;
}

function getSnaps() {
  const vh = window.innerHeight;
  return { peek: vh * SNAP_PEEK, half: vh * SNAP_HALF, full: vh * SNAP_FULL };
}

function nearestSnap(h: number) {
  const { peek, half, full } = getSnaps();
  return [peek, half, full].reduce((a, b) => Math.abs(b - h) < Math.abs(a - h) ? b : a);
}

function onDragStart(e: TouchEvent) {
  if (!isMobile.value || !panelRef.value) return;
  const touch = e.touches[0];
  if (!touch) return;
  dragStartY = touch.clientY;
  dragStartHeight = panelRef.value.getBoundingClientRect().height;
  sampleY = touch.clientY;
  sampleTime = Date.now();
  isDragging.value = true;
}

function onDragMove(e: TouchEvent) {
  if (!isDragging.value) return;
  const touch = e.touches[0];
  if (!touch) return;
  const deltaY = touch.clientY - dragStartY;
  const newHeight = dragStartHeight - deltaY;
  const { full } = getSnaps();
  panelHeight.value = Math.max(60, Math.min(full, newHeight));
  const now = Date.now();
  if (now - sampleTime > 30) {
    sampleY = touch.clientY;
    sampleTime = now;
  }
}

function onDragEnd(e: TouchEvent) {
  if (!isDragging.value) return;
  isDragging.value = false;

  const endY = e.changedTouches[0]?.clientY ?? sampleY;
  const endTime = Date.now();
  const dt = Math.max(1, endTime - sampleTime);
  const dy = endY - sampleY;
  const velocity = -dy / dt; // positive = upward swipe = panel growing

  const { peek, half, full } = getSnaps();
  const h = panelHeight.value ?? half;

  if (velocity < -CLOSE_VELOCITY) { close(); return; }
  if (velocity > FLING_VELOCITY) {
    panelHeight.value = h < half ? half : full;
    return;
  }
  if (velocity < -FLING_VELOCITY) {
    if (h > half) panelHeight.value = half;
    else if (h > peek) panelHeight.value = peek;
    else close();
    return;
  }
  if (h < peek * CLOSE_THRESHOLD) { close(); return; }
  panelHeight.value = nearestSnap(h);
}

const panelStyle = computed(() => {
  if (!isMobile.value) return undefined;
  const fallback = typeof window !== 'undefined' ? window.innerHeight * SNAP_HALF : 0;
  const h = panelHeight.value ?? fallback;
  return {
    height: `${h}px`,
    maxHeight: 'none',
    transition: isDragging.value
      ? 'none'
      : 'transform 300ms ease-in-out, height 280ms cubic-bezier(0.32, 0.72, 0, 1)',
    willChange: isDragging.value ? 'height' : 'auto',
  };
});

watch(selectedEntity, (val) => {
  if (val && isMobile.value) {
    panelHeight.value = window.innerHeight * SNAP_HALF;
  }
});

function onAfterLeave() {
  panelHeight.value = null;
}

onMounted(() => {
  checkMobile();
  window.addEventListener('resize', checkMobile);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', checkMobile);
});
</script>

<template>
  <Transition
    enter-active-class="panel-transition-enter-active"
    enter-from-class="panel-transition-enter-from"
    enter-to-class="panel-transition-enter-to"
    leave-active-class="panel-transition-leave-active"
    leave-from-class="panel-transition-leave-from"
    leave-to-class="panel-transition-leave-to"
    @after-leave="onAfterLeave"
  >
    <div
      v-if="selectedEntity"
      ref="panelRef"
      :style="panelStyle"
      class="side-panel linen-texture"
    >
      <!-- Drag handle (mobile only via CSS) -->
      <div
        class="drag-handle"
        @touchstart.passive="onDragStart"
        @touchmove.passive="onDragMove"
        @touchend.passive="onDragEnd"
        @touchcancel.passive="onDragEnd"
      >
        <div class="drag-handle-bar"></div>
      </div>

      <!-- Header (draggable on mobile) -->
      <div
        class="panel-header"
        @touchstart.passive="onDragStart"
        @touchmove.passive="onDragMove"
        @touchend.passive="onDragEnd"
        @touchcancel.passive="onDragEnd"
      >
        <div>
          <h2 class="panel-title">
            {{ isPerson(selectedEntity) ? selectedEntity.name : selectedEntity.title }}
            <Check v-if="selectedEntity.verified" class="verified-icon-lg" />
          </h2>
          <p class="panel-dates">
            <span v-if="isPerson(selectedEntity)">
              {{ formatDateWithCertainty(selectedEntity.born, selectedEntity.bornCertainty) }}
              <span v-if="selectedEntity.died !== undefined">
                  – {{ formatDateWithCertainty(selectedEntity.died, selectedEntity.diedCertainty) }}
              </span>
              <span v-else-if="selectedEntity.living">
                  – Present
              </span>
            </span>
            <span v-else>
               {{ formatDateWithCertainty(selectedEntity.startDate, selectedEntity.startDateCertainty) }}
               <span v-if="selectedEntity.endDate !== undefined">
                  – {{ formatDateWithCertainty(selectedEntity.endDate, selectedEntity.endDateCertainty) }}
               </span>
               <span v-else-if="selectedEntity.ongoing">
                 – Present
               </span>
            </span>
          </p>
        </div>
        <button @click="close" class="icon-btn" @touchstart.stop @touchmove.stop @touchend.stop>
          <X class="close-icon" />
        </button>
      </div>

      <div v-if="showRelationships" class="panel-tabs" role="tablist">
        <button role="tab" :aria-selected="activeTab === 'events'" :class="{ on: activeTab === 'events' }" @click="activeTab = 'events'">Life Events</button>
        <button role="tab" :aria-selected="activeTab === 'relationships'" :class="{ on: activeTab === 'relationships' }" @click="activeTab = 'relationships'">Relationships</button>
      </div>

      <!-- Relationships tab -->
      <div v-if="showRelationships && activeTab === 'relationships' && isPerson(selectedEntity)" class="panel-content custom-scrollbar">
        <RelationshipsTab :person="selectedEntity" />
      </div>

      <!-- Content -->
      <div v-else class="panel-content custom-scrollbar">

        <img v-if="isPerson(selectedEntity) && selectedEntity.imageUrl" :src="selectedEntity.imageUrl" class="person-image" />
        <img v-if="isGlobalEvent(selectedEntity) && selectedEntity.imageUrl" :src="selectedEntity.imageUrl" class="event-image" />

        <p class="entity-desc" v-if="isPerson(selectedEntity) && selectedEntity.description">{{ selectedEntity.description }}
          <a v-if="selectedEntity.url" :href="selectedEntity.url" target="_blank" class="ref-link" title="Read Reference">
            <Link class="ref-icon" />
          </a>
        </p>

        <!-- Life Events for Person -->
        <div v-if="isPerson(selectedEntity)">
           <h3 class="section-title">Life Events</h3>
           <div class="events-list">
              <div v-for="(event, idx) in selectedEntity.lifeEvents" :key="idx" class="event-item">
                <div class="timeline-dot" :style="getDotStyle(selectedEntity)"></div>
                <div>
                  <div class="event-header" v-if="event.startDate !== undefined">
                    <h4 class="event-year">{{ formatDateWithCertainty(event.startDate, event.startDateCertainty) }}</h4>
                    <span class="event-age" v-if="event.startDate - selectedEntity.born >= 0">Age {{ event.startDate - selectedEntity.born }}</span>
                  </div>
                  <p class="event-title">
                    {{ event.title }}
                    <a v-if="event.url" :href="event.url" target="_blank" class="ref-link" title="Read Reference">
                      <Link class="ref-icon" />
                    </a>
                  </p>
                  
                  <p v-if="event.description" class="event-desc">{{ event.description }}</p>
                  <p v-if="event.location" class="event-location">
                    <MapPin class="location-icon" />
                    {{ event.location }}
                  </p>
                  <img v-if="event.imageUrl" :src="event.imageUrl" class="subevent-image" alt="Event Image" />
                </div>
              </div>
           </div>
        </div>
        
        <!-- Description for Global Event -->
        <div v-else>
           <p class="entity-desc" v-if="selectedEntity.description">{{ selectedEntity.description }}</p>
           
           <!-- Sub Events -->
           <div v-if="selectedEntity.subEvents && selectedEntity.subEvents.length > 0" class="sub-events-section">
               <h3 class="section-title">Events</h3>
               <div class="events-list">
                  <div v-for="(event, idx) in selectedEntity.subEvents" :key="idx" class="event-item">
                    <div class="timeline-dot sub-dot" :style="getDotStyle(selectedEntity)"></div>
                    <div>
                      <div class="event-header" v-if="event.startDate !== undefined">
                        <h4 class="event-year">{{ formatDateWithCertainty(event.startDate, event.startDateCertainty) }}</h4>
                        <span class="event-age" v-if="event.startDate - selectedEntity.startDate >= 0">+{{ event.startDate - selectedEntity.startDate }} yrs</span>
                      </div>
                      <p class="event-title">
                        {{ event.title }}
                        <a v-if="event.url" :href="event.url" target="_blank" class="ref-link" title="Read Reference">
                          <Link class="ref-icon" />
                        </a>
                      </p>
                      
                      <p v-if="event.description" class="event-desc">{{ event.description }}</p>
                      <p v-if="event.location" class="event-location">
                        <MapPin class="location-icon" />
                        {{ event.location }}
                      </p>
                      <img v-if="event.imageUrl" :src="event.imageUrl" class="subevent-image" alt="Event Image" />
                    </div>
                  </div>
               </div>
           </div>
        </div>
      </div>
      
    </div>
  </Transition>
</template>

<style scoped lang="scss">
@use '@/styles/variables' as *;

.side-panel {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  height: auto;
  border-top: 1px solid $color-border-main;
  max-width: 100%;
  border-top-left-radius: 0.75rem;
  border-top-right-radius: 0.75rem;
  background-color: $color-bg-primary;
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
  z-index: 50;
  display: flex;
  flex-direction: column;

  @media (min-width: 768px) {
    top: 0;
    bottom: 0;
    left: auto;
    right: 0;
    max-height: none;
    height: auto;
    width: 100%;
    max-width: 28rem;
    border-left: 1px solid $color-border-main;
    border-top: 0;
    border-radius: 0;
  }
}

.drag-handle {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 0.5rem 0 0.25rem;
  background-color: rgba($color-bg-secondary, 0.3);
  touch-action: none;
  cursor: grab;
  flex-shrink: 0;

  &:active { cursor: grabbing; }

  @media (min-width: 768px) {
    display: none;
  }
}

.drag-handle-bar {
  width: 2.5rem;
  height: 0.25rem;
  background-color: rgba($color-fg-secondary, 0.4);
  border-radius: 9999px;
}

.panel-transition-enter-active,
.panel-transition-leave-active {
  transition: transform 300ms ease-in-out;
  @media (min-width: 640px) {
    transition-duration: 500ms;
  }
}

.panel-transition-enter-from,
.panel-transition-leave-to {
  transform: translateY(100%);
  @media (min-width: 768px) {
    transform: translateY(0) translateX(100%);
  }
}

.panel-transition-enter-to,
.panel-transition-leave-from {
  transform: translateY(0);
  @media (min-width: 768px) {
    transform: translateY(0) translateX(0);
  }
}


.panel-header {
  padding: 0.5rem 1.5rem;
  border-bottom: 1px solid $color-border-main;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  background-color: rgba($color-bg-secondary, 0.3);
  touch-action: none;
  flex-shrink: 0;

  @media (min-width: 768px) {
    touch-action: auto;
  }
}

.panel-title {
  font-size: $font-size-2xl;
  font-weight: bold;
  color: $color-fg-primary;
  margin-bottom: 0.25rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.verified-icon-lg {
  color: $color-fg-secondary;
  height: $font-size-base;
}

.ref-link {
  color: $color-fg-secondary;
  transition: color 0.15s;
  &:hover { color: $color-fg-accent; }
}

.ref-icon {
  height: $font-size-base;
}

.panel-dates {
  color: $color-fg-accent;
  font-size: $font-size-sm;
}


.close-icon {
  height: 1.5rem; // w-6 h-6
  width: 1.5rem;
}


.panel-tabs {
  display: flex;
  gap: 1.25rem;
  padding: 0 1.5rem;
  border-bottom: 1px solid $color-border-main;
  flex-shrink: 0;

  button {
    background: none;
    border: 0;
    border-bottom: 2px solid transparent;
    padding: 0.5rem 0;
    margin-bottom: -1px;
    font-size: $font-size-sm;
    color: $color-fg-secondary;
    cursor: pointer;

    &:hover { color: $color-fg-primary; }
    &.on {
      color: $color-fg-primary;
      border-bottom-color: $color-fg-accent;
    }
  }
}

.panel-content {
  flex: 1;
  overflow-y: auto;
  padding: 1.5rem;
  > * + * { margin-top: 1.5rem; }
}

.section-title {
  font-size: $font-size-xs;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: $color-fg-secondary;
  font-weight: bold;
  margin-bottom: 1rem;
  border-bottom: 1px solid $color-border-main;
  padding-bottom: 0.5rem;
}

.events-list {
  position: relative;
  border-left: 2px solid $color-border-main;
  padding-left: 1rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.event-item {
  position: relative;
}

.timeline-dot {
  position: absolute;
  left: -23px; 
  top: 0.25rem;
  height: 0.75rem;
  width: 0.75rem;
  border-radius: 9999px;
}

.event-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 0.25rem;
}

.event-year {
  font-size: $font-size-sm;
  font-weight: 600;
  color: $color-fg-primary;
}

.event-age {
  font-size: $font-size-xs;
  color: $color-fg-secondary;
}

.event-title {
  color: $color-fg-primary;
  font-size: $font-size-base;
  line-height: 1.625;
  font-weight: 500;
}

.event-desc {
  color: $color-fg-secondary;
  font-size: $font-size-sm;
  margin-top: 0.25rem;
  margin-bottom: 0.25rem;
  white-space: pre-wrap;
}

.event-location {
  margin-top: 0.5rem;
  font-size: $font-size-xs;
  color: $color-fg-accent;
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.location-icon {
  width: 0.75rem;
  height: 0.75rem;
}

.entity-desc {
  color: $color-fg-secondary;
  white-space: pre-wrap;
  font-size: $font-size-sm;
  margin-top: 0;
}

.sub-events-section {
  margin-top: 1.5rem;
}

.person-image, .event-image, .subevent-image {
  -webkit-mask-image: radial-gradient(ellipse at center, black 5%, transparent 80%);
  mask-image: radial-gradient(ellipse at center, black 5%, transparent 80%);
  filter: sepia(0.3);
}


.person-image {
  width: 33%;
  aspect-ratio: 1;
  margin: 0 0 1rem 1rem;
  float: right;
  object-fit: cover;
  object-position: center;
}

.event-image {
  width: 100%;
  max-width: 200px;
  height: auto;
  border-radius: 0.25rem;
  margin-top: 0.5rem;
  margin-bottom: 0.5rem;
  display: block;
}

.subevent-image {
  width: 75%;
  height: auto;
  border-radius: 0.25rem;
  margin-top: 0.5rem;
  margin-bottom: 0.5rem;
  display: block;
}
</style>

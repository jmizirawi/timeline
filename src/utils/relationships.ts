import type { Gender, Person, Relationship } from '../types';
import {
    relationshipAliases,
    relationshipTypes,
    type RelationshipGroup,
    type RelationshipTypeDef,
    type RelationshipTypeKey,
} from '../data/relationshipTypes';

export interface RelNode {
    /** Dataset person id, or `ext:<key>` for people not in the dataset. */
    id: string;
    name: string;
    gender?: Gender;
    person?: Person;
}

/** A relationship seen from `from`'s point of view: `to` is `from`'s <type>. */
export interface RelEdge {
    from: string;
    to: string;
    type: RelationshipTypeKey;
    group: RelationshipGroup;
    note?: string;
    url?: string;
    /** True when this edge is the automatic reverse of a stored relationship. */
    derived: boolean;
}

export interface RelationshipIndex {
    nodes: Map<string, RelNode>;
    edges: Map<string, RelEdge[]>;
}

const typeDefs: Record<string, RelationshipTypeDef> = relationshipTypes;

export function slugify(s: string): string {
    return s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-');
}

function resolveType(raw: string): { type: RelationshipTypeKey; gender?: Gender } | null {
    if (raw in typeDefs) return { type: raw as RelationshipTypeKey };
    const alias = relationshipAliases[raw];
    return alias ? { type: alias.type, gender: alias.gender } : null;
}

function externalId(rel: Relationship): string {
    return `ext:${rel.key ?? slugify(rel.name ?? '')}`;
}

export function getLabel(type: RelationshipTypeKey, describedGender?: Gender): string {
    const def: RelationshipTypeDef = relationshipTypes[type];
    if (describedGender === 'male' && def.male) return def.male;
    if (describedGender === 'female' && def.female) return def.female;
    return def.label;
}

/** Label for an edge: what `edge.to` is to `edge.from`. */
export function edgeLabel(index: RelationshipIndex, edge: RelEdge): string {
    return getLabel(edge.type, index.nodes.get(edge.to)?.gender);
}

/** Returns human-readable problems with the relationship data (unknown types, dangling ids, …). */
export function validateRelationships(people: Person[]): string[] {
    const errors: string[] = [];
    const ids = new Set(people.map(p => p.id));
    for (const [key, def] of Object.entries(typeDefs)) {
        const inv = typeDefs[def.inverse];
        if (!inv) errors.push(`Relationship type "${key}" has unknown inverse "${def.inverse}"`);
        else if (inv.inverse !== key) errors.push(`Relationship type "${key}" ↔ "${def.inverse}" inverses do not match`);
    }
    for (const p of people) {
        for (const rel of p.relationships ?? []) {
            const where = `${p.id} → ${rel.personId ?? rel.name ?? '?'}`;
            if (!resolveType(rel.type)) errors.push(`${where}: unknown relationship type "${rel.type}"`);
            if (rel.personId && rel.name) errors.push(`${where}: use either personId or name, not both`);
            if (!rel.personId && !rel.name) errors.push(`${p.id}: relationship "${rel.type}" needs personId or name`);
            if (rel.personId && !ids.has(rel.personId)) errors.push(`${where}: personId "${rel.personId}" not found`);
            if (rel.personId === p.id) errors.push(`${where}: relationship to self`);
            if (!rel.personId && rel.name && ids.has(rel.key ?? slugify(rel.name))) {
                errors.push(`${where}: "${rel.key ?? slugify(rel.name)}" is a dataset id — use personId (or a distinct key if it's a different person)`);
            }
        }
    }
    return errors;
}

export function buildRelationshipIndex(people: Person[]): RelationshipIndex {
    const nodes = new Map<string, RelNode>();
    const edges = new Map<string, RelEdge[]>();
    const seen = new Set<string>();

    for (const p of people) {
        if (p.relationships?.length) nodes.set(p.id, { id: p.id, name: p.name, gender: p.gender, person: p });
    }
    const byId = new Map(people.map(p => [p.id, p]));

    function ensureNode(id: string, rel: Relationship, impliedGender?: Gender) {
        const existing = nodes.get(id);
        if (existing) {
            existing.gender ??= rel.gender ?? impliedGender;
            return;
        }
        const person = rel.personId ? byId.get(rel.personId) : undefined;
        nodes.set(id, {
            id,
            name: person?.name ?? rel.name ?? id,
            gender: person?.gender ?? rel.gender ?? impliedGender,
            person,
        });
    }

    function addEdge(edge: RelEdge) {
        const k = `${edge.from}|${edge.to}|${edge.type}`;
        if (seen.has(k)) {
            // Prefer stored over derived data for notes and links.
            if (!edge.derived) {
                const list = edges.get(edge.from)!;
                const i = list.findIndex(e => e.to === edge.to && e.type === edge.type);
                if (i >= 0 && list[i]!.derived) list[i] = edge;
            }
            return;
        }
        seen.add(k);
        if (!edges.has(edge.from)) edges.set(edge.from, []);
        edges.get(edge.from)!.push(edge);
    }

    for (const p of people) {
        for (const rel of p.relationships ?? []) {
            const resolved = resolveType(rel.type);
            if (!resolved || (!rel.personId && !rel.name)) continue;
            if (rel.personId && !byId.has(rel.personId)) continue;
            const otherId = rel.personId ?? externalId(rel);
            ensureNode(otherId, rel, resolved.gender);
            const def = relationshipTypes[resolved.type];
            const inverse = def.inverse as RelationshipTypeKey;
            addEdge({ from: p.id, to: otherId, type: resolved.type, group: def.group, note: rel.note, url: rel.url, derived: false });
            addEdge({ from: otherId, to: p.id, type: inverse, group: relationshipTypes[inverse].group, note: rel.note, url: rel.url, derived: true });
        }
    }
    return { nodes, edges };
}

export function hasRelationships(index: RelationshipIndex, id: string): boolean {
    return (index.edges.get(id)?.length ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Graph extraction & layout

export interface GraphNode extends RelNode {
    depth: 0 | 1 | 2;
    x: number;
    y: number;
    /** Depth-1 node this node was reached through (depth 2 only). */
    via?: string;
}

export interface GraphLink {
    id: string;
    /** Node nearer the centre. */
    source: string;
    /** Node the labels describe. */
    target: string;
    labels: string[];
    group: RelationshipGroup;
    /** Tooltip lines, e.g. "David — Wife: Michal". */
    sentences: string[];
}

export interface RelationshipGraph {
    nodes: GraphNode[];
    links: GraphLink[];
    radius: number;
}

const GROUP_ORDER: RelationshipGroup[] = ['family', 'marriage', 'associate', 'adversary'];
const MIN_ARC = 62;

function sortEdges(list: RelEdge[]): RelEdge[] {
    const typeOrder = Object.keys(relationshipTypes);
    return [...list].sort((a, b) =>
        GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) ||
        typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type));
}

/**
 * Builds a radial graph around `centerId`. depth 1 = immediate relationships,
 * depth 2 = also every relationship of the immediately related people.
 */
export function getRelationshipGraph(
    index: RelationshipIndex,
    centerId: string,
    depth: 1 | 2,
    groups: Set<RelationshipGroup>,
): RelationshipGraph {
    const center = index.nodes.get(centerId);
    if (!center) return { nodes: [], links: [], radius: 0 };

    const filtered = (id: string) => sortEdges((index.edges.get(id) ?? []).filter(e => groups.has(e.group)));

    // Ring 1
    const ring1: string[] = [];
    for (const e of filtered(centerId)) if (!ring1.includes(e.to)) ring1.push(e.to);

    // Ring 2, grouped by the ring-1 node it is reached through
    const placed = new Set([centerId, ...ring1]);
    const children = new Map<string, string[]>();
    const usedEdges: RelEdge[] = [...filtered(centerId)];
    if (depth === 2) {
        for (const id of ring1) {
            const kids: string[] = [];
            for (const e of filtered(id)) {
                usedEdges.push(e);
                if (!placed.has(e.to)) {
                    placed.add(e.to);
                    kids.push(e.to);
                }
            }
            children.set(id, kids);
        }
    }

    // Layout: each ring-1 node gets an angular sector proportional to its subtree size.
    const ring2Count = [...children.values()].reduce((n, k) => n + k.length, 0);
    const r1 = Math.max(130, (ring1.length * MIN_ARC) / (2 * Math.PI));
    const r2 = Math.max(r1 + 140, (ring2Count * MIN_ARC * 0.85) / (2 * Math.PI));
    const weights = ring1.map(id => Math.max(1, children.get(id)?.length ?? 0));
    const total = weights.reduce((a, b) => a + b, 0) || 1;

    const nodes: GraphNode[] = [{ ...center, depth: 0, x: 0, y: 0 }];
    let angle = -Math.PI / 2 - (weights[0]! / total) * Math.PI; // first node at the top
    ring1.forEach((id, i) => {
        const sector = (weights[i]! / total) * 2 * Math.PI;
        const mid = angle + sector / 2;
        nodes.push({ ...index.nodes.get(id)!, depth: 1, x: r1 * Math.cos(mid), y: r1 * Math.sin(mid) });
        const kids = children.get(id) ?? [];
        kids.forEach((kid, j) => {
            const a = angle + (sector * (j + 0.5)) / kids.length;
            nodes.push({ ...index.nodes.get(kid)!, depth: 2, via: id, x: r2 * Math.cos(a), y: r2 * Math.sin(a) });
        });
        angle += sector;
    });

    // Links: merge all edges between the same pair; orient away from the centre.
    const depthOf = new Map(nodes.map(n => [n.id, n.depth]));
    const links = new Map<string, GraphLink>();
    for (const e of usedEdges) {
        if (!depthOf.has(e.from) || !depthOf.has(e.to)) continue;
        const outward = depthOf.get(e.to)! >= depthOf.get(e.from)!;
        const [source, target] = outward ? [e.from, e.to] : [e.to, e.from];
        const id = [e.from, e.to].sort().join('~');
        // Express the relation as "what target is to source".
        const type = outward ? e.type : (relationshipTypes[e.type].inverse as RelationshipTypeKey);
        const label = getLabel(type, index.nodes.get(target)?.gender);
        const sentence = `${index.nodes.get(source)!.name} — ${label}: ${index.nodes.get(target)!.name}`;
        const link = links.get(id) ?? { id, source, target, labels: [], sentences: [], group: e.group };
        if (link.source === source && !link.labels.includes(label)) {
            link.labels.push(label);
            link.sentences.push(sentence);
        }
        links.set(id, link);
    }

    return { nodes, links: [...links.values()], radius: depth === 2 && ring2Count ? r2 : r1 };
}

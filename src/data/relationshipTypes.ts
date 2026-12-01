import type { Gender } from '../types';

export type RelationshipGroup = 'family' | 'marriage' | 'associate' | 'adversary';

export interface RelationshipTypeDef {
    /** Label as it reads in the subject's list ("David — Father: Jesse"). */
    label: string;
    /** Label when the described person is male / female. */
    male?: string;
    female?: string;
    /** Type key of the reverse relationship. */
    inverse: string;
    group: RelationshipGroup;
}

/**
 * Relationship type registry. `label` describes the OTHER person from the
 * subject's point of view. To add a type, add an entry here together with its
 * inverse (a symmetric type is its own inverse).
 */
export const relationshipTypes = {
    // Family
    parent: { label: 'Parent', male: 'Father', female: 'Mother', inverse: 'child', group: 'family' },
    child: { label: 'Child', male: 'Son', female: 'Daughter', inverse: 'parent', group: 'family' },
    sibling: { label: 'Sibling', male: 'Brother', female: 'Sister', inverse: 'sibling', group: 'family' },
    'half-sibling': { label: 'Half Sibling', male: 'Half Brother', female: 'Half Sister', inverse: 'half-sibling', group: 'family' },
    grandparent: { label: 'Grandparent', male: 'Grandfather', female: 'Grandmother', inverse: 'grandchild', group: 'family' },
    grandchild: { label: 'Grandchild', male: 'Grandson', female: 'Granddaughter', inverse: 'grandparent', group: 'family' },
    'uncle-aunt': { label: 'Uncle / Aunt', male: 'Uncle', female: 'Aunt', inverse: 'nephew-niece', group: 'family' },
    'nephew-niece': { label: 'Nephew / Niece', male: 'Nephew', female: 'Niece', inverse: 'uncle-aunt', group: 'family' },
    'parent-in-law': { label: 'Parent-in-law', male: 'Father-in-law', female: 'Mother-in-law', inverse: 'child-in-law', group: 'family' },
    'child-in-law': { label: 'Child-in-law', male: 'Son-in-law', female: 'Daughter-in-law', inverse: 'parent-in-law', group: 'family' },
    'sibling-in-law': { label: 'Sibling-in-law', male: 'Brother-in-law', female: 'Sister-in-law', inverse: 'sibling-in-law', group: 'family' },
    ancestor: { label: 'Ancestor', inverse: 'descendant', group: 'family' },
    descendant: { label: 'Descendant', inverse: 'ancestor', group: 'family' },

    // Marriage & relations
    spouse: { label: 'Spouse', male: 'Husband', female: 'Wife', inverse: 'spouse', group: 'marriage' },
    'former-spouse': { label: 'Former Spouse', male: 'Former Husband', female: 'Former Wife', inverse: 'former-spouse', group: 'marriage' },
    concubine: { label: 'Concubine', inverse: 'concubine-of', group: 'marriage' },
    'concubine-of': { label: 'Concubine Of', inverse: 'concubine', group: 'marriage' },
    'relations-with': { label: 'Had Relations With', inverse: 'relations-with', group: 'marriage' },

    // Associates
    friend: { label: 'Friend', inverse: 'friend', group: 'associate' },
    prophet: { label: 'Prophet', inverse: 'prophesied-to', group: 'associate' },
    'prophesied-to': { label: 'Prophesied To', inverse: 'prophet', group: 'associate' },
    'anointed-by': { label: 'Anointed By', inverse: 'anointed', group: 'associate' },
    anointed: { label: 'Anointed', inverse: 'anointed-by', group: 'associate' },
    adviser: { label: 'Adviser', inverse: 'advised', group: 'associate' },
    advised: { label: 'Advised', inverse: 'adviser', group: 'associate' },
    'army-chief': { label: 'Army Chief', inverse: 'army-chief-for', group: 'associate' },
    'army-chief-for': { label: 'Army Chief For', inverse: 'army-chief', group: 'associate' },
    priest: { label: 'Priest', inverse: 'served-as-priest-for', group: 'associate' },
    'served-as-priest-for': { label: 'Served as Priest For', inverse: 'priest', group: 'associate' },
    'mighty-man': { label: 'Mighty Man', inverse: 'served-as-mighty-man-of', group: 'associate' },
    'served-as-mighty-man-of': { label: 'Mighty Man Of', inverse: 'mighty-man', group: 'associate' },
    benefactor: { label: 'Benefactor', inverse: 'showed-kindness-to', group: 'associate' },
    'showed-kindness-to': { label: 'Showed Kindness To', inverse: 'benefactor', group: 'associate' },

    // Adversaries
    enemy: { label: 'Enemy', inverse: 'enemy', group: 'adversary' },
    rival: { label: 'Rival', inverse: 'rival', group: 'adversary' },
    killed: { label: 'Killed', inverse: 'killed-by', group: 'adversary' },
    'killed-by': { label: 'Killed By', inverse: 'killed', group: 'adversary' },
    'had-killed': { label: 'Had Killed', inverse: 'killed-on-orders-of', group: 'adversary' },
    'killed-on-orders-of': { label: 'Killed on Orders Of', inverse: 'had-killed', group: 'adversary' },
} satisfies Record<string, RelationshipTypeDef>;

export type RelationshipTypeKey = keyof typeof relationshipTypes;

/** Readable aliases for use in YAML. Each maps to a registry type and implies the other person's gender. */
export const relationshipAliases: Record<string, { type: RelationshipTypeKey; gender: Gender }> = {
    father: { type: 'parent', gender: 'male' },
    mother: { type: 'parent', gender: 'female' },
    son: { type: 'child', gender: 'male' },
    daughter: { type: 'child', gender: 'female' },
    brother: { type: 'sibling', gender: 'male' },
    sister: { type: 'sibling', gender: 'female' },
    'half-brother': { type: 'half-sibling', gender: 'male' },
    'half-sister': { type: 'half-sibling', gender: 'female' },
    husband: { type: 'spouse', gender: 'male' },
    wife: { type: 'spouse', gender: 'female' },
    'father-in-law': { type: 'parent-in-law', gender: 'male' },
    'mother-in-law': { type: 'parent-in-law', gender: 'female' },
    'son-in-law': { type: 'child-in-law', gender: 'male' },
    'daughter-in-law': { type: 'child-in-law', gender: 'female' },
    uncle: { type: 'uncle-aunt', gender: 'male' },
    aunt: { type: 'uncle-aunt', gender: 'female' },
    nephew: { type: 'nephew-niece', gender: 'male' },
    niece: { type: 'nephew-niece', gender: 'female' },
    grandson: { type: 'grandchild', gender: 'male' },
    granddaughter: { type: 'grandchild', gender: 'female' },
};

export const relationshipGroups: { key: RelationshipGroup; label: string }[] = [
    { key: 'family', label: 'Family' },
    { key: 'marriage', label: 'Marriage' },
    { key: 'associate', label: 'Associates' },
    { key: 'adversary', label: 'Adversaries' },
];

export const GROUP_COLORS: Record<RelationshipGroup, string> = {
    family: '#d9b382',
    marriage: '#e0899c',
    associate: '#86aed6',
    adversary: '#c9645a',
};

export type DateCertainty = 'circa' | 'guess' | 'before' | 'after';
export type Category = 'biblical' | 'secular' | 'theocratic';

export interface LifeEvent {
    // Year e.g. -1513
    startDate?: number;
    startDateCertainty?: DateCertainty;
    location?: string;
    title: string;
    description?: string;
    url?: string;
    imageUrl?: string;
}

export type Gender = 'male' | 'female';

/**
 * A relationship stored on a person. `type` describes what the OTHER person is
 * to this person (e.g. on David: `type: wife, name: Michal` → Michal is David's wife).
 * The reverse link is derived automatically; store each relationship once.
 */
export interface Relationship {
    /** Key into the relationship type registry (src/data/relationshipTypes.ts), or an alias like `father`, `wife`. */
    type: string;
    /** Id of the other person when they are in the dataset. */
    personId?: string;
    /** Display name when the other person is not in the dataset. */
    name?: string;
    /** Stable slug for a person not in the dataset, so several entries refer to the same node. Defaults to a slug of `name`. */
    key?: string;
    /** Gender of a person not in the dataset (used to pick labels like Son / Daughter). */
    gender?: Gender;
    note?: string;
    url?: string;
}

export interface Person {
    id: string;
    name: string;
    gender?: Gender;
    relationships?: Relationship[];
    born: number;
    bornCertainty?: DateCertainty;
    died?: number;
    diedCertainty?: DateCertainty;
    lifeEvents: LifeEvent[];
    url?: string;
    category?: Category;
    living?: boolean;
    verified?: boolean;
    description?: string;
    imageUrl?: string;
}

export interface TimelineEvent {
    id: string;
    title: string;
    startDate: number;
    startDateCertainty?: DateCertainty;
    endDate?: number;
    endDateCertainty?: DateCertainty;
    description?: string;
    url?: string;
    subEvents?: LifeEvent[];
    category?: Category;
    ongoing?: boolean;
    verified?: boolean;
    imageUrl?: string;
}

export interface ChronologyData {
    people: Person[];
    events: TimelineEvent[];
}

/** Kinds of card thumbnail. The seed data calls this field `diagram`. */
export const THUMBNAIL_KINDS = ['flow', 'loop', 'bars'] as const;

export type ThumbnailKind = (typeof THUMBNAIL_KINDS)[number];

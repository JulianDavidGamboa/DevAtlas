// Test fixtures built from the read-only seed data, which never changes.
import areas from '../../seed/areas.json';
import concepts from '../../seed/concepts.json';
import type { ConceptSummary } from './filters';
import type { LevelId } from './levels';
import { slugify } from './slug';
import type { ThumbnailKind } from './thumbnails';

export const SEED_AREAS = areas.map(({ id, name, iconPath }) => ({ id, name, iconPath }));

export const SEED_AREA_IDS = SEED_AREAS.map((area) => area.id);

export const SEED_CONCEPTS: ConceptSummary[] = concepts.map((concept, order) => ({
  slug: slugify(concept.title),
  title: concept.title,
  summary: concept.summary,
  area: concept.area,
  level: concept.level as LevelId,
  thumbnail: concept.diagram as ThumbnailKind,
  order,
}));

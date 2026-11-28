// Names and shapes of the AWS Developer section. Safe to ship to the browser:
// the exam data and the content checks stay in the build.
import type { ConceptSummary } from './filters';

export const AWS_SECTION_NAME = 'AWS Developer';
export const AWS_PATH = '/aws';
/** Shown on every page of the section. */
export const AWS_DISCLAIMER =
  'Sitio no afiliado ni respaldado por AWS. No sustituye la práctica en una cuenta de AWS.';

export const awsConceptHref = (slug: string) => `${AWS_PATH}/${slug}`;
export const domainAnchor = (domain: number) => `dominio-${domain}`;
export const domainHref = (domain: number) => `${AWS_PATH}#${domainAnchor(domain)}`;

export interface AwsConceptSummary extends Omit<ConceptSummary, 'area' | 'level'> {
  /** Domain of its first skill, the only one it counts for. */
  domain: number;
}

export interface AwsTask {
  id: string;
  title: string;
  skills: readonly { id: string; text: string }[];
  /** Published concepts placed under the task. */
  concepts: AwsConceptSummary[];
}

export interface AwsDomain {
  id: number;
  name: string;
  /** Percentage of the exam. */
  weight: number;
  tasks: AwsTask[];
}

export interface AwsCoverage {
  /** Exam skills with at least one published concept. */
  covered: number;
  total: number;
}
